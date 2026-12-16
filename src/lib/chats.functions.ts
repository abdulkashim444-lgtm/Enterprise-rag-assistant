import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { answer, evaluate, search } from "./rag.server";
import type { Chat, Citation, Evaluation, Msg } from "./rag-types";

function toMsg(row: {
  id: number;
  role: string;
  content: string;
  citations: Json;
  evaluation: Json | null;
}): Msg {
  return {
    id: String(row.id),
    role: row.role as Msg["role"],
    content: row.content,
    citations: (Array.isArray(row.citations) ? row.citations : []) as unknown as Citation[],
    evaluation: (row.evaluation ?? null) as unknown as Evaluation | null,
  };
}

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => ({
    id: context.userId,
    email: typeof context.claims.email === "string" ? context.claims.email : "Signed-in account",
  }));

export const listChats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Chat[]> => {
    const { data, error } = await context.supabase
      .from("chats")
      .select("id, title, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return data;
  });

export const getChatMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { chatId: string }) => z.object({ chatId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: chat, error: chatError } = await context.supabase
      .from("chats")
      .select("id")
      .eq("id", data.chatId)
      .maybeSingle();
    if (chatError) throw new Error(chatError.message);
    if (!chat) throw new Error("Chat not found.");
    const { data: messages, error } = await context.supabase
      .from("messages")
      .select("id, role, content, citations, evaluation")
      .eq("chat_id", data.chatId)
      .order("id", { ascending: true });
    if (error) throw new Error(error.message);
    return messages.map(toMsg);
  });

export const deleteChat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { chatId: string }) => z.object({ chatId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: deleted, error } = await context.supabase
      .from("chats")
      .delete()
      .eq("id", data.chatId)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!deleted) throw new Error("Chat not found.");
    return { ok: true };
  });

export const askQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { question: string; chatId: string | null; documentId: string | null }) =>
    z
      .object({
        question: z.string().trim().min(1, "Enter a question (up to 2,000 characters).").max(2000),
        chatId: z.string().uuid().nullable(),
        documentId: z.string().uuid().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const question = data.question;
    let chatId = data.chatId;
    let history: { role: string; content: string }[] = [];

    if (chatId) {
      const { data: chat, error: chatError } = await context.supabase
        .from("chats")
        .select("id")
        .eq("id", chatId)
        .maybeSingle();
      if (chatError) throw new Error(chatError.message);
      if (!chat) throw new Error("Chat not found.");
      const { data: previous, error: historyError } = await context.supabase
        .from("messages")
        .select("role, content")
        .eq("chat_id", chatId)
        .order("id", { ascending: false })
        .limit(6);
      if (historyError) throw new Error(historyError.message);
      history = previous.reverse();
    }

    const { error: usageError } = await context.supabase.rpc("consume_usage", { _kind: "question" });
    if (usageError) throw new Error(usageError.message);

    const lastQuestion = history.filter((message) => message.role === "user").at(-1)?.content;
    const sources = await search(
      context.supabase,
      lastQuestion ? `${lastQuestion}\n${question}` : question,
      data.documentId,
    );
    const result = await answer(question, history, sources);

    if (!chatId) {
      const { data: chat, error } = await context.supabase
        .from("chats")
        .insert({ user_id: context.userId, title: question.slice(0, 80) })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      chatId = chat.id;
    }

    const { error: userMessageError } = await context.supabase
      .from("messages")
      .insert({ chat_id: chatId, role: "user", content: question });
    if (userMessageError) throw new Error(userMessageError.message);

    const { data: message, error } = await context.supabase
      .from("messages")
      .insert({
        chat_id: chatId,
        role: "assistant",
        content: result.content,
        citations: result.citations as unknown as NonNullable<Json>,
        context: sources.map((source) => ({ content: source.content })) as unknown as NonNullable<Json>,
      })
      .select("id, role, content, citations, evaluation")
      .single();
    if (error) throw new Error(error.message);

    return { chatId, message: toMsg(message) };
  });

export const searchDocuments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { query: string; documentId: string | null }) =>
    z
      .object({
        query: z.string().trim().min(1, "Enter a search query.").max(2000),
        documentId: z.string().uuid().nullable(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error: usageError } = await context.supabase.rpc("consume_usage", { _kind: "question" });
    if (usageError) throw new Error(usageError.message);
    return search(context.supabase, data.query, data.documentId);
  });

export const evaluateAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { messageId: number }) =>
    z.object({ messageId: z.number().int().positive() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: message, error } = await context.supabase
      .from("messages")
      .select("id, chat_id, content, context, evaluation")
      .eq("id", data.messageId)
      .eq("role", "assistant")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!message) throw new Error("Message not found.");
    if (message.evaluation) return message.evaluation as unknown as Evaluation;

    const { data: question, error: questionError } = await context.supabase
      .from("messages")
      .select("content")
      .eq("chat_id", message.chat_id)
      .eq("role", "user")
      .lt("id", message.id)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (questionError) throw new Error(questionError.message);

    const { error: usageError } = await context.supabase.rpc("consume_usage", { _kind: "question" });
    if (usageError) throw new Error(usageError.message);
    const contextRows = (Array.isArray(message.context) ? message.context : []) as unknown as { content: string }[];
    const result = await evaluate(question?.content ?? "", message.content, contextRows);
    const { error: updateError } = await context.supabase
      .from("messages")
      .update({ evaluation: result as unknown as Json })
      .eq("id", message.id);
    if (updateError) throw new Error(updateError.message);
    return result;
  });
