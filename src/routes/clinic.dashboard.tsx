import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";
import { Building2, Clock, LogOut, MailPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { WorkspaceBrand, WorkspaceBell } from "@/components/WorkspaceBrand";
import { ClinicProfileCard } from "@/components/ClinicProfileCard";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { sendTransactionalEmail } from "@/lib/email/send";
import {
  canEditClinicProfile,
  canRegisterAnotherClinic,
  canInviteClinicStaff,
  CLINIC_ROLE_LABELS,
  CLINIC_STATUS_LABELS,
  CLINIC_TYPE_LABELS,
  clinicInviteSchema,
  formatClinicDate,
  INVITABLE_ROLES,
  shouldShowClinicSwitcher,
  type ClinicType,
  type InvitableClinicRole,
} from "@/lib/clinic";
import {
  getMyClinicDashboard,
  inviteClinicStaff,
  updateClinicProfile,
  type ClinicInvitationRow,
  type ClinicMemberRow,
  type UserClinicSummary,
} from "@/lib/clinic.functions";

export const Route = createFileRoute("/clinic/dashboard")({
  head: () => ({
    meta: [
      { title: "Clinic dashboard — GlobeDoc" },
      { name: "description", content: "Manage your clinic profile and staff on GlobeDoc." },
      { property: "og:title", content: "Clinic dashboard — GlobeDoc" },
      { property: "og:description", content: "Manage your clinic profile and staff on GlobeDoc." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicDashboardPage,
});

function ClinicDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchDashboard = useServerFn(getMyClinicDashboard);
  const saveClinic = useServerFn(updateClinicProfile);
  const createInvite = useServerFn(inviteClinicStaff);

  const [loading, setLoading] = useState(true);
  const [clinics, setClinics] = useState<UserClinicSummary[]>([]);
  const [activeClinic, setActiveClinic] = useState<UserClinicSummary | null>(null);
  const [members, setMembers] = useState<ClinicMemberRow[]>([]);
  const [invitations, setInvitations] = useState<ClinicInvitationRow[]>([]);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<InvitableClinicRole>("clinician");
  const [inviting, setInviting] = useState(false);

  const loadDashboard = useCallback(
    async (clinicId?: string) => {
      setLoading(true);
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          navigate({ to: "/clinic/signin", replace: true });
          return;
        }
        const res = await fetchDashboard({ data: clinicId ? { clinicId } : {} });
        setClinics(res.clinics);
        setActiveClinic(res.activeClinic);
        setMembers(res.members);
        setInvitations(res.invitations);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not load clinic dashboard.");
      } finally {
        setLoading(false);
      }
    },
    [fetchDashboard, navigate],
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleSignOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/clinic/signin", replace: true });
  };

  const handleSaveProfile = async (values: {
    clinicId: string;
    name: string;
    country: string;
    city: string;
    clinicType: ClinicType;
  }) => {
    await saveClinic({ data: values });
    await loadDashboard(values.clinicId);
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClinic) return;
    const parsed = clinicInviteSchema.safeParse({
      clinicId: activeClinic.id,
      email: inviteEmail,
      role: inviteRole,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please enter a valid email address.");
      return;
    }
    setInviting(true);
    try {
      const res = await createInvite({ data: parsed.data });
      const emailRes = await sendTransactionalEmail({
        templateName: "clinic-staff-invite",
        recipientEmail: res.recipientEmail,
        idempotencyKey: `clinic-invite-${res.invitationId}`,
        templateData: {
          clinicName: res.clinicName,
          roleLabel: res.roleLabel,
          inviterName: res.inviterName,
          inviteUrl: res.inviteUrl,
        },
      });
      if (emailRes.success) {
        toast.success(`Invitation sent to ${res.recipientEmail}.`);
      } else if (emailRes.reason === "email_suppressed") {
        toast.error("Invitation created, but this email address has unsubscribed from GlobeDoc emails.");
      } else {
        toast.error(emailRes.error ?? "Invitation created, but the email could not be sent.");
      }
      setInviteEmail("");
      await loadDashboard(activeClinic.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not invite staff member.");
    } finally {
      setInviting(false);
    }
  };

  const showSwitcher = shouldShowClinicSwitcher(clinics.length);

  return (
    <div className="min-h-screen bg-hub-bg font-sans text-hub-body">
      <header className="workspace-header grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 bg-hub-navy px-5 py-3 sm:flex sm:justify-between">
        <WorkspaceBrand clinic />
        <div className="flex shrink-0 items-center gap-2">
          <WorkspaceBell />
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

      <main className="mx-auto max-w-4xl space-y-6 px-5 py-8 sm:px-8">
        <div role="status" className="workspace-card flex items-center gap-3 bg-hub-highlight px-4 py-3 text-sm font-medium text-hub-ink">
          <span>Demo – patient features coming soon</span>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="workspace-heading text-2xl sm:text-3xl">Clinic dashboard</h1>
            {canRegisterAnotherClinic(clinics) && (
              <Link to="/clinic/register" className="mt-2 inline-block text-sm text-hub-navy underline hover:opacity-90">
                Register another clinic
              </Link>
            )}
            {activeClinic && (
              <p data-no-translate className="mt-1 text-sm text-muted-foreground">
                {activeClinic.name} · {CLINIC_ROLE_LABELS[activeClinic.role]}
              </p>
            )}
          </div>

          {showSwitcher && activeClinic && (
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-hub-navy" />
              <label htmlFor="clinic-switcher" className="sr-only">Switch clinic</label>
              <select
                id="clinic-switcher"
                aria-label="Switch clinic"
                value={activeClinic.id}
                onChange={(e) => void loadDashboard(e.target.value)}
                className="rounded-full border border-hub-line bg-card px-4 py-2 text-sm font-medium text-hub-ink outline-none focus:border-hub-navy"
              >
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({CLINIC_STATUS_LABELS[c.status]})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {loading ? (
          <div className="workspace-card bg-card p-6 text-sm text-muted-foreground">Loading clinic details…</div>
        ) : !activeClinic ? (
          <section className="workspace-card bg-card p-6">
            <h2 className="workspace-heading text-xl">No clinic linked yet</h2>
            <p className="mt-2 text-sm text-hub-body">
              Your account is not linked to a clinic organisation yet.
            </p>
            <div className="mt-5">
              <Button asChild variant="plain" className="workspace-action h-10 px-6 text-sm font-medium">
                <Link to="/clinic">Register your clinic</Link>
              </Button>
            </div>
          </section>
        ) : activeClinic.status === "pending" ? (
          <section className="workspace-card bg-card p-6">
            <div className="flex items-center gap-2 text-hub-navy">
              <Clock className="h-5 w-5" />
              <h2 className="workspace-heading text-xl">Your clinic is awaiting approval</h2>
            </div>
            <p className="mt-3 text-sm text-hub-body">
              Thank you – your clinic will be reviewed shortly.
            </p>
            <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-hub-line pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Clinic name</dt>
                <dd data-no-translate className="font-medium text-hub-ink">{activeClinic.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Type</dt>
                <dd className="font-medium text-hub-ink">{CLINIC_TYPE_LABELS[activeClinic.clinicType]}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Location</dt>
                <dd data-no-translate className="font-medium text-hub-ink">{activeClinic.city}, {activeClinic.country}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Submitted</dt>
                <dd className="font-medium text-hub-ink">{formatClinicDate(activeClinic.createdAt)}</dd>
              </div>
            </dl>
          </section>
        ) : activeClinic.status === "rejected" ? (
          <section className="workspace-card bg-card p-6">
            <h2 className="workspace-heading text-xl">Application not approved</h2>
            <p className="mt-2 text-sm text-hub-body">
              Your registration for <strong data-no-translate>{activeClinic.name}</strong> was not approved. Please contact GlobeDoc if you have questions.
            </p>
          </section>
        ) : (
          <div className="space-y-6">
            <ClinicProfileCard
              key={activeClinic.id}
              clinic={activeClinic}
              canEdit={canEditClinicProfile(activeClinic.role, activeClinic.status)}
              onSave={handleSaveProfile}
            />

            {canInviteClinicStaff(activeClinic.role, activeClinic.status) && (
              <section className="workspace-card bg-card p-6">
                <div className="flex items-center gap-2">
                  <MailPlus className="h-5 w-5 text-hub-navy" />
                  <h2 className="workspace-heading text-xl">Invite staff</h2>
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Send an email link so colleagues can create their account and join this clinic.
                </p>
                <form onSubmit={handleInviteSubmit} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_170px_auto]">
                  <div>
                    <label htmlFor="invite-staff-email" className="sr-only">Staff work email</label>
                    <input
                      id="invite-staff-email"
                      type="email"
                      required
                      placeholder="colleague@clinic.org"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      className="w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-hub-navy"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-staff-role" className="sr-only">Role</label>
                    <select
                      id="invite-staff-role"
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as InvitableClinicRole)}
                      className="w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-hub-navy"
                    >
                      {INVITABLE_ROLES.map((r) => (
                        <option key={r} value={r}>{CLINIC_ROLE_LABELS[r]}</option>
                      ))}
                    </select>
                  </div>
                  <Button variant="plain" type="submit" disabled={inviting} className="workspace-action h-10 px-6 text-sm font-medium">
                    {inviting ? "Sending…" : "Invite staff"}
                  </Button>
                </form>
              </section>
            )}

            <section className="workspace-card bg-card p-6">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-hub-navy" />
                <h2 className="workspace-heading text-xl">Staff list</h2>
              </div>

              <ul className="mt-4 divide-y divide-hub-line">
                {members.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0">
                      <p data-no-translate className="font-medium text-hub-ink">{m.fullName}</p>
                      <p data-no-translate className="text-xs text-muted-foreground">{m.email}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-hub-highlight px-2.5 py-0.5 text-xs font-semibold text-hub-navy">
                        {CLINIC_ROLE_LABELS[m.role]}
                      </span>
                      <span className="text-xs text-muted-foreground">{formatClinicDate(m.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>

              {invitations.length > 0 && (
                <div className="mt-5 border-t border-hub-line pt-4">
                  <h3 className="text-sm font-semibold text-hub-ink">Pending invitations</h3>
                  <ul className="mt-2 divide-y divide-hub-line">
                    {invitations.map((inv) => (
                      <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                        <span data-no-translate className="text-hub-ink">{inv.email}</span>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="rounded-full border border-hub-line px-2.5 py-0.5 font-medium text-hub-ink">
                            {CLINIC_ROLE_LABELS[inv.role]}
                          </span>
                          <span>Invited {formatClinicDate(inv.createdAt)}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}