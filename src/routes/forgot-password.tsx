import { createFileRoute } from "@tanstack/react-router";
import { ForgotPasswordForm } from "@/components/AuthForms";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Forgot password — DocQuery" },
      { name: "description", content: "Request a secure DocQuery password reset link." },
      { property: "og:title", content: "Forgot password — DocQuery" },
      { property: "og:description", content: "Request a secure link to reset your DocQuery password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ForgotPasswordForm,
});
