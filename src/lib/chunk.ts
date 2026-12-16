export type Chunk = { page: number; position: number; content: string };

/** Chunks never cross a page boundary, so every chunk has one exact page number. */
export function chunkPages(pages: string[], size = 1200, overlap = 200): Chunk[] {
  const out: Chunk[] = [];
  pages.forEach((raw, i) => {
    const text = raw.replace(/\s+/g, " ").trim();
    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + size, text.length);
      if (end < text.length) {
        const window = text.slice(start, end);
        const cut = Math.max(window.lastIndexOf(". ") + 1, 0) || window.lastIndexOf(" ");
        if (cut > size / 2) end = start + cut;
      }
      out.push({ page: i + 1, position: out.length, content: text.slice(start, end).trim() });
      if (end >= text.length) break;
      start = end - overlap;
      const space = text.indexOf(" ", start);
      if (space > 0 && space < end) start = space + 1;
    }
  });
  return out;
}
