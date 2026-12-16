import { createFileRoute } from "@tanstack/react-router";
import { ResetPasswordForm } from "@/components/AuthForms";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset password — DocQuery" },
      { name: "description", content: "Choose a new password for your DocQuery account." },
      { property: "og:title", content: "Reset password — DocQuery" },
      { property: "og:description", content: "Securely choose a new password for your document workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordForm,
});
