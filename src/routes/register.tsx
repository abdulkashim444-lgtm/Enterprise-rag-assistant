import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/AuthForms";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create account — DocQuery" },
      { name: "description", content: "Create a private DocQuery workspace for source-backed document answers." },
      { property: "og:title", content: "Create account — DocQuery" },
      { property: "og:description", content: "Start asking questions grounded in your own documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <AuthForm mode="register" />,
});
