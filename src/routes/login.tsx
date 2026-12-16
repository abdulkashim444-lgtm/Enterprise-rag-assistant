import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/components/AuthForms";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — DocQuery" },
      { name: "description", content: "Sign in to your private DocQuery document workspace." },
      { property: "og:title", content: "Sign in — DocQuery" },
      { property: "og:description", content: "Access your documents, cited answers, and saved conversations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <AuthForm mode="login" />,
});
