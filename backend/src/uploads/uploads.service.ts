import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  UploadedImage,
  UploadedImageDocument,
} from './schemas/uploaded-image.schema';
import {
  ImageUploadContext,
  MAX_IMAGE_SIZE_BYTES,
  MAX_IMAGES_BY_CONTEXT,
} from './uploads.constants';

export interface StoredImage {
  filename: string;
  url: string;
  mimeType: 'image/jpeg' | 'image/png';
  size: number;
}

export function assertCanAttachImages(
  context: ImageUploadContext,
  currentCount: number,
  incomingCount: number,
): void {
  const maxCount = MAX_IMAGES_BY_CONTEXT[context];
  if (!maxCount) throw new BadRequestException('Unsupported image upload context');
  if (currentCount < 0 || incomingCount < 1 || currentCount + incomingCount > maxCount) {
    throw new BadRequestException(
      `A ${context} can have at most ${maxCount} image${maxCount === 1 ? '' : 's'}`,
    );
  }
}

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    @InjectModel(UploadedImage.name)
    private readonly imageModel: Model<UploadedImageDocument>,
  ) {}

  /** Folder used before images moved to the database (still read as a fallback). */
  private get legacyDirectory(): string {
    return resolve(process.env.UPLOADS_DIR?.trim() || resolve(process.cwd(), 'uploads'));
  }

  async saveImages(context: ImageUploadContext, files: Express.Multer.File[]): Promise<{ files: StoredImage[] }> {
    assertCanAttachImages(context, 0, files.length);

    const validated = files.map((file) => {
      const mimeType = this.getImageMimeType(file.buffer);
      if (!mimeType) throw new BadRequestException('Only JPG and PNG images are accepted');
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        throw new BadRequestException('Each image must be 5 MB or smaller');
      }
      return { file, mimeType, extension: mimeType === 'image/jpeg' ? 'jpg' : 'png' };
    });

    const saved: StoredImage[] = [];
    try {
      for (const { file, mimeType, extension } of validated) {
        const filename = `${randomUUID()}.${extension}`;
        await this.imageModel.create({
          filename,
          mimeType,
          size: file.size,
          context,
          data: file.buffer,
        });
        saved.push({
          filename,
          url: `/api/uploads/images/${filename}`,
          mimeType,
          size: file.size,
        });
      }
    } catch (error) {
      if (saved.length) {
        await this.imageModel
          .deleteMany({ filename: { $in: saved.map((image) => image.filename) } })
          .exec()
          .catch(() => undefined);
      }
      throw error;
    }

    return { files: saved };
  }

  /**
   * Confirms that an uploaded image exists (used before attaching it to a post,
   * activity or hotel). Throws NotFoundException otherwise.
   */
  async getImage(filename: string): Promise<{ filename: string; mimeType: 'image/jpeg' | 'image/png' }> {
    if (!this.isImageFilename(filename)) throw new NotFoundException('Image not found');
    const stored = await this.imageModel.exists({ filename }).exec();
    if (!stored && !(await this.readLegacyFile(filename))) {
      throw new NotFoundException('Image not found');
    }
    return { filename, mimeType: this.mimeTypeOf(filename) };
  }

  /** Image contents for GET /api/uploads/images/:filename. */
  async readImage(filename: string): Promise<{ data: Buffer; mimeType: 'image/jpeg' | 'image/png' }> {
    if (!this.isImageFilename(filename)) throw new NotFoundException('Image not found');

    const stored = await this.imageModel.findOne({ filename }).lean().exec();
    if (stored?.data) {
      return { data: this.toBuffer(stored.data), mimeType: stored.mimeType };
    }

    // Image uploaded before the move to the database: serve it from this laptop's
    // folder and copy it into the database so other laptops can show it too.
    const legacy = await this.readLegacyFile(filename);
    if (!legacy) throw new NotFoundException('Image not found');
    const mimeType = this.mimeTypeOf(filename);
    await this.imageModel
      .updateOne(
        { filename },
        { $setOnInsert: { filename, mimeType, size: legacy.length, data: legacy } },
        { upsert: true },
      )
      .exec()
      .catch((error: Error) =>
        this.logger.warn(`Could not copy ${filename} into the database: ${error.message}`),
      );
    return { data: legacy, mimeType };
  }

  async removeImage(filename: string): Promise<void> {
    if (!this.isImageFilename(filename)) throw new NotFoundException('Image not found');
    await this.imageModel.deleteOne({ filename }).exec();
    await unlink(resolve(this.legacyDirectory, filename)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  private async readLegacyFile(filename: string): Promise<Buffer | null> {
    try {
      return await readFile(resolve(this.legacyDirectory, filename));
    } catch {
      return null;
    }
  }

  private toBuffer(data: unknown): Buffer {
    if (Buffer.isBuffer(data)) return data;
    // .lean() returns a BSON Binary for Buffer fields
    const binary = data as { buffer?: Uint8Array };
    if (binary?.buffer instanceof Uint8Array) return Buffer.from(binary.buffer);
    return Buffer.from(data as Uint8Array);
  }

  private mimeTypeOf(filename: string): 'image/jpeg' | 'image/png' {
    return filename.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  }

  private getImageMimeType(buffer: Buffer): 'image/jpeg' | 'image/png' | undefined {
    if (buffer?.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer?.length >= pngSignature.length && buffer.subarray(0, 8).equals(pngSignature)) {
      return 'image/png';
    }
    return undefined;
  }

  private isImageFilename(filename: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png)$/i.test(filename);
  }
}
