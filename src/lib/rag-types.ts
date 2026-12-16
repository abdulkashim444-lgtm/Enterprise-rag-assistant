export type DocumentKind = "pdf" | "docx" | "txt" | "md";

export type Doc = {
  id: string;
  name: string;
  kind: DocumentKind;
  size_bytes: number;
  page_count: number;
  created_at: string;
};

export type Chat = {
  id: string;
  title: string;
  created_at: string;
};

export type Citation = {
  n: number;
  documentId: string;
  name: string;
  kind: DocumentKind;
  page: number;
  quote: string;
};

export type Source = {
  chunkId: string;
  documentId: string;
  name: string;
  kind: DocumentKind;
  page: number;
  content: string;
  score: number;
};

export type Evaluation = {
  faithfulness: number;
  relevance: number;
  completeness: number;
  explanation: string;
};

export type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  evaluation: Evaluation | null;
};

export type DocumentSource =
  | { kind: "pdf"; name: string; url: string }
  | { kind: "docx" | "txt" | "md"; name: string; text: string };
