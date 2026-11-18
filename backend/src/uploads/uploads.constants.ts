export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES_PER_REQUEST = 5;

export enum ImageUploadContext {
  POST = 'post',
  ACTIVITY = 'activity',
  HOTEL = 'hotel',
  AIRLINE_LOGO = 'airline-logo',
}

export const MAX_IMAGES_BY_CONTEXT: Record<ImageUploadContext, number> = {
  [ImageUploadContext.POST]: 5,
  [ImageUploadContext.ACTIVITY]: 5,
  [ImageUploadContext.HOTEL]: 5,
  [ImageUploadContext.AIRLINE_LOGO]: 1,
};