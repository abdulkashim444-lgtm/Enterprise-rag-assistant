import { z } from "zod";

export const PROFILE_LIMITS = {
  displayName: 80,
  jobTitle: 100,
  bio: 500,
} as const;

export const profileInputSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a display name.").max(PROFILE_LIMITS.displayName, "Display name can be up to 80 characters."),
  jobTitle: z.string().trim().max(PROFILE_LIMITS.jobTitle, "Job title can be up to 100 characters."),
  bio: z.string().trim().max(PROFILE_LIMITS.bio, "Short bio can be up to 500 characters."),
});
