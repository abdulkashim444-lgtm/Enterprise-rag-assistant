CREATE TABLE public.legacy_user_mappings (
  original_user_id uuid PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  email text NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.legacy_user_mappings TO service_role;
ALTER TABLE public.legacy_user_mappings ENABLE ROW LEVEL SECURITY;
CREATE INDEX legacy_user_mappings_user_id_idx ON public.legacy_user_mappings (user_id);