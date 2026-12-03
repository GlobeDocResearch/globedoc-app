import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ClinicEntryFrame } from "@/components/ClinicEntryFrame";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getMyClinicDashboard } from "@/lib/clinic.functions";
import { getClinicEntryDestination } from "@/lib/clinic";

export const Route = createFileRoute("/clinic/")({
  head: () => ({
    meta: [
      { title: "Clinic login — GlobeDoc" },
      { name: "description", content: "Sign in, register your clinic, or access your GlobeDoc clinic dashboard." },
      { property: "og:title", content: "Clinic login — GlobeDoc" },
      { property: "og:description", content: "Sign in, register your clinic, or access your GlobeDoc clinic dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicEntryPage,
});

function ClinicEntryPage() {
  const navigate = useNavigate();
  const fetchDashboard = useServerFn(getMyClinicDashboard);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    void (async () => {
      try {
        const { data: { user }, error: sessionError } = await supabase.auth.getUser();
        if (sessionError && sessionError.name !== "AuthSessionMissingError") throw sessionError;
        const clinics = user ? (await fetchDashboard({ data: {} })).clinics : [];
        if (!active) return;
        await navigate({ to: getClinicEntryDestination(Boolean(user), clinics), replace: true });
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load clinic details.");
      }
    })();
    return () => { active = false; };
  }, [fetchDashboard, navigate, attempt]);

  return (
    <ClinicEntryFrame>
      {error ? (
        <div className="mt-7 text-center">
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Button variant="plain" className="mt-3 text-auth-register" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </Button>
        </div>
      ) : <p role="status" className="mt-7 text-sm text-muted-foreground">Loading clinic details…</p>}
    </ClinicEntryFrame>
  );
}
