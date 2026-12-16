import { describe, expect, it } from "vitest";
import { chunkPages } from "@/lib/chunk";
import { NOT_FOUND, verifyAnswer } from "@/lib/rag-utils";
import type { Source } from "@/lib/rag-types";

const source: Source = {
  chunkId: "1",
  documentId: "doc-1",
  name: "handbook.pdf",
  kind: "pdf",
  page: 4,
  content: "Hotel reimbursement is capped at $180 per night for approved business travel.",
  score: 0.91,
};

describe("document grounding", () => {
  it("keeps chunks on their original page", () => {
    const chunks = chunkPages(["First page text.", "Second page text."], 100, 10);
    expect(chunks[0]).toMatchObject({ page: 1, content: "First page text." });
    expect(chunks.at(-1)).toMatchObject({ page: 2, content: "Second page text." });
  });

  it("uses the database page and file for a verified quote", () => {
    const result = verifyAnswer(
      {
        found: true,
        answer: "The cap is $180 per night [7].",
        citations: [{ marker: 7, source: 1, quote: "Hotel reimbursement is capped at $180 per night" }],
      },
      [source],
    );
    expect(result.citations).toEqual([
      {
        n: 1,
        documentId: "doc-1",
        name: "handbook.pdf",
        kind: "pdf",
        page: 4,
        quote: "Hotel reimbursement is capped at $180 per night",
      },
    ]);
    expect(result.content).toBe("The cap is $180 per night [1].");
  });

  it("withholds an answer when no citation quote exists in the sources", () => {
    const result = verifyAnswer(
      {
        found: true,
        answer: "The cap is $500 [1].",
        citations: [{ marker: 1, source: 1, quote: "Hotel reimbursement is capped at $500" }],
      },
      [source],
    );
    expect(result.citations).toEqual([]);
    expect(result.content).toContain("couldn't produce an answer with verifiable citations");
  });

  it("returns the original refusal when the model finds no supported answer", () => {
    const result = verifyAnswer({ found: false, answer: "No", citations: [] }, [source]);
    expect(result).toEqual({ content: NOT_FOUND, citations: [] });
  });
});
