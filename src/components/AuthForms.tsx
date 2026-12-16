import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CheckCircle2, FileSearch, KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Brand } from "./Brand";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";

function AuthLayout({ children, title, description }: { children: ReactNode; title: string; description: string }) {
  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[0.9fr_1.1fr]">
      <section className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <Brand sidebar />
        <div className="relative z-10 max-w-lg">
          <div className="mb-8 flex h-14 w-14 items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent">
            <FileSearch className="h-7 w-7 text-sidebar-primary" strokeWidth={1.5} />
          </div>
          <h1 className="font-display text-6xl leading-[0.98] tracking-[-0.035em]">
            Ask your documents questions.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-sidebar-muted">
            Check every answer against the page it came from.
          </p>
          <div className="mt-10 flex items-center gap-3 text-sm text-sidebar-muted">
            <ShieldCheck className="h-5 w-5 text-sidebar-primary" />
            Private files. Verifiable citations. Your workspace.
          </div>
        </div>
        <p className="text-xs uppercase tracking-[0.2em] text-sidebar-muted">Document intelligence, made clear</p>
        <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full border border-sidebar-border" />
        <div className="pointer-events-none absolute -bottom-20 -right-20 h-72 w-72 rounded-full border border-sidebar-border" />
      </section>
      <section className="flex min-h-dvh items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-10 lg:hidden">
            <Brand />
          </div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Welcome to DocQuery</p>
          <h2 className="text-3xl font-semibold tracking-[-0.04em] text-foreground">{title}</h2>
          <p className="mt-2 leading-relaxed text-muted-foreground">{description}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  );
}

const inputClass = "h-12 rounded-xl bg-card px-4 shadow-none focus-visible:ring-2";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/workspace", replace: true });
    });
  }, [navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    if (mode === "login") {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) {
        setError(signInError.message);
        setBusy(false);
        return;
      }
      await navigate({ to: "/workspace", replace: true });
      return;
    }

    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin, data: { display_name: displayName.trim() } },
    });
    if (signUpError) {
      setError(signUpError.message);
      setBusy(false);
      return;
    }
    if (data.session) {
      await navigate({ to: "/workspace", replace: true });
      return;
    }
    setRegistered(true);
    setBusy(false);
  }

  if (registered) {
    return (
      <AuthLayout title="Check your email" description="We sent you a confirmation link to finish creating your account.">
        <div className="rounded-2xl border border-success bg-success p-6 text-success-foreground">
          <CheckCircle2 className="h-8 w-8" />
          <p className="mt-4 font-medium">Confirm {email}</p>
          <p className="mt-2 text-sm leading-relaxed">Open the link in the email, then return here to sign in.</p>
        </div>
        <Button asChild className="mt-6 w-full" size="lg">
          <Link to="/login">Continue to sign in</Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={mode === "login" ? "Sign in to your workspace" : "Create your workspace"}
      description={mode === "login" ? "Pick up a conversation or ask something new." : "Start asking questions grounded in your own documents."}
    >
      <form onSubmit={submit} className="space-y-5">
        {mode === "register" && (
          <div className="space-y-2">
            <Label htmlFor="display-name">Display name</Label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="display-name"
                className={`${inputClass} pl-11`}
                autoComplete="name"
                required
                maxLength={80}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="Your name"
              />
            </div>
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="email"
              className={`${inputClass} pl-11`}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@company.com"
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {mode === "login" && (
              <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              className={`${inputClass} pl-11`}
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              minLength={mode === "register" ? 8 : 1}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
            />
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        <Button disabled={busy} className="w-full" size="lg">
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          {!busy && <ArrowRight />}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {mode === "login" ? "No account?" : "Already registered?"}{" "}
        <Link to={mode === "login" ? "/register" : "/login"} className="font-medium text-primary hover:underline">
          {mode === "login" ? "Register" : "Sign in"}
        </Link>
      </p>
    </AuthLayout>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (resetError) setError(resetError.message);
    else setSent(true);
    setBusy(false);
  }

  return (
    <AuthLayout title="Reset your password" description="Enter your account email and we’ll send you a secure reset link.">
      {sent ? (
        <div className="rounded-2xl border border-success bg-success p-6 text-success-foreground">
          <CheckCircle2 className="h-8 w-8" />
          <p className="mt-4 font-medium">Reset link sent</p>
          <p className="mt-2 text-sm">Check {email} and follow the link to choose a new password.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="reset-email">Email</Label>
            <Input id="reset-email" className={inputClass} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button disabled={busy} className="w-full" size="lg">{busy ? "Sending…" : "Send reset link"}</Button>
        </form>
      )}
      <Button asChild variant="ghost" className="mt-5 w-full">
        <Link to="/login"><ArrowLeft /> Back to sign in</Link>
      </Button>
    </AuthLayout>
  );
}

export function ResetPasswordForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    setRecovery(params.get("type") === "recovery" || params.has("access_token"));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setBusy(false);
      return;
    }
    await navigate({ to: "/workspace", replace: true });
  }

  return (
    <AuthLayout title="Choose a new password" description="Use at least 8 characters to keep your document workspace secure.">
      {recovery ? (
        <form onSubmit={submit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" className={inputClass} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button disabled={busy} className="w-full" size="lg">{busy ? "Updating…" : "Update password"}</Button>
        </form>
      ) : (
        <div className="rounded-2xl border border-destructive/25 bg-destructive/10 p-5 text-sm text-destructive">
          This reset link is invalid or has expired. Request a new one to continue.
        </div>
      )}
      <Button asChild variant="ghost" className="mt-5 w-full">
        <Link to="/forgot-password">Request a new reset link</Link>
      </Button>
    </AuthLayout>
  );
}
