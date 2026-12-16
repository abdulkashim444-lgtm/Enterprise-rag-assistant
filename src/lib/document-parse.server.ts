import { extractText, getDocumentProxy } from "unpdf";
import mammoth from "mammoth";
import type { DocumentKind } from "./rag-types";

export function kindOf(name: string): DocumentKind {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "pdf" || ext === "docx" || ext === "txt" || ext === "md") return ext;
  throw new Error("Supported files: PDF, DOCX, TXT, MD.");
}

/** Returns one string per page. Only PDFs have real pages; other formats are a single section. */
export async function parseDocument(kind: DocumentKind, data: Buffer): Promise<string[]> {
  let pages: string[];
  try {
    if (kind === "pdf") {
      if (data.subarray(0, 1024).indexOf("%PDF-") < 0) throw new Error("bad header");
      const pdf = await getDocumentProxy(new Uint8Array(data));
      pages = (await extractText(pdf, { mergePages: false })).text;
    } else if (kind === "docx") {
      pages = [(await mammoth.extractRawText({ buffer: data })).value];
    } else {
      pages = [new TextDecoder("utf-8", { fatal: true }).decode(data)];
    }
  } catch {
    throw new Error(`This file couldn't be read as ${kind.toUpperCase()}. It may be corrupt or password-protected.`);
  }
  pages = pages.map((page) => page.replace(/\0/g, ""));
  if (!pages.some((page) => page.trim())) {
    throw new Error("No text found in this file. Scanned (image-only) PDFs need OCR, which isn't supported.");
  }
  return pages;
}
