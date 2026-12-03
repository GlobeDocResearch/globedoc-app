import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { Check, Eye, EyeOff, LogOut, ShieldAlert, X } from "lucide-react";
import { toast } from "sonner";
import { ClinicEntryFrame } from "@/components/ClinicEntryFrame";
import { WorkspaceBrand } from "@/components/WorkspaceBrand";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CLINIC_TYPE_LABELS, formatClinicDate } from "@/lib/clinic";
import { getAdminClinics, reviewClinic, type AdminClinicItem } from "@/lib/clinic.functions";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Clinic administration — GlobeDoc" },
      { name: "description", content: "Restricted GlobeDoc clinic approval administration." },
      { property: "og:title", content: "Clinic administration — GlobeDoc" },
      { property: "og:description", content: "Restricted GlobeDoc clinic approval administration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

type AdminState = "loading" | "signed_out" | "forbidden" | "ready";

function AdminPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchClinics = useServerFn(getAdminClinics);
  const submitReview = useServerFn(reviewClinic);

  const [state, setState] = useState<AdminState>("loading");
  const [pending, setPending] = useState<AdminClinicItem[]>([]);
  const [approved, setApproved] = useState<AdminClinicItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const loadAdmin = useCallback(async () => {
    setState("loading");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setState("signed_out");
      return;
    }
    try {
      const res = await fetchClinics();
      setPending(res.pending);
      setApproved(res.approved);
      setState("ready");
    } catch {
      setPending([]);
      setApproved([]);
      setState("forbidden");
    }
  }, [fetchClinics]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSigningIn(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setSigningIn(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await loadAdmin();
  };

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setPending([]);
    setApproved([]);
    navigate({ to: "/signin", replace: true });
  };

  const handleDecision = async (clinicId: string, decision: "approved" | "rejected") => {
    setBusyId(clinicId);
    try {
      await submitReview({ data: { clinicId, decision } });
      toast.success(decision === "approved" ? "Clinic approved." : "Clinic rejected.");
      await loadAdmin();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update clinic.");
    } finally {
      setBusyId(null);
    }
  };

  if (state === "loading") {
    return <div className="min-h-screen bg-hub-bg" />;
  }

  if (state === "signed_out") {
    return (
      <ClinicEntryFrame>
        <h1 className="text-center text-2xl font-semibold text-auth-heading sm:text-3xl">
          Administrator sign-in
        </h1>
        <form
          onSubmit={handleSignIn}
          className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 sm:p-7"
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="admin-login-email" className="mb-1.5 block text-sm font-semibold text-foreground">
                Email address
              </label>
              <input
                id="admin-login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-brand-blue"
              />
            </div>
            <div>
              <label htmlFor="admin-login-password" className="mb-1.5 block text-sm font-semibold text-foreground">
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-login-password"
                  type={showPw ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-full border border-input bg-card px-4 py-2.5 pr-11 text-sm text-foreground outline-none focus:border-brand-blue"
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
            disabled={signingIn}
            className="mt-6 h-auto w-full rounded-full bg-auth-action px-4 py-3 text-sm font-medium text-auth-header-foreground hover:opacity-90 disabled:opacity-60"
          >
            {signingIn ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </ClinicEntryFrame>
    );
  }

  if (state === "forbidden") {
    return (
      <ClinicEntryFrame>
        <div className="w-full max-w-md rounded-[14px] border border-border bg-card p-6 text-center sm:p-7">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-hub-highlight text-hub-navy">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-auth-heading">Access denied</h1>
          <p className="mt-2 text-sm text-hub-body">
            You do not have permission to view this page.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <Button variant="plain" type="button" onClick={handleSignOut} className="workspace-action h-10 w-full text-sm font-medium">
              Sign out
            </Button>
            <Link to="/signin" className="text-sm font-semibold text-auth-register hover:opacity-90">
              Back to sign-in
            </Link>
          </div>
        </div>
      </ClinicEntryFrame>
    );
  }

  return (
    <div className="min-h-screen bg-hub-bg font-sans text-hub-body">
      <header className="workspace-header grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-hub-navy px-5 py-3 sm:flex sm:justify-between">
        <WorkspaceBrand />
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="plain"
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="workspace-header-control inline-flex items-center justify-center"
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-5 py-8 sm:px-8">
        <h1 className="workspace-heading text-2xl sm:text-3xl">Clinic administration</h1>

        <section className="workspace-card bg-card p-6">
          <h2 className="workspace-heading text-xl">Pending clinics ({pending.length})</h2>
          {pending.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No clinics are currently awaiting approval.</p>
          ) : (
            <ul className="mt-4 divide-y divide-hub-line">
              {pending.map((clinic) => (
                <li key={clinic.id} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p data-no-translate className="text-base font-semibold text-hub-ink">{clinic.name}</p>
                    <p className="text-muted-foreground">
                      {CLINIC_TYPE_LABELS[clinic.clinicType]} ·{" "}
                      <span data-no-translate>{clinic.city}, {clinic.country}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Admin: <span data-no-translate>{clinic.adminName} ({clinic.adminEmail})</span> · Submitted {formatClinicDate(clinic.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      variant="plain"
                      type="button"
                      disabled={busyId === clinic.id}
                      onClick={() => void handleDecision(clinic.id, "approved")}
                      className="workspace-action h-9 px-4 text-sm font-medium"
                    >
                      <Check className="mr-1.5 h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      type="button"
                      disabled={busyId === clinic.id}
                      onClick={() => void handleDecision(clinic.id, "rejected")}
                      className="h-9 rounded-full border-destructive px-4 text-sm font-medium text-destructive hover:bg-destructive/10"
                    >
                      <X className="mr-1.5 h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="workspace-card bg-card p-6">
          <h2 className="workspace-heading text-xl">Approved clinics ({approved.length})</h2>
          {approved.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">No clinics have been approved yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-hub-line">
              {approved.map((clinic) => (
                <li key={clinic.id} className="flex flex-col gap-1 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p data-no-translate className="font-semibold text-hub-ink">{clinic.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {CLINIC_TYPE_LABELS[clinic.clinicType]} ·{" "}
                      <span data-no-translate>{clinic.city}, {clinic.country}</span> · Admin:{" "}
                      <span data-no-translate>{clinic.adminName} ({clinic.adminEmail})</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    <span>{clinic.memberCount} {clinic.memberCount === 1 ? "member" : "members"}</span>
                    {clinic.reviewedAt && <span>Approved {formatClinicDate(clinic.reviewedAt)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}