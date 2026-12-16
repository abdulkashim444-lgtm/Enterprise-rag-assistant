import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import { ClientOnly, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUp,
  BookOpen,
  CheckCircle2,
  FileText,
  FileUp,
  History,
  LoaderCircle,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  askQuestion,
  deleteChat,
  evaluateAnswer,
  getChatMessages,
  searchDocuments,
} from "@/lib/chats.functions";
import { deleteDocument, uploadDocument } from "@/lib/documents.functions";
import { accountQueryOptions, chatsQueryOptions, documentsQueryOptions, profileQueryOptions } from "@/lib/workspace-queries";
import type { Citation, Msg, Source } from "@/lib/rag-types";
import { cn } from "@/lib/utils";
import sampleHandbook from "@/assets/sample-handbook.pdf.asset.json";
import { Brand } from "./Brand";
import { ProfileAvatar } from "./ProfileAvatar";
import { ProfileDialog } from "./ProfileDialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

const SourceViewer = lazy(() => import("./SourceViewer"));

export default function Workspace() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: account } = useSuspenseQuery(accountQueryOptions);
  const { data: profile } = useSuspenseQuery(profileQueryOptions);
  const { data: docs } = useSuspenseQuery(documentsQueryOptions);
  const { data: chats } = useSuspenseQuery(chatsQueryOptions);

  const uploadDocumentFn = useServerFn(uploadDocument);
  const deleteDocumentFn = useServerFn(deleteDocument);
  const askQuestionFn = useServerFn(askQuestion);
  const searchDocumentsFn = useServerFn(searchDocuments);
  const getChatMessagesFn = useServerFn(getChatMessages);
  const deleteChatFn = useServerFn(deleteChat);
  const evaluateAnswerFn = useServerFn(evaluateAnswer);

  const [chatId, setChatId] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [scope, setScope] = useState("");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"ask" | "search">("ask");
  const [results, setResults] = useState<Source[] | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [cite, setCite] = useState<Citation | null>(null);
  const [menu, setMenu] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["documents"] }),
      queryClient.invalidateQueries({ queryKey: ["chats"] }),
    ]);
  }

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Something went wrong. Please retry.");
    } finally {
      setBusy("");
    }
  }

  const upload = (selected: File) =>
    run("Reading and indexing your document…", async () => {
      if (selected.size > 4 * 1024 * 1024) throw new Error("Files can be up to 4 MB.");
      const body = new FormData();
      body.append("file", selected);
      const document = await uploadDocumentFn({ data: body });
      setScope(document.id);
      setMenu(false);
      await refresh();
    });

  const send = (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    if (mode === "search") {
      void run("Searching…", async () => {
        setResults(await searchDocumentsFn({ data: { query: question, documentId: scope || null } }));
      });
      return;
    }
    void run("Searching your documents and writing an answer…", async () => {
      const response = await askQuestionFn({
        data: { question, chatId, documentId: scope || null },
      });
      setMsgs((current) => [
        ...current,
        { id: `q-${response.message.id}`, role: "user", content: question, citations: [], evaluation: null },
        response.message,
      ]);
      setChatId(response.chatId);
      setInput("");
      await refresh();
    });
  };

  const open = (id: string | null) => {
    if (!id) {
      setMsgs([]);
      setChatId(null);
      setResults(null);
      setMode("ask");
      setMenu(false);
      setError("");
      return;
    }
    void run("Loading chat…", async () => {
      setMsgs(await getChatMessagesFn({ data: { chatId: id } }));
      setChatId(id);
      setResults(null);
      setMode("ask");
      setMenu(false);
    });
  };

  const removeDocument = (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    void run("Deleting…", async () => {
      await deleteDocumentFn({ data: { id } });
      if (id === scope) setScope("");
      await refresh();
    });
  };

  const removeChat = (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    void run("Deleting…", async () => {
      await deleteChatFn({ data: { chatId: id } });
      if (id === chatId) {
        setMsgs([]);
        setChatId(null);
      }
      await refresh();
    });
  };

  const evaluate = (id: string) =>
    run("Evaluating answer…", async () => {
      const evaluation = await evaluateAnswerFn({ data: { messageId: Number(id) } });
      setMsgs((current) => current.map((message) => (message.id === id ? { ...message, evaluation } : message)));
    });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/login", replace: true });
  }

  const currentChat = chats.find((chat) => chat.id === chatId);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {menu && <button aria-label="Close navigation" className="fixed inset-0 z-30 bg-overlay md:hidden" onClick={() => setMenu(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[19rem] flex-col bg-sidebar text-sidebar-foreground md:static md:flex",
          menu ? "flex" : "hidden",
        )}
      >
        <div className="flex items-center justify-between px-5 pb-5 pt-6">
          <Brand sidebar />
          <Button variant="sidebarGhost" size="icon" className="md:hidden" onClick={() => setMenu(false)} aria-label="Close menu">
            <X />
          </Button>
        </div>
        <div className="px-4">
          <input
            ref={file}
            type="file"
            hidden
            accept=".pdf,.docx,.txt,.md"
            onChange={(event) => {
              const selected = event.target.files?.[0];
              if (selected) void upload(selected);
              event.target.value = "";
            }}
          />
          <Button variant="sidebar" size="lg" className="w-full justify-start" disabled={!!busy} onClick={() => file.current?.click()}>
            <FileUp /> Upload document
          </Button>
          <p className="mt-3 px-1 text-xs leading-relaxed text-sidebar-muted">
            PDF, DOCX, TXT or MD, up to 4 MB.{" "}
            <a className="text-sidebar-primary underline decoration-sidebar-border underline-offset-4" href={sampleHandbook.url} download>
              Get a sample PDF
            </a>
          </p>
        </div>

        <div className="scrollbar-subtle mt-6 min-h-0 flex-1 space-y-7 overflow-y-auto px-3 pb-5">
          <section>
            <div className="mb-2 flex items-center gap-2 px-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-sidebar-muted">
              <BookOpen className="h-3.5 w-3.5" /> Documents
              <span className="ml-auto rounded-full bg-sidebar-accent px-2 py-0.5 text-[10px] text-sidebar-accent-foreground">{docs.length}</span>
            </div>
            {!docs.length && (
              <div className="mx-2 rounded-xl border border-dashed border-sidebar-border p-4 text-xs leading-relaxed text-sidebar-muted">
                Your uploaded files will appear here.
              </div>
            )}
            <ul className="space-y-1">
              {docs.map((document) => (
                <li key={document.id} className="group flex items-center gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-sidebar-accent">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-accent text-sidebar-primary">
                    <FileText className="h-4 w-4" />
                  </div>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-sidebar-foreground" title={document.name}>{document.name}</span>
                    <span className="mt-0.5 block text-[11px] text-sidebar-muted">
                      {document.kind.toUpperCase()}{document.kind === "pdf" && ` · ${document.page_count} ${document.page_count === 1 ? "page" : "pages"}`}
                    </span>
                  </span>
                  <Button
                    variant="sidebarGhost"
                    size="iconSm"
                    className="shrink-0 opacity-60 hover:text-destructive group-hover:opacity-100"
                    aria-label={`Delete ${document.name}`}
                    onClick={() => removeDocument(document.id, document.name)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <div className="mb-2 flex items-center gap-2 px-2 text-[10px] font-semibold uppercase tracking-[0.17em] text-sidebar-muted">
              <History className="h-3.5 w-3.5" /> Chat history
              <Button variant="sidebarGhost" size="iconSm" className="ml-auto" onClick={() => open(null)} aria-label="New chat">
                <Plus />
              </Button>
            </div>
            {!chats.length && <p className="px-2 text-xs text-sidebar-muted">No conversations yet.</p>}
            <ul className="space-y-1">
              {chats.map((chat) => (
                <li
                  key={chat.id}
                  className={cn(
                    "group flex items-center gap-1 rounded-xl px-2 text-sm transition-colors",
                    chat.id === chatId ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <button className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left" onClick={() => open(chat.id)}>
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{chat.title}</span>
                  </button>
                  <Button
                    variant="sidebarGhost"
                    size="iconSm"
                    className="shrink-0 opacity-0 hover:text-destructive group-hover:opacity-100"
                    aria-label={`Delete chat ${chat.title}`}
                    onClick={() => removeChat(chat.id, chat.title)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="border-t border-sidebar-border p-4">
          <div className="flex items-center gap-2 rounded-xl bg-sidebar-accent p-2.5">
            <button className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left" onClick={() => setProfileOpen(true)} aria-label="Edit profile">
              <ProfileAvatar
                name={profile.display_name || account.email}
                avatarUrl={profile.avatar_url}
                className="h-9 w-9 bg-sidebar-primary text-sidebar-primary-foreground"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-sidebar-foreground">{profile.display_name || account.email}</span>
                <span className="mt-0.5 block truncate text-[10px] text-sidebar-muted">{profile.job_title || "Private workspace"}</span>
              </span>
            </button>
            <Button variant="sidebarGhost" size="iconSm" onClick={() => void signOut()} aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-[4.5rem] flex-wrap items-center gap-3 border-b bg-card/80 px-4 py-3 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold tracking-[-0.01em] sm:text-base">
              {mode === "search" ? "Semantic search" : currentChat?.title ?? "New conversation"}
            </h1>
            <p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">Grounded answers with verifiable sources</p>
          </div>
          <div className="flex rounded-xl bg-secondary p-1 text-sm" aria-label="Workspace mode">
            {(["ask", "search"] as const).map((item) => (
              <button
                key={item}
                onClick={() => { setMode(item); setResults(null); setError(""); }}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-all",
                  mode === item ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item === "ask" ? <Sparkles className="h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
                {item === "ask" ? "Ask" : "Search"}
              </button>
            ))}
          </div>
          <select
            aria-label="Document scope"
            value={scope}
            onChange={(event) => setScope(event.target.value)}
            className="h-9 min-w-0 max-w-[42%] rounded-xl border border-input bg-card px-3 text-xs text-card-foreground outline-none focus:ring-2 focus:ring-ring sm:max-w-56 sm:text-sm"
          >
            <option value="">All documents</option>
            {docs.map((document) => <option key={document.id} value={document.id}>{document.name}</option>)}
          </select>
        </header>

        <div className="scrollbar-subtle flex-1 overflow-y-auto px-4 py-6 sm:px-6 sm:py-8">
          <div className="mx-auto max-w-3xl">
            {mode === "ask" && !msgs.length && !busy && (
              <div className="flex min-h-[55vh] flex-col items-center justify-center py-10 text-center animate-fade-up">
                <div className="relative mb-7">
                  <div className="flex h-20 w-20 items-center justify-center rounded-3xl border bg-card text-primary shadow-panel">
                    <FileText className="h-9 w-9" strokeWidth={1.4} />
                  </div>
                  <div className="absolute -bottom-2 -right-3 flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-foreground shadow-message">
                    <Sparkles className="h-4 w-4" />
                  </div>
                </div>
                <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Grounded in your documents</p>
                <h2 className="max-w-xl font-display text-5xl leading-[1.02] tracking-[-0.035em] text-foreground sm:text-6xl">
                  {docs.length ? "What do you want to know?" : "Upload a document to get started"}
                </h2>
                <p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Answers come only from your files, with the page each claim is taken from.
                </p>
              </div>
            )}

            <div className="space-y-5">
              {mode === "ask" && msgs.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-primary px-5 py-3 text-[15px] leading-relaxed text-primary-foreground shadow-message animate-fade-up">
                    {message.content}
                  </div>
                ) : (
                  <article key={message.id} data-testid="answer" className="rounded-2xl rounded-bl-md border bg-card p-5 shadow-message animate-fade-up sm:p-6">
                    <div className="mb-4 flex items-center gap-2 border-b pb-3 text-xs font-medium text-primary">
                      <Sparkles className="h-4 w-4" /> DocQuery answer
                    </div>
                    <div className="markdown"><Markdown disallowedElements={["img"]}>{message.content}</Markdown></div>
                    {message.citations.length > 0 && (
                      <div className="mt-5 border-t pt-4">
                        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.17em] text-muted-foreground">Sources</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {message.citations.map((citation) => (
                            <button
                              key={`${citation.documentId}-${citation.n}`}
                              data-testid="citation"
                              onClick={() => setCite(citation)}
                              className="group rounded-xl border border-citation-border bg-citation p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-message"
                            >
                              <span className="flex items-start gap-2 text-xs font-medium text-citation-foreground">
                                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-citation-border text-[10px]">{citation.n}</span>
                                <span className="min-w-0 truncate">{citation.name}{citation.kind === "pdf" ? `, page ${citation.page}` : ""}</span>
                              </span>
                              <span className="mt-2 line-clamp-2 block text-xs leading-relaxed text-citation-foreground/75">“{citation.quote}”</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {message.evaluation ? (
                      <div className="mt-5 rounded-xl bg-secondary p-4">
                        <div className="grid grid-cols-3 gap-2">
                          {([
                            ["Faithfulness", message.evaluation.faithfulness],
                            ["Relevance", message.evaluation.relevance],
                            ["Completeness", message.evaluation.completeness],
                          ] as const).map(([label, score]) => (
                            <div key={label} className="rounded-lg bg-card p-2.5 text-center">
                              <p className="text-lg font-semibold text-primary">{score}<span className="text-xs text-muted-foreground">/5</span></p>
                              <p className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
                            </div>
                          ))}
                        </div>
                        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{message.evaluation.explanation}</p>
                      </div>
                    ) : (
                      <Button variant="ghost" size="sm" className="mt-4 px-0 text-xs" disabled={!!busy} onClick={() => void evaluate(message.id)}>
                        <CheckCircle2 /> Evaluate answer quality
                      </Button>
                    )}
                  </article>
                ),
              )}

              {mode === "search" && !results && !busy && (
                <div className="flex min-h-[50vh] flex-col items-center justify-center text-center animate-fade-up">
                  <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary text-primary"><Search className="h-7 w-7" /></div>
                  <h2 className="font-display text-4xl tracking-[-0.025em]">Find passages by meaning</h2>
                  <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">Semantic search returns the closest passages by meaning, without generating an answer.</p>
                </div>
              )}
              {mode === "search" && results?.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">No passages found.</p>}
              {mode === "search" && results?.map((source) => (
                <button
                  key={source.chunkId}
                  data-testid="result"
                  onClick={() => setCite({ n: 0, documentId: source.documentId, name: source.name, kind: source.kind, page: source.page, quote: source.content })}
                  className="block w-full rounded-2xl border bg-card p-5 text-left shadow-message transition-all hover:-translate-y-0.5 hover:border-primary/35 animate-fade-up"
                >
                  <span className="flex items-center justify-between gap-3 text-xs font-medium text-primary">
                    <span className="truncate">{source.name}{source.kind === "pdf" ? `, page ${source.page}` : ""}</span>
                    <span className="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-[10px] uppercase tracking-wide">similarity {source.score.toFixed(2)}</span>
                  </span>
                  <span className="mt-3 line-clamp-4 block text-sm leading-7 text-muted-foreground">{source.content}</span>
                </button>
              ))}

              {busy && (
                <div role="status" className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-sm text-muted-foreground shadow-message">
                  <LoaderCircle className="h-4 w-4 animate-spin text-primary" /> {busy}
                </div>
              )}
              {error && <p role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</p>}
              <div ref={end} />
            </div>
          </div>
        </div>

        <div className="border-t bg-card/90 px-4 pb-4 pt-3 backdrop-blur sm:px-6">
          <form
            onSubmit={(event) => { event.preventDefault(); send(input); }}
            className="mx-auto max-w-3xl"
          >
            <div className="flex items-end gap-2 rounded-2xl border border-input bg-card p-2 shadow-composer focus-within:border-primary/45 focus-within:ring-2 focus-within:ring-ring/15">
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder={mode === "ask" ? "Ask about your documents…" : "Search your documents…"}
                className="max-h-32 min-h-11 resize-none border-0 bg-transparent px-3 py-3 shadow-none focus-visible:ring-0"
                aria-label={mode === "ask" ? "Ask about your documents" : "Search your documents"}
              />
              <Button size="lg" className="h-11 w-11 shrink-0 rounded-xl px-0" disabled={!!busy || !input.trim()} aria-label={mode === "ask" ? "Ask" : "Search"}>
                <ArrowUp className="h-5 w-5" />
              </Button>
            </div>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">Answers come from your files. Open a source to verify the original passage.</p>
          </form>
        </div>
      </main>

      <ClientOnly fallback={null}>
        <Suspense fallback={null}>
          {cite && <SourceViewer key={`${cite.documentId}-${cite.page}-${cite.quote}`} cite={cite} onClose={() => setCite(null)} />}
        </Suspense>
      </ClientOnly>
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} profile={profile} email={account.email} />
    </div>
  );
}
