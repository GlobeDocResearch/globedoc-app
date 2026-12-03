import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { ClinicEntryFrame } from "@/components/ClinicEntryFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { acceptInviteSchema, CLINIC_ROLE_LABELS, type InvitableClinicRole } from "@/lib/clinic";
import { acceptClinicInvitation, getClinicInvitation } from "@/lib/clinic.functions";

export const Route = createFileRoute("/clinic/invite")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search["token"] === "string" ? search["token"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Accept clinic invitation — GlobeDoc" },
      { name: "description", content: "Create your account and join your clinic on GlobeDoc." },
      { property: "og:title", content: "Accept clinic invitation — GlobeDoc" },
      { property: "og:description", content: "Create your account and join your clinic on GlobeDoc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicInvitePage,
});

type InviteLookup =
  | { state: "loading" }
  | { state: "invalid" | "expired" | "accepted" }
  | { state: "valid"; clinicName: string; city: string; country: string; role: InvitableClinicRole; email: string };

function ClinicInvitePage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const loadInvite = useServerFn(getClinicInvitation);
  const acceptInvite = useServerFn(acceptClinicInvitation);

  const [lookup, setLookup] = useState<InviteLookup>({ state: "loading" });
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [existingAccount, setExistingAccount] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token || token.length < 16) {
      setLookup({ state: "invalid" });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await loadInvite({ data: { token } });
        if (!cancelled) setLookup(res);
      } catch {
        if (!cancelled) setLookup({ state: "invalid" });
      }
    })();
    return () => { cancelled = true; };
  }, [token, loadInvite]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || lookup.state !== "valid") return;
    const parsed = acceptInviteSchema.safeParse({ token, fullName, password, existingAccount });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check all fields.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await acceptInvite({ data: parsed.data });
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: res.email,
        password: parsed.data.password,
      });
      if (signInErr) {
        toast.success(`Joined ${res.clinicName}. Please sign in to continue.`);
        navigate({ to: "/clinic/signin" });
        return;
      }
      toast.success(`Welcome to ${res.clinicName}.`);
      navigate({ to: "/clinic/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not accept invitation.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-brand-blue";

  return (
    <ClinicEntryFrame>
      <h1 className="text-center text-2xl font-semibold text-auth-heading sm:text-3xl">
        Clinic invitation
      </h1>

      <div className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 sm:p-7">
        {lookup.state === "loading" && (
          <p className="text-center text-sm text-muted-foreground">Checking your invitation…</p>
        )}

        {lookup.state === "invalid" && (
          <div className="text-center">
            <p className="text-sm text-hub-body">This invitation link is not valid.</p>
            <p className="mt-4 text-sm">
              <Link to="/clinic/signin" className="font-semibold text-auth-register hover:opacity-90">
                Go to clinic sign-in
              </Link>
            </p>
          </div>
        )}

        {lookup.state === "expired" && (
          <div className="text-center">
            <p className="text-sm text-hub-body">This invitation link has expired. Ask your clinic administrator to send a new invitation.</p>
          </div>
        )}

        {lookup.state === "accepted" && (
          <div className="text-center">
            <p className="text-sm text-hub-body">This invitation has already been accepted.</p>
            <p className="mt-4 text-sm">
              <Link to="/clinic/signin" className="font-semibold text-auth-register hover:opacity-90">
                Sign in to your clinic
              </Link>
            </p>
          </div>
        )}

        {lookup.state === "valid" && (
          <form onSubmit={onSubmit}>
            <p className="text-sm text-hub-body">
              You have been invited to join{" "}
              <strong data-no-translate className="text-auth-heading">{lookup.clinicName}</strong>{" "}
              (<span data-no-translate>{lookup.city}, {lookup.country}</span>) as{" "}
              <strong className="text-auth-heading">{CLINIC_ROLE_LABELS[lookup.role]}</strong>.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="invite-email" className="mb-1.5 block text-sm font-semibold text-foreground">
                  Work email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  autoComplete="username email"
                  readOnly
                  value={lookup.email}
                  className={`${inputClass} bg-hub-bg text-muted-foreground`}
                />
              </div>

              <div>
                <label htmlFor="invite-name" className="mb-1.5 block text-sm font-semibold text-foreground">
                  Full name
                </label>
                <input
                  id="invite-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="invite-password" className="mb-1.5 block text-sm font-semibold text-foreground">
                  {existingAccount ? "Existing account password" : "Create a password"}
                </label>
                <div className="relative">
                  <input
                    id="invite-password"
                    type={showPw ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete={existingAccount ? "current-password" : "new-password"}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pr-11`}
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

            <Button
              variant="plain"
              type="submit"
              disabled={submitting}
              className="mt-6 h-auto w-full rounded-full bg-auth-action px-4 py-3.5 text-sm font-medium text-auth-header-foreground hover:opacity-90 disabled:opacity-60"
            >
              {submitting ? "Joining clinic…" : existingAccount ? "Sign in and join clinic" : "Create account and join clinic"}
            </Button>

            <p className="mt-4 text-center text-xs text-muted-foreground">
              <Button
                variant="plain"
                type="button"
                onClick={() => setExistingAccount((v) => !v)}
                className="h-auto p-0 text-xs font-semibold text-auth-register hover:opacity-90"
              >
                {existingAccount ? "Need to create a new account instead?" : "Already have a GlobeDoc account? Sign in instead"}
              </Button>
            </p>
          </form>
        )}
      </div>
    </ClinicEntryFrame>
  );
}