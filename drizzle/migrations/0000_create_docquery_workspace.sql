CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('pdf','docx','txt','md')),
  size_bytes integer NOT NULL,
  page_count integer NOT NULL,
  storage_path text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.documents TO authenticated;
GRANT ALL ON public.documents TO service_role;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
CREATE INDEX documents_user_created_idx ON public.documents (user_id, created_at DESC);
CREATE POLICY "Users can read own documents" ON public.documents FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users can create own documents" ON public.documents FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can update own documents" ON public.documents FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can delete own documents" ON public.documents FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.chunks (
  id bigserial PRIMARY KEY,
  document_id uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  page integer NOT NULL,
  position integer NOT NULL,
  content text NOT NULL,
  embedding vector(768) NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chunks TO authenticated;
GRANT ALL ON public.chunks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.chunks_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.chunks_id_seq TO service_role;
ALTER TABLE public.chunks ENABLE ROW LEVEL SECURITY;
CREATE INDEX chunks_user_document_idx ON public.chunks (user_id, document_id);
CREATE INDEX chunks_document_idx ON public.chunks (document_id);
CREATE POLICY "Users can read own chunks" ON public.chunks FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users can create own chunks" ON public.chunks FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND document_id IN (SELECT id FROM public.documents WHERE user_id = (select auth.uid())));
CREATE POLICY "Users can update own chunks" ON public.chunks FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can delete own chunks" ON public.chunks FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chats TO authenticated;
GRANT ALL ON public.chats TO service_role;
ALTER TABLE public.chats ENABLE ROW LEVEL SECURITY;
CREATE INDEX chats_user_created_idx ON public.chats (user_id, created_at DESC);
CREATE POLICY "Users can read own chats" ON public.chats FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users can create own chats" ON public.chats FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can update own chats" ON public.chats FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users can delete own chats" ON public.chats FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.messages (
  id bigserial PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  context jsonb NOT NULL DEFAULT '[]'::jsonb,
  evaluation jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.messages_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.messages_id_seq TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX messages_chat_id_idx ON public.messages (chat_id, id);
CREATE POLICY "Users can read messages in own chats" ON public.messages FOR SELECT TO authenticated USING (chat_id IN (SELECT id FROM public.chats WHERE user_id = (select auth.uid())));
CREATE POLICY "Users can create messages in own chats" ON public.messages FOR INSERT TO authenticated WITH CHECK (chat_id IN (SELECT id FROM public.chats WHERE user_id = (select auth.uid())));
CREATE POLICY "Users can update messages in own chats" ON public.messages FOR UPDATE TO authenticated USING (chat_id IN (SELECT id FROM public.chats WHERE user_id = (select auth.uid()))) WITH CHECK (chat_id IN (SELECT id FROM public.chats WHERE user_id = (select auth.uid())));
CREATE POLICY "Users can delete messages in own chats" ON public.messages FOR DELETE TO authenticated USING (chat_id IN (SELECT id FROM public.chats WHERE user_id = (select auth.uid())));

CREATE TABLE public.usage_daily (
  user_id uuid NOT NULL,
  day date NOT NULL DEFAULT current_date,
  kind text NOT NULL CHECK (kind IN ('question','upload')),
  count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, day, kind)
);
GRANT SELECT ON public.usage_daily TO authenticated;
GRANT ALL ON public.usage_daily TO service_role;
ALTER TABLE public.usage_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own usage" ON public.usage_daily FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.consume_usage(_kind text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _count integer;
  _limit integer;
BEGIN
  IF _kind NOT IN ('question', 'upload') THEN
    RAISE EXCEPTION 'Invalid usage kind';
  END IF;
  _limit := CASE WHEN _kind = 'question' THEN 60 ELSE 15 END;
  INSERT INTO public.usage_daily (user_id, day, kind, count)
  VALUES ((select auth.uid()), current_date, _kind, 1)
  ON CONFLICT (user_id, day, kind)
  DO UPDATE SET count = public.usage_daily.count + 1
  RETURNING count INTO _count;
  IF _count > _limit THEN
    RAISE EXCEPTION 'Daily % limit reached (%). Try again tomorrow.', _kind, _limit;
  END IF;
  RETURN _count;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.consume_usage(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.consume_usage(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.match_chunks(
  _query_embedding vector(768),
  _match_count integer DEFAULT 8,
  _document_id uuid DEFAULT NULL
)
RETURNS TABLE (
  chunk_id bigint,
  document_id uuid,
  name text,
  kind text,
  page integer,
  content text,
  score double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT c.id, d.id, d.name, d.kind, c.page, c.content,
         1 - (c.embedding <=> _query_embedding) AS score
  FROM public.chunks c
  JOIN public.documents d ON d.id = c.document_id
  WHERE c.user_id = (select auth.uid())
    AND d.user_id = (select auth.uid())
    AND (_document_id IS NULL OR d.id = _document_id)
  ORDER BY c.embedding <=> _query_embedding
  LIMIT LEAST(GREATEST(_match_count, 1), 20);
$$;
REVOKE EXECUTE ON FUNCTION public.match_chunks(vector, integer, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.match_chunks(vector, integer, uuid) TO authenticated, service_role;

CREATE POLICY "Users can read own document files" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Users can upload own document files" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Users can update own document files" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text)
WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Users can delete own document files" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = (select auth.uid())::text);