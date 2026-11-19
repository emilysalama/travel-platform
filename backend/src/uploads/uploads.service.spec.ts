import { BadRequestException } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ImageUploadContext, MAX_IMAGE_SIZE_BYTES } from './uploads.constants';
import { UploadsService } from './uploads.service';

describe('UploadsService', () => {
  let storageDirectory: string;
  let service: UploadsService;

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  beforeEach(async () => {
    storageDirectory = await mkdtemp(join(tmpdir(), 'uploads-metadata-'));
    process.env.UPLOADS_DIR = storageDirectory;
    service = new UploadsService();
  });

  afterEach(async () => {
    delete process.env.UPLOADS_DIR;
    await rm(storageDirectory, { recursive: true, force: true });
  });

  const upload = (context: ImageUploadContext) =>
    service.saveImages(context, [
      { buffer: png, size: png.length } as Express.Multer.File,
    ]);

  it('stores an airline-logo image and returns its filename, URL, MIME type and size', async () => {
    const { files } = await upload(ImageUploadContext.AIRLINE_LOGO);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({
      url: `/api/uploads/images/${files[0].filename}`,
      mimeType: 'image/png',
      size: png.length,
    });
  });

  it('keeps public image retrieval compatible for existing upload consumers', async () => {
    const { files } = await upload(ImageUploadContext.POST);

    const stored = service.getImage(files[0].filename);
    await expect(readFile(stored.path)).resolves.toEqual(png);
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
  });

  it('rejects an image larger than the shared upload size limit', async () => {
    await expect(
      service.saveImages(ImageUploadContext.AIRLINE_LOGO, [
        {
          buffer: png,
          size: MAX_IMAGE_SIZE_BYTES + 1,
        } as Express.Multer.File,
      ]),
    ).rejects.toThrow(BadRequestException);
  });

  it('removes a stored image', async () => {
    const { files } = await upload(ImageUploadContext.AIRLINE_LOGO);
    await service.removeImage(files[0].filename);

    await expect(
      readFile(join(storageDirectory, files[0].filename)),
    ).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });
});
