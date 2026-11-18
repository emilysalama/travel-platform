import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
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
  private get storageDirectory(): string {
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

    await mkdir(this.storageDirectory, { recursive: true });
    const saved: StoredImage[] = [];
    try {
      for (const { file, mimeType, extension } of validated) {
        const filename = `${randomUUID()}.${extension}`;
        await writeFile(resolve(this.storageDirectory, filename), file.buffer, { flag: 'wx' });
        saved.push({
          filename,
          url: `/api/uploads/images/${filename}`,
          mimeType,
          size: file.size,
        });
      }
    } catch (error) {
      await Promise.all(
        saved.map((image) => unlink(resolve(this.storageDirectory, image.filename)).catch(() => undefined)),
      );
      throw error;
    }

    return { files: saved };
  }

  getImage(filename: string): { path: string; mimeType: 'image/jpeg' | 'image/png' } {
    if (!this.isImageFilename(filename)) throw new NotFoundException('Image not found');
    const path = resolve(this.storageDirectory, filename);
    if (!existsSync(path)) throw new NotFoundException('Image not found');
    return { path, mimeType: filename.endsWith('.png') ? 'image/png' : 'image/jpeg' };
  }

  async removeImage(filename: string): Promise<void> {
    if (!this.isImageFilename(filename)) throw new NotFoundException('Image not found');
    await unlink(resolve(this.storageDirectory, filename)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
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