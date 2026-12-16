import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "@/components/Brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DocQuery — Ask your documents" },
      { name: "description", content: "Open your private DocQuery workspace for grounded answers and source-backed citations." },
      { property: "og:title", content: "DocQuery — Ask your documents" },
      { property: "og:description", content: "Open your private workspace for grounded answers and source-backed citations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HomeRedirect,
});

function HomeRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      void navigate({ to: data.session ? "/workspace" : "/login", replace: true });
    });
  }, [navigate]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background">
      <Brand />
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" /> Opening DocQuery…</p>
    </main>
  );
}
