export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

const AVATAR_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export const AVATAR_ACCEPT = Object.keys(AVATAR_EXTENSIONS).join(",");

export function validateAvatarFile(file: { size: number; type: string }) {
  if (file.size <= 0) throw new Error("Choose an image to upload.");
  if (file.size > AVATAR_MAX_BYTES) throw new Error("Profile photos can be up to 2 MB.");
  if (!Object.hasOwn(AVATAR_EXTENSIONS, file.type)) throw new Error("Use a JPEG, PNG, or WebP image.");
}

export function avatarExtension(type: string) {
  if (!Object.hasOwn(AVATAR_EXTENSIONS, type)) throw new Error("Use a JPEG, PNG, or WebP image.");
  return AVATAR_EXTENSIONS[type as keyof typeof AVATAR_EXTENSIONS];
}
