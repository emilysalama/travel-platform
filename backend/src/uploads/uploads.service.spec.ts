import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Binary } from 'mongodb';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ImageUploadContext, MAX_IMAGE_SIZE_BYTES } from './uploads.constants';
import { UploadsService } from './uploads.service';

interface StoredDoc {
  filename: string;
  mimeType: string;
  size: number;
  context?: string;
  data: unknown;
}

/** Small in-memory stand-in for the UploadedImage model. */
function makeImageModel(asBinary = false) {
  const docs = new Map<string, StoredDoc>();
  const exec = <T>(value: T) => ({ exec: () => Promise.resolve(value) });
  return {
    docs,
    create: jest.fn((doc: StoredDoc) => {
      docs.set(doc.filename, doc);
      return Promise.resolve(doc);
    }),
    exists: jest.fn(({ filename }: { filename: string }) =>
      exec(docs.has(filename) ? { _id: filename } : null),
    ),
    findOne: jest.fn(({ filename }: { filename: string }) => ({
      lean: () => {
        const doc = docs.get(filename);
        // .lean() returns Buffer fields as BSON Binary values
        return exec(
          doc && asBinary
            ? { ...doc, data: new Binary(doc.data as Buffer) }
            : (doc ?? null),
        );
      },
    })),
    updateOne: jest.fn(
      (
        { filename }: { filename: string },
        update: { $setOnInsert: StoredDoc },
      ) => {
        if (!docs.has(filename)) docs.set(filename, update.$setOnInsert);
        return exec({ acknowledged: true });
      },
    ),
    deleteOne: jest.fn(({ filename }: { filename: string }) => {
      docs.delete(filename);
      return exec({ deletedCount: 1 });
    }),
    deleteMany: jest.fn(() => exec({ deletedCount: 0 })),
  };
}

describe('UploadsService (images stored in MongoDB)', () => {
  let legacyDirectory: string;
  let imageModel: ReturnType<typeof makeImageModel>;
  let service: UploadsService;

  const png = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
  ]);
  const legacyName = '123e4567-e89b-42d3-a456-426614174000.png';

  beforeEach(async () => {
    legacyDirectory = await mkdtemp(join(tmpdir(), 'uploads-legacy-'));
    process.env.UPLOADS_DIR = legacyDirectory;
    imageModel = makeImageModel(true);
    service = new UploadsService(imageModel as never);
  });

  afterEach(async () => {
    delete process.env.UPLOADS_DIR;
    await rm(legacyDirectory, { recursive: true, force: true });
  });

  const upload = (context: ImageUploadContext) =>
    service.saveImages(context, [
      { buffer: png, size: png.length } as Express.Multer.File,
    ]);

  it('stores an image in the database and returns its filename, URL, MIME type and size', async () => {
    const { files } = await upload(ImageUploadContext.AIRLINE_LOGO);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({
      url: `/api/uploads/images/${files[0].filename}`,
      mimeType: 'image/png',
      size: png.length,
    });
    expect(imageModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        filename: files[0].filename,
        context: ImageUploadContext.AIRLINE_LOGO,
        data: png,
      }),
    );
  });

  it('serves the stored bytes (also when lean() returns a BSON Binary)', async () => {
    const { files } = await upload(ImageUploadContext.POST);

    const image = await service.readImage(files[0].filename);
    expect(Buffer.isBuffer(image.data)).toBe(true);
    expect(image.data.equals(png)).toBe(true);
    expect(image.mimeType).toBe('image/png');
  });

  it('confirms existing images and rejects unknown or malformed names', async () => {
    const { files } = await upload(ImageUploadContext.HOTEL);
    await expect(service.getImage(files[0].filename)).resolves.toMatchObject({
      mimeType: 'image/png',
    });
    await expect(
      service.getImage('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.getImage('../secret.png')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('serves an image uploaded before the change from the old folder and copies it into the database', async () => {
    await writeFile(join(legacyDirectory, legacyName), png);

    await expect(service.getImage(legacyName)).resolves.toBeDefined();
    const image = await service.readImage(legacyName);
    expect(image.data.equals(png)).toBe(true);
    expect(imageModel.docs.has(legacyName)).toBe(true);
  });

  it('rejects unsupported image contents and batches above the logo context limit', async () => {
    await expect(
      service.saveImages(ImageUploadContext.AIRLINE_LOGO, [
        {
          buffer: Buffer.from('not an image'),
          size: 12,
        } as Express.Multer.File,
      ]),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.saveImages(ImageUploadContext.AIRLINE_LOGO, [
        { buffer: png, size: png.length } as Express.Multer.File,
        { buffer: png, size: png.length } as Express.Multer.File,
      ]),
    ).rejects.toThrow(BadRequestException);
    expect(imageModel.create).not.toHaveBeenCalled();
  });

  it('rejects an image larger than the shared upload size limit', async () => {
    await expect(
      service.saveImages(ImageUploadContext.AIRLINE_LOGO, [
        { buffer: png, size: MAX_IMAGE_SIZE_BYTES + 1 } as Express.Multer.File,
      ]),
    ).rejects.toThrow(BadRequestException);
  });

  it('removes an image from the database and the old folder', async () => {
    const { files } = await upload(ImageUploadContext.AIRLINE_LOGO);
    await writeFile(join(legacyDirectory, files[0].filename), png);

    await service.removeImage(files[0].filename);

    expect(imageModel.docs.has(files[0].filename)).toBe(false);
    await expect(
      readFile(join(legacyDirectory, files[0].filename)),
    ).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(service.readImage(files[0].filename)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
