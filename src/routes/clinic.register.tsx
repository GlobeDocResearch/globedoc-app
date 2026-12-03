import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { CheckCircle2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { ClinicEntryFrame } from "@/components/ClinicEntryFrame";
import { Button } from "@/components/ui/button";
import { COUNTRIES } from "@/lib/countries";
import { CLINIC_TYPE_LABELS, CLINIC_TYPES, type ClinicType } from "@/lib/clinic";
import { registerClinic, registerSignedInClinic } from "@/lib/clinic.functions";
import { supabase } from "@/integrations/supabase/client";
import { createClinicRegistrationSubmitter } from "@/lib/clinicRegistrationSubmit";

export const Route = createFileRoute("/clinic/register")({
  head: () => ({
    meta: [
      { title: "Register your clinic — GlobeDoc" },
      { name: "description", content: "Register your clinic or hospital organisation on GlobeDoc." },
      { property: "og:title", content: "Register your clinic — GlobeDoc" },
      { property: "og:description", content: "Register your clinic or hospital organisation on GlobeDoc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicRegisterPage,
});

function ClinicRegisterPage() {
  const runRegister = useServerFn(registerClinic);
  const runSignedInRegister = useServerFn(registerSignedInClinic);
  const submitRegistration = useRef(createClinicRegistrationSubmitter());
  const registrationId = useRef<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [clinicName, setClinicName] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [clinicType, setClinicType] = useState<ClinicType>("clinic");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ needsEmailConfirmation: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUser(data.user);
      setCheckingSession(false);
    }).catch(() => {
      if (active) setCheckingSession(false);
    });
    return () => { active = false; };
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingSession || submitted) return;
    registrationId.current ??= crypto.randomUUID();
    try {
      const res = await submitRegistration.current({
        registrationId: registrationId.current,
        clinicName, country, city, clinicType,
        adminName: user ? String(user.user_metadata["full_name"] || user.email || "Clinic admin") : adminName,
        adminEmail, password,
      }, Boolean(user), {
        registerNew: (data) => runRegister({ data }),
        registerSignedIn: (data) => runSignedInRegister({ data }),
        setSubmitting,
      });
      if (res) setSubmitted(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    }
  };

  const inputClass =
    "w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-brand-blue";

  return (
    <ClinicEntryFrame>
      <h1 className="text-center text-2xl font-semibold text-auth-heading sm:text-3xl">
        Register your clinic
      </h1>

      {submitted ? (
        <div className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 text-center sm:p-7">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-hub-highlight text-hub-navy">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-auth-heading">Pending approval</h2>
          <p className="mt-3 text-sm text-hub-body">
            Thank you – your clinic will be reviewed shortly.
          </p>
          {submitted.needsEmailConfirmation && (
            <p className="mt-3 text-xs text-muted-foreground">
              We have also sent a confirmation link to your email address so you can sign in once verified.
            </p>
          )}
          <div className="mt-6">
            <Button asChild variant="plain" className="h-auto w-full rounded-full bg-auth-action px-4 py-3 text-sm font-medium text-auth-header-foreground hover:opacity-90">
              {user ? <Link to="/clinic/dashboard">Clinic dashboard</Link> : <Link to="/clinic/signin">Go to clinic sign-in</Link>}
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={onSubmit}
          className="mt-7 w-full max-w-md rounded-[14px] border border-border bg-card p-6 sm:p-7"
        >
          <div className="space-y-4">
            <div>
              <label htmlFor="clinic-name" className="mb-1.5 block text-sm font-semibold text-foreground">
                Clinic name
              </label>
              <input id="clinic-name" type="text" required value={clinicName} onChange={(e) => setClinicName(e.target.value)} className={inputClass} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="clinic-country" className="mb-1.5 block text-sm font-semibold text-foreground">
                  Country
                </label>
                <select id="clinic-country" required value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass}>
                  <option value="">Select country</option>
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="clinic-city" className="mb-1.5 block text-sm font-semibold text-foreground">
                  City
                </label>
                <input id="clinic-city" type="text" required value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
              </div>
            </div>

            <div>
              <label htmlFor="clinic-type" className="mb-1.5 block text-sm font-semibold text-foreground">
                Type
              </label>
              <select
                id="clinic-type"
                value={clinicType}
                onChange={(e) => setClinicType(e.target.value as ClinicType)}
                className={inputClass}
              >
                {CLINIC_TYPES.map((ct) => (
                  <option key={ct} value={ct}>{CLINIC_TYPE_LABELS[ct]}</option>
                ))}
              </select>
            </div>

            {!user && !checkingSession && <>
            <div>
              <label htmlFor="admin-name" className="mb-1.5 block text-sm font-semibold text-foreground">
                Admin name
              </label>
              <input id="admin-name" type="text" required autoComplete="name" value={adminName} onChange={(e) => setAdminName(e.target.value)} className={inputClass} />
            </div>

            <div>
              <label htmlFor="admin-email" className="mb-1.5 block text-sm font-semibold text-foreground">
                Admin work email
              </label>
              <input id="admin-email" type="email" required autoComplete="username email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} className={inputClass} />
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-semibold text-foreground">
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPw ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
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
            </>}
          </div>

          <Button
            variant="plain"
            type="submit"
            disabled={submitting || checkingSession}
            className="mt-6 h-auto w-full rounded-full bg-auth-action px-4 py-3.5 text-sm font-medium text-auth-header-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Register your clinic"}
          </Button>

          {!user && <p className="mt-5 text-center text-sm text-muted-foreground">
            Already registered?{" "}
            <Link to="/clinic/signin" className="font-semibold text-auth-register hover:opacity-90">
              Sign in
            </Link>
          </p>}
        </form>
      )}
    </ClinicEntryFrame>
  );
}