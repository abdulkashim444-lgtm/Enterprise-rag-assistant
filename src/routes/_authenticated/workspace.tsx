import { createFileRoute } from "@tanstack/react-router";
import Workspace from "@/components/Workspace";
import { accountQueryOptions, chatsQueryOptions, documentsQueryOptions, profileQueryOptions } from "@/lib/workspace-queries";

export const Route = createFileRoute("/_authenticated/workspace")({
  head: () => ({
    meta: [
      { title: "Workspace — DocQuery" },
      { name: "description", content: "Upload documents, ask grounded questions, search passages, and inspect cited sources." },
      { property: "og:title", content: "Workspace — DocQuery" },
      { property: "og:description", content: "Your private document intelligence workspace with verifiable answers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(accountQueryOptions),
      context.queryClient.ensureQueryData(profileQueryOptions),
      context.queryClient.ensureQueryData(documentsQueryOptions),
      context.queryClient.ensureQueryData(chatsQueryOptions),
    ]);
  },
  component: Workspace,
});
