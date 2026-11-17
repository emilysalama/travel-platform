import { BadRequestException, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { AccountStatus } from '../common/enums';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const validate = (body: object) =>
  pipe.transform(body, { type: 'body', metatype: UpdateProfileDto });

describe('UpdateProfileDto', () => {
  it('trims the name, uppercases the currency and accepts a valid phone', async () => {
    const dto: any = await validate({ name: '  Emily  ', phone: '+20 100 123 4567', preferredCurrency: 'egp' });
    expect(dto.name).toBe('Emily');
    expect(dto.preferredCurrency).toBe('EGP');
    expect(dto.phone).toBe('+20 100 123 4567');
  });

  it('accepts an empty phone (clears it) and a partial body', async () => {
    await expect(validate({ phone: '' })).resolves.toBeDefined();
    await expect(validate({})).resolves.toBeDefined();
  });

  it.each([
    [{ name: '   ' }],
    [{ name: 'x'.repeat(101) }],
    [{ phone: 'abc' }],
    [{ phone: '12' }],
    [{ preferredCurrency: 'EG' }],
    [{ preferredCurrency: 'EGPP' }],
    [{ email: 'a@b.com' }], // not editable
    [{ role: 'admin' }], // not editable
  ])('rejects %j', async (body) => {
    await expect(validate(body)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UsersService', () => {
  let user: any;
  let userModel: any;
  let countryModel: any;
  let service: UsersService;

  beforeEach(() => {
    user = {
      id: 'u1', name: 'Emily', email: 'e@x.com', role: 'user',
      status: AccountStatus.ACTIVE, mustChangePassword: false,
    };
    userModel = {
      findById: jest.fn().mockResolvedValue(user),
      findOneAndUpdate: jest.fn().mockImplementation(async () => user),
    };
    countryModel = { exists: jest.fn().mockResolvedValue({ _id: 'c1' }) };
    service = new UsersService(userModel, countryModel, {} as any, {} as any);
  });

  it('getMe returns the profile without secrets', async () => {
    const p: any = await service.getMe('u1');
    expect(p.email).toBe('e@x.com');
    expect(p).not.toHaveProperty('passwordHash');
    expect(p).not.toHaveProperty('refreshTokens');
  });

  it('getMe rejects a deactivated or missing user', async () => {
    user.status = AccountStatus.DEACTIVATED;
    await expect(service.getMe('u1')).rejects.toBeInstanceOf(UnauthorizedException);
    userModel.findById.mockResolvedValue(null);
    await expect(service.getMe('u1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('updates only the supplied fields', async () => {
    await service.updateMe('u1', { name: ' New ' });
    const [filter, update] = userModel.findOneAndUpdate.mock.calls[0];
    expect(filter._id).toBe('u1');
    expect(update).toEqual({ $set: { name: 'New' } });
    expect(countryModel.exists).not.toHaveBeenCalled();
  });

  it('validates the currency against seeded countries and saves it uppercased', async () => {
    await service.updateMe('u1', { preferredCurrency: 'egp' });
    expect(countryModel.exists).toHaveBeenCalledWith({ currency: 'EGP' });
    expect(userModel.findOneAndUpdate.mock.calls[0][1]).toEqual({ $set: { preferredCurrency: 'EGP' } });
  });

  it('rejects an unsupported currency and saves nothing (even if name is valid)', async () => {
    countryModel.exists.mockResolvedValue(null);
    const err: any = await service.updateMe('u1', { name: 'New', preferredCurrency: 'XXX' }).catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getResponse().errors[0].field).toBe('preferredCurrency');
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('an empty phone unsets the field', async () => {
    await service.updateMe('u1', { phone: '' });
    expect(userModel.findOneAndUpdate.mock.calls[0][1]).toEqual({ $unset: { phone: '' } });
  });

  it('rejects an empty update', async () => {
    await expect(service.updateMe('u1', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('does not update a user that was deactivated meanwhile', async () => {
    userModel.findOneAndUpdate.mockResolvedValue(null);
    await expect(service.updateMe('u1', { name: 'N' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(userModel.findOneAndUpdate.mock.calls[0][0].status).toEqual({ $ne: AccountStatus.DEACTIVATED });
  });
});
