import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import headerLogo from "@/assets/globedoc-globe.svg";

export const Route = createFileRoute("/unsubscribe")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search["token"] === "string" ? search["token"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Unsubscribe — GlobeDoc" },
      { name: "description", content: "Manage GlobeDoc email preferences." },
      { property: "og:title", content: "Unsubscribe — GlobeDoc" },
      { property: "og:description", content: "Manage GlobeDoc email preferences." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: UnsubscribePage,
});

type Status = "loading" | "valid" | "already_unsubscribed" | "done" | "invalid" | "error";

function UnsubscribePage() {
  const { token } = Route.useSearch();
  const [status, setStatus] = useState<Status>("loading");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/email/unsubscribe?token=${encodeURIComponent(token)}`);
        const data = (await res.json().catch(() => ({}))) as { valid?: boolean; reason?: string };
        if (cancelled) return;
        if (data.valid) setStatus("valid");
        else if (data.reason === "already_unsubscribed") setStatus("already_unsubscribed");
        else setStatus("invalid");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const onConfirm = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      const res = await fetch("/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (res.ok) setStatus("done");
      else setStatus("error");
    } catch {
      setStatus("error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="entry-page flex min-h-screen flex-col bg-hub-bg font-sans text-hub-body">
      <header className="w-full bg-hub-navy">
        <div className="entry-header-inner flex items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <a href="https://globedoc.com" className="flex items-center gap-3">
            <div className="hub-hexagon flex h-[50px] w-[50px] items-center justify-center bg-white">
              <img src={headerLogo} alt="GlobeDoc" className="h-9 w-9" />
            </div>
            <span className="entry-header-brand font-serif text-2xl leading-none">
              <span className="font-semibold text-hub-on-navy">GlobeDoc</span>{" "}
              <span className="entry-wordmark-sub font-normal text-hub-sky">Research Hub</span>
            </span>
          </a>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center px-5 py-14">
        <div className="w-full max-w-md rounded-[14px] border border-border bg-card p-6 text-center sm:p-7">
          <h1 className="text-2xl font-semibold text-auth-heading">Email preferences</h1>
          {status === "loading" && (
            <p className="mt-4 text-sm text-muted-foreground">Checking your unsubscribe link…</p>
          )}
          {status === "valid" && (
            <>
              <p className="mt-4 text-sm text-hub-body">
                Confirm below if you no longer wish to receive app emails from GlobeDoc.
              </p>
              <Button
                variant="plain"
                type="button"
                disabled={submitting}
                onClick={onConfirm}
                className="mt-6 h-auto w-full rounded-full bg-auth-action px-4 py-3 text-sm font-medium text-auth-header-foreground hover:opacity-90 disabled:opacity-60"
              >
                {submitting ? "Updating…" : "Confirm unsubscribe"}
              </Button>
            </>
          )}
          {status === "done" && (
            <p className="mt-4 text-sm text-hub-body">You have been unsubscribed from GlobeDoc app emails.</p>
          )}
          {status === "already_unsubscribed" && (
            <p className="mt-4 text-sm text-hub-body">This email address is already unsubscribed.</p>
          )}
          {status === "invalid" && (
            <p className="mt-4 text-sm text-hub-body">This unsubscribe link is invalid or has expired.</p>
          )}
          {status === "error" && (
            <p className="mt-4 text-sm text-destructive">We could not process your request. Please try again.</p>
          )}
          <p className="mt-6 text-sm">
            <Link to="/signin" className="font-semibold text-auth-register hover:opacity-90">
              Back to sign-in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}