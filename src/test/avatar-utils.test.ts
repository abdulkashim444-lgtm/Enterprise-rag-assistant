import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, avatarExtension, validateAvatarFile } from "@/lib/avatar-utils";

describe("profile photo rules", () => {
  it("accepts JPEG, PNG, and WebP images", () => {
    expect(avatarExtension("image/jpeg")).toBe("jpg");
    expect(avatarExtension("image/png")).toBe("png");
    expect(avatarExtension("image/webp")).toBe("webp");
  });

  it("rejects images larger than 2 MB", () => {
    expect(() => validateAvatarFile({ size: AVATAR_MAX_BYTES + 1, type: "image/png" })).toThrow("Profile photos can be up to 2 MB.");
  });

  it("rejects unsupported image formats", () => {
    expect(() => validateAvatarFile({ size: 1000, type: "image/gif" })).toThrow("Use a JPEG, PNG, or WebP image.");
  });
});
