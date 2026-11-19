import { UploadsController } from './uploads.controller';
import { ImageUploadContext } from './uploads.constants';
import { UploadsService } from './uploads.service';

describe('UploadsController', () => {
  it('delegates image storage with the selected context and file list', async () => {
    const saveImages = jest.fn().mockResolvedValue({ files: [] });
    const uploadsService = {
      saveImages,
    } as unknown as UploadsService;
    const controller = new UploadsController(uploadsService);
    const files = [{ buffer: Buffer.alloc(0), size: 0 } as Express.Multer.File];

    await controller.uploadImages(
      { context: ImageUploadContext.AIRLINE_LOGO },
      files,
    );

    expect(saveImages).toHaveBeenCalledWith(
      ImageUploadContext.AIRLINE_LOGO,
      files,
    );
  });
});
