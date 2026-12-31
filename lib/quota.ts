// Limits on what one account can store, so that no user can fill the disk.
export const MAX_ITEMS = 5000;
export const MAX_PHOTO_STORAGE = 1024 * 1024 * 1024; // bytes

export class QuotaError extends Error {}
