import { queryOptions } from "@tanstack/react-query";
import { getAccount, listChats } from "./chats.functions";
import { listDocuments } from "./documents.functions";
import { getProfile } from "./profiles.functions";

export const profileQueryOptions = queryOptions({
  queryKey: ["profile"],
  queryFn: () => getProfile(),
});

export const accountQueryOptions = queryOptions({
  queryKey: ["account"],
  queryFn: () => getAccount(),
});

export const documentsQueryOptions = queryOptions({
  queryKey: ["documents"],
  queryFn: () => listDocuments(),
});

export const chatsQueryOptions = queryOptions({
  queryKey: ["chats"],
  queryFn: () => listChats(),
});
