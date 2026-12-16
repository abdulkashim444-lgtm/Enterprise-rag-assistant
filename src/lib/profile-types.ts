export interface UserProfile {
  id: string;
  display_name: string | null;
  job_title: string | null;
  bio: string | null;
  avatar_path: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileInput {
  displayName: string;
  jobTitle: string;
  bio: string;
}
