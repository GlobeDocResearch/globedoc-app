import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { ClinicEntryFrame } from "@/components/ClinicEntryFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/clinic/signin")({
  head: () => ({
    meta: [
      { title: "Clinic sign-in — GlobeDoc" },
      { name: "description", content: "Sign in to your GlobeDoc clinic dashboard." },
      { property: "og:title", content: "Clinic sign-in — GlobeDoc" },
      { property: "og:description", content: "Sign in to your GlobeDoc clinic dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicSigninPage,
});

const signinSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(255),
  password: z.string().min(1, "Password is required").max(128),
});

function ClinicSigninPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signinSchema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Invalid input");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    navigate({ to: "/clinic" });
  };

  const onReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = z.string().trim().email().max(255).safeParse(resetEmail);
    if (!parsed.success) {
      toast.error("Please enter a valid email address");
      return;
    }
    setResetSubmitting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setResetSent(true);
  };

  return (
    <ClinicEntryFrame>
      <h1 className="text-center text-2xl font-semibold text-auth-heading sm:text-3xl">
        Clinic sign-in
      </h1>

      {mode === "login" ? (
        <form
          onSubmit={onSubmit}
          className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 sm:p-7"
        >
          <div className="space-y-5">
            <div>
              <label htmlFor="clinic-signin-email" className="mb-1.5 block text-sm font-semibold text-foreground">
                Email address
              </label>
              <div className="relative flex items-center rounded-full border border-input bg-card transition-colors focus-within:border-brand-blue">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                  <Mail className="h-5 w-5" />
                </span>
                <input
                  id="clinic-signin-email"
                  type="email"
                  autoComplete="username email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent py-3 pl-11 pr-3 text-foreground outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="clinic-signin-password" className="mb-1.5 block text-sm font-semibold text-foreground">
                Password
              </label>
              <div className="relative flex items-center rounded-full border border-input bg-card transition-colors focus-within:border-brand-blue">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
                  <Lock className="h-5 w-5" />
                </span>
                <input
                  id="clinic-signin-password"
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent py-3 pl-11 pr-11 text-foreground outline-none"
                />
                <Button
                  variant="plain"
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 h-auto -translate-y-1/2 p-0 text-muted-foreground hover:text-foreground [&_svg]:size-5"
                >
                  {showPw ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-3 text-right">
            <Button
              variant="plain"
              type="button"
              onClick={() => { setResetEmail(email); setResetSent(false); setMode("forgot"); }}
              className="h-auto p-0 text-sm text-auth-title hover:opacity-90"
            >
              Forgot password?
            </Button>
          </div>

          <Button
            variant="plain"
            type="submit"
            disabled={submitting}
            className="mt-4 h-auto w-full rounded-full bg-auth-action px-4 py-3.5 text-sm font-medium text-auth-header-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "Signing in…" : "Sign in"}
          </Button>

          <p className="mt-5 text-center text-sm text-muted-foreground">
            Not registered yet?{" "}
            <Link to="/clinic/register" className="font-semibold text-auth-register hover:opacity-90">
              Register your clinic
            </Link>
          </p>
        </form>
      ) : (
        <div className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 sm:p-7">
          <h2 className="text-center text-xl font-semibold text-auth-heading">Reset your password</h2>
          {resetSent ? (
            <div className="mt-5 space-y-4 text-center">
              <p className="text-sm text-hub-body">Check your email — we have sent you a password reset link.</p>
              <Button variant="plain" type="button" onClick={() => setMode("login")} className="h-auto p-0 text-sm text-auth-title underline">
                Back to sign-in
              </Button>
            </div>
          ) : (
            <form onSubmit={onReset} className="mt-5 space-y-4">
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="Work email address"
                className="w-full rounded-full border border-input bg-card px-4 py-3 text-sm text-foreground outline-none focus:border-brand-blue"
              />
              <Button
                variant="plain"
                type="submit"
                disabled={resetSubmitting}
                className="h-auto w-full rounded-full bg-auth-action px-4 py-3 text-sm font-medium text-auth-header-foreground hover:opacity-90 disabled:opacity-60"
              >
                {resetSubmitting ? "Sending…" : "Send reset link"}
              </Button>
              <div className="text-center">
                <Button variant="plain" type="button" onClick={() => setMode("login")} className="h-auto p-0 text-sm text-auth-title underline">
                  Back to sign-in
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </ClinicEntryFrame>
  );
}