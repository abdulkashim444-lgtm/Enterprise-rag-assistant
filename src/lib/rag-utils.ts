import type { Citation, Source } from "./rag-types";

export const NOT_FOUND = "I couldn't find an answer to that in your documents.";

export const squash = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, "");

export type ModelCitation = { marker: number; source: number; quote: string };
export type ModelAnswer = { found: boolean; answer: string; citations: ModelCitation[] };

/** Keep only quotes that really occur in a retrieved passage and renumber markers. */
export function verifyAnswer(out: ModelAnswer, sources: Source[]): { content: string; citations: Citation[] } {
  if (!out.found) return { content: NOT_FOUND, citations: [] };

  const citations: Citation[] = [];
  const renumber = new Map<number, number>();
  for (const citation of out.citations ?? []) {
    const quote = squash(citation.quote ?? "");
    if (quote.length < 8) continue;
    const claimed = sources[citation.source - 1];
    const source =
      claimed && squash(claimed.content).includes(quote)
        ? claimed
        : sources.find((candidate) => squash(candidate.content).includes(quote));
    if (!source) continue;
    const n = citations.length + 1;
    renumber.set(citation.marker, n);
    citations.push({
      n,
      documentId: source.documentId,
      name: source.name,
      kind: source.kind,
      page: source.page,
      quote: citation.quote,
    });
  }

  if (!citations.length) {
    return {
      content: "I found related passages but couldn't produce an answer with verifiable citations. Try rephrasing the question.",
      citations: [],
    };
  }

  const content = out.answer.replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, list: string) =>
    list
      .split(",")
      .map((value) => renumber.get(Number(value)))
      .filter(Boolean)
      .map((n) => `[${n}]`)
      .join(""),
  );
  return { content, citations };
}
