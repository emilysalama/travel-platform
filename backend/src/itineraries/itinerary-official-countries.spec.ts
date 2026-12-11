import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { ItinerariesService } from './itineraries.service';

describe('ITN-01 itinerary countries from the official list', () => {
  const owner = new Types.ObjectId();
  const reference = {
    requireCountry: jest.fn(async (name: string, field: string) => {
      if (name.trim().toLowerCase() === 'egypt') return { code: 'EG', name: 'Egypt' };
      throw new BadRequestException({ message: 'x', errors: [{ field, message: 'x' }] });
    }),
  } as unknown as ReferenceService;
  let created: any;
  let service: ItinerariesService;

  beforeEach(() => {
    created = null;
    service = new ItinerariesService(
      {
        create: jest.fn(async (doc: any) => {
          created = doc;
          return { _id: new Types.ObjectId(), ...doc, toObject: () => doc };
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      reference,
    );
  });

  it('stores the official spelling', async () => {
    await service.create(String(owner), { title: 'Nile', countries: ['egypt'], startDate: '2027-01-10' } as any);
    expect(created.countries).toEqual(['Egypt']);
  });

  it('rejects a country outside the official list on the countries field', async () => {
    await expect(
      service.create(String(owner), { title: 'X', countries: ['Egypt', 'Italy'], startDate: '2027-01-10' } as any),
    ).rejects.toMatchObject({ response: { errors: [{ field: 'countries' }] } });
  });
});

describe('ITN-03 my itineraries', () => {
  it('lists most recently updated first with each itinerary\'s day count', async () => {
    const a = new Types.ObjectId();
    const find = jest.fn(() => ({
      sort: (sort: any) => {
        find.sort = sort;
        return {
          skip: () => ({
            limit: () => ({ lean: () => ({ exec: async () => [{ _id: a, title: 'A', countries: ['Egypt'] }] }) }),
          }),
        };
      },
    })) as any;
    const service = new ItinerariesService(
      { find, countDocuments: () => ({ exec: async () => 1 }) } as any,
      { aggregate: async () => [{ _id: a, days: 4 }] } as any,
      {} as any,
      {} as any,
      {} as any,
    );
    const result = await service.findMine(String(new Types.ObjectId()), 1);
    expect(find.sort).toEqual({ updatedAt: -1, _id: -1 });
    expect(result.data[0]).toMatchObject({ title: 'A', dayCount: 4 });
  });
});
