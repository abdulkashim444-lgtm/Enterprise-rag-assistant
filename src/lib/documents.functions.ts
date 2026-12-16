import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { embedDocuments } from "./ai.server";
import { chunkPages } from "./chunk";
import { kindOf, parseDocument } from "./document-parse.server";
import type { Doc, DocumentKind, DocumentSource } from "./rag-types";

type DocumentRow = Database["public"]["Tables"]["documents"]["Row"];

function toDoc(row: DocumentRow): Doc {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as DocumentKind,
    size_bytes: row.size_bytes,
    page_count: row.page_count,
    created_at: row.created_at,
  };
}

function contentTypeFor(kind: DocumentKind) {
  if (kind === "pdf") return "application/pdf";
  if (kind === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (kind === "md") return "text/markdown";
  return "text/plain";
}

export const listDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("documents")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data.map(toDoc);
  });

export const uploadDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FormData) => data)
  .handler(async ({ data, context }) => {
    const file = data.get("file");
    if (!(file instanceof File)) throw new Error("Choose a file to upload.");
    if (file.size > 4 * 1024 * 1024) throw new Error("Files can be up to 4 MB.");
    const name = file.name.slice(0, 200);
    const kind = kindOf(name);

    const { error: usageError } = await context.supabase.rpc("consume_usage", { _kind: "upload" });
    if (usageError) throw new Error(usageError.message);

    const bytes = Buffer.from(await file.arrayBuffer());
    const pages = await parseDocument(kind, bytes);
    const chunks = chunkPages(pages);
    if (chunks.length > 600) throw new Error("This document is too long for the demo (about 250 pages max).");
    const vectors = await embedDocuments(name, chunks.map((chunk) => chunk.content));
    const storagePath = `${context.userId}/${crypto.randomUUID()}.${kind}`;

    const { error: storageError } = await context.supabase.storage
      .from("documents")
      .upload(storagePath, file, { contentType: contentTypeFor(kind), upsert: false });
    if (storageError) throw new Error(storageError.message);

    const { data: document, error: documentError } = await context.supabase
      .from("documents")
      .insert({
        user_id: context.userId,
        name,
        kind,
        size_bytes: file.size,
        page_count: pages.length,
        storage_path: storagePath,
      })
      .select("*")
      .single();

    if (documentError || !document) {
      await context.supabase.storage.from("documents").remove([storagePath]);
      throw new Error(documentError?.message ?? "The document could not be saved.");
    }

    const rows = chunks.map((chunk, index) => ({
      document_id: document.id,
      user_id: context.userId,
      page: chunk.page,
      position: chunk.position,
      content: chunk.content,
      embedding: JSON.stringify(vectors[index] ?? []),
    }));
    const { error: chunksError } = await context.supabase.from("chunks").insert(rows);
    if (chunksError) {
      await context.supabase.from("documents").delete().eq("id", document.id);
      await context.supabase.storage.from("documents").remove([storagePath]);
      throw new Error(chunksError.message);
    }

    return toDoc(document);
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase
      .from("documents")
      .delete()
      .eq("id", data.id)
      .select("storage_path")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!deleted) throw new Error("Document not found.");
    const { error: storageError } = await context.supabase.storage
      .from("documents")
      .remove([deleted.storage_path]);
    if (storageError) console.error("Could not remove deleted document file", storageError.message);
    return { ok: true };
  });

export const getDocumentSource = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }): Promise<DocumentSource> => {
    const { data: document, error } = await context.supabase
      .from("documents")
      .select("name, kind, storage_path")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!document) throw new Error("Document not found.");
    const kind = document.kind as DocumentKind;

    if (kind === "pdf") {
      const { data: signed, error: signedError } = await context.supabase.storage
        .from("documents")
        .createSignedUrl(document.storage_path, 300);
      if (signedError || !signed) throw new Error(signedError?.message ?? "The PDF could not be opened.");
      return { kind, name: document.name, url: signed.signedUrl };
    }

    const { data: blob, error: downloadError } = await context.supabase.storage
      .from("documents")
      .download(document.storage_path);
    if (downloadError || !blob) throw new Error(downloadError?.message ?? "The document could not be opened.");
    const pages = await parseDocument(kind, Buffer.from(await blob.arrayBuffer()));
    return { kind, name: document.name, text: pages.join("\n\n") };
  });
