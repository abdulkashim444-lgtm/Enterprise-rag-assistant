import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import type { UserProfile } from "./profile-types";
import { profileInputSchema } from "./profile-utils";
import { avatarExtension, validateAvatarFile } from "./avatar-utils";

const PROFILE_COLUMNS = "id, display_name, job_title, bio, avatar_path, created_at, updated_at";
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

async function withAvatarUrl(supabase: SupabaseClient<Database>, profile: ProfileRow): Promise<UserProfile> {
  if (!profile.avatar_path) return { ...profile, avatar_url: null };
  const { data, error } = await supabase.storage.from("avatars").createSignedUrl(profile.avatar_path, 300);
  if (error) throw new Error(error.message);
  return { ...profile, avatar_url: data.signedUrl };
}

export const getProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<UserProfile> => {
    const { data, error } = await context.supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return withAvatarUrl(context.supabase, data);

    const { data: created, error: createError } = await context.supabase
      .from("profiles")
      .insert({ id: context.userId })
      .select(PROFILE_COLUMNS)
      .single();
    if (createError) throw new Error(createError.message);
    return withAvatarUrl(context.supabase, created);
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileInputSchema)
  .handler(async ({ data, context }): Promise<UserProfile> => {
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .upsert(
        {
          id: context.userId,
          display_name: data.displayName,
          job_title: data.jobTitle || null,
          bio: data.bio || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      )
      .select(PROFILE_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    return withAvatarUrl(context.supabase, profile);
  });

export const uploadAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FormData) => {
    if (!(data instanceof FormData)) throw new Error("Choose an image to upload.");
    return data;
  })
  .handler(async ({ data, context }): Promise<UserProfile> => {
    const file = data.get("file");
    if (!(file instanceof File)) throw new Error("Choose an image to upload.");
    validateAvatarFile(file);
    const path = `${context.userId}/${crypto.randomUUID()}.${avatarExtension(file.type)}`;

    const { data: previous, error: previousError } = await context.supabase
      .from("profiles")
      .select("avatar_path")
      .eq("id", context.userId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);

    const { error: uploadError } = await context.supabase.storage
      .from("avatars")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw new Error(uploadError.message);

    const { data: profile, error } = await context.supabase
      .from("profiles")
      .upsert({ id: context.userId, avatar_path: path, updated_at: new Date().toISOString() }, { onConflict: "id" })
      .select(PROFILE_COLUMNS)
      .single();
    if (error) {
      await context.supabase.storage.from("avatars").remove([path]);
      throw new Error(error.message);
    }
    if (previous?.avatar_path) await context.supabase.storage.from("avatars").remove([previous.avatar_path]);
    return withAvatarUrl(context.supabase, profile);
  });

export const removeAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<UserProfile> => {
    const { data: previous, error: previousError } = await context.supabase
      .from("profiles")
      .select("avatar_path")
      .eq("id", context.userId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);

    const { data: profile, error } = await context.supabase
      .from("profiles")
      .upsert({ id: context.userId, avatar_path: null, updated_at: new Date().toISOString() }, { onConflict: "id" })
      .select(PROFILE_COLUMNS)
      .single();
    if (error) throw new Error(error.message);
    if (previous?.avatar_path) await context.supabase.storage.from("avatars").remove([previous.avatar_path]);
    return { ...profile, avatar_url: null };
  });
