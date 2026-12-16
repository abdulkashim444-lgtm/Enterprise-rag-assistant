import { describe, expect, it } from "vitest";
import { profileInputSchema } from "@/lib/profile-utils";

const valid = { displayName: "Ada Lovelace", jobTitle: "Analyst", bio: "Document researcher" };

describe("profile details", () => {
  it("trims profile fields before saving", () => {
    expect(profileInputSchema.parse({ displayName: "  Ada Lovelace  ", jobTitle: "  Analyst  ", bio: "  Researcher  " })).toEqual({
      displayName: "Ada Lovelace",
      jobTitle: "Analyst",
      bio: "Researcher",
    });
  });

  it("limits display names to 80 characters", () => {
    expect(profileInputSchema.parse({ ...valid, displayName: "a".repeat(80) }).displayName).toHaveLength(80);
    expect(() => profileInputSchema.parse({ ...valid, displayName: "a".repeat(81) })).toThrow();
  });

  it("limits job titles to 100 characters", () => {
    expect(profileInputSchema.parse({ ...valid, jobTitle: "a".repeat(100) }).jobTitle).toHaveLength(100);
    expect(() => profileInputSchema.parse({ ...valid, jobTitle: "a".repeat(101) })).toThrow();
  });

  it("limits bios to 500 characters", () => {
    expect(profileInputSchema.parse({ ...valid, bio: "a".repeat(500) }).bio).toHaveLength(500);
    expect(() => profileInputSchema.parse({ ...valid, bio: "a".repeat(501) })).toThrow();
  });
});
