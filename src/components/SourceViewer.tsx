import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Document, Page, pdfjs } from "react-pdf";
import { ChevronLeft, ChevronRight, FileText, LoaderCircle, Quote, X } from "lucide-react";
import "react-pdf/dist/Page/TextLayer.css";
import { getDocumentSource } from "@/lib/documents.functions";
import type { Citation, DocumentSource } from "@/lib/rag-types";
import { Button } from "./ui/button";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const squash = (value: string) =>
  value.normalize("NFKC").toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, "");
const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export default function SourceViewer({ cite, onClose }: { cite: Citation; onClose: () => void }) {
  const getSource = useServerFn(getDocumentSource);
  const [source, setSource] = useState<DocumentSource | null>(null);
  const [error, setError] = useState("");
  const [page, setPage] = useState(cite.page);
  const [pages, setPages] = useState(0);
  const [width, setWidth] = useState(0);
  const [items, setItems] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    setSource(null);
    setError("");
    void getSource({ data: { id: cite.documentId } })
      .then((result) => {
        if (active) setSource(result);
      })
      .catch((reason: Error) => {
        if (active) setError(reason.message);
      });
    return () => {
      active = false;
    };
  }, [cite.documentId, getSource]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const containerRef = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.min(entry.contentRect.width - 32, 820));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const renderText = useCallback(
    ({ str, itemIndex }: { str: string; itemIndex: number }) => {
      if (page !== cite.page || !items.length) return escapeHtml(str);
      const quote = squash(cite.quote);
      let joined = "";
      const starts = items.map((item) => {
        const at = joined.length;
        joined += squash(item);
        return at;
      });
      const from = joined.indexOf(quote);
      const to = from + quote.length;
      const a = starts[itemIndex] ?? 0;
      const b = a + squash(str).length;
      return from >= 0 && b > a && a < to && b > from
        ? `<mark class="cite">${escapeHtml(str)}</mark>`
        : escapeHtml(str);
    },
    [items, page, cite],
  );

  return (
    <div role="dialog" aria-modal="true" aria-label="Cited source" className="fixed inset-0 z-50 flex justify-end bg-overlay" onClick={onClose}>
      <div className="flex h-full w-full flex-col bg-background shadow-panel md:max-w-4xl" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center gap-3 border-b bg-card px-4 py-4 sm:px-6">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{cite.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {cite.kind === "pdf" ? `Cited from page ${cite.page}` : "Cited passage"}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close cited source">
            <X />
          </Button>
        </header>

        <blockquote className="border-b border-citation-border bg-citation px-5 py-4 text-sm leading-relaxed text-citation-foreground sm:px-6">
          <Quote className="mb-2 h-4 w-4 opacity-60" />
          {cite.quote}
        </blockquote>

        <div ref={containerRef} className="scrollbar-subtle flex-1 overflow-auto py-4">
          {!source && !error && (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Loading document…
            </div>
          )}
          {error && <p role="alert" className="m-6 rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}
          {source?.kind === "pdf" && (
            <Document
              file={source.url}
              onLoadSuccess={(document) => setPages(document.numPages)}
              loading={<p className="p-6 text-sm text-muted-foreground">Rendering PDF…</p>}
              error={<p className="p-6 text-sm text-destructive">This PDF could not be rendered.</p>}
            >
              {width > 0 && (
                <Page
                  key={`${page}-${items.length > 0}`}
                  pageNumber={page}
                  width={width}
                  className="mx-auto shadow-message"
                  renderAnnotationLayer={false}
                  customTextRenderer={renderText}
                  onGetTextSuccess={(text) => {
                    const next = text.items.map((item) => ("str" in item ? item.str : ""));
                    setItems((old) => (old.join("\0") === next.join("\0") ? old : next));
                  }}
                  onRenderTextLayerSuccess={() => document.querySelector("mark.cite")?.scrollIntoView({ block: "center" })}
                />
              )}
            </Document>
          )}
          {source && source.kind !== "pdf" && (
            <pre className="mx-4 whitespace-pre-wrap rounded-2xl border bg-card p-6 font-sans text-sm leading-7 text-card-foreground shadow-message sm:mx-6">
              {source.text}
            </pre>
          )}
        </div>

        {source?.kind === "pdf" && pages > 0 && (
          <footer className="flex items-center justify-center gap-4 border-t bg-card p-3">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setItems([]); setPage(page - 1); }}>
              <ChevronLeft /> Previous
            </Button>
            <span className="min-w-24 text-center text-sm text-muted-foreground">Page {page} of {pages}</span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setItems([]); setPage(page + 1); }}>
              Next <ChevronRight />
            </Button>
          </footer>
        )}
      </div>
    </div>
  );
}
