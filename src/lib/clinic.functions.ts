import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  acceptInviteSchema,
  CLINIC_ROLE_LABELS,
  clinicInviteSchema,
  clinicProfileUpdateSchema,
  clinicRegistrationSchema,
  isSuperAdminEmail,
  type ClinicRole,
  type ClinicStatus,
  type ClinicType,
  type InvitableClinicRole,
} from "./clinic";

function createServerPublishableClient() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Server configuration error");
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

function getRequestOrigin(): string {
  try {
    const req = getRequest();
    if (req?.url) return new URL(req.url).origin;
  } catch {
    // fall back to primary domain
  }
  return "https://ai.globedoc.com";
}

function generateRandomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function assertSuperAdmin(
  supabase: ReturnType<typeof createClient<Database>>,
  userId: string,
): Promise<void> {
  const [{ data: isAdmin, error: rpcErr }, { data: userData, error: userErr }] = await Promise.all([
    supabase.rpc("is_super_admin", { _user_id: userId }),
    supabase.auth.getUser(),
  ]);
  if (
    rpcErr ||
    userErr ||
    !isAdmin ||
    !userData.user ||
    !isSuperAdminEmail(userData.user.email) ||
    !userData.user.email_confirmed_at
  ) {
    throw new Error("Forbidden");
  }
}

export const registerClinic = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => clinicRegistrationSchema.parse(input))
  .handler(async ({ data }) => {
    const normalizedEmail = data.adminEmail.trim().toLowerCase();
    const supabasePublic = createServerPublishableClient();
    const origin = getRequestOrigin();

    let userId: string | null = null;
    let needsEmailConfirmation = false;

    const { data: signUpData, error: signUpError } = await supabasePublic.auth.signUp({
      email: normalizedEmail,
      password: data.password,
      options: {
        emailRedirectTo: `${origin}/clinic/signin`,
        data: {
          account_type: "clinic",
          full_name: data.adminName,
        },
      },
    });

    const looksExisting =
      (signUpError && /already|registered|exists/i.test(signUpError.message)) ||
      (!signUpError && signUpData.user && Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0);

    if (looksExisting) {
      const { data: signInData, error: signInError } = await supabasePublic.auth.signInWithPassword({
        email: normalizedEmail,
        password: data.password,
      });
      if (signInError || !signInData.user) {
        throw new Error(
          "An account with this email already exists. Please use your existing password or sign in first.",
        );
      }
      userId = signInData.user.id;
      needsEmailConfirmation = !signInData.user.email_confirmed_at;
    } else if (signUpError || !signUpData.user) {
      throw new Error(signUpError?.message ?? "Could not create your account. Please try again.");
    } else {
      userId = signUpData.user.id;
      needsEmailConfirmation = !signUpData.session;
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: clinic, error: clinicErr } = await supabaseAdmin
      .from("clinics")
      .insert({
        name: data.clinicName,
        country: data.country,
        city: data.city,
        clinic_type: data.clinicType,
        status: "pending",
        created_by: userId,
      })
      .select("id, name, status")
      .single();

    if (clinicErr || !clinic) {
      throw new Error("Could not register your clinic. Please try again.");
    }

    const { error: memberErr } = await supabaseAdmin.from("clinic_members").insert({
      clinic_id: clinic.id,
      user_id: userId,
      role: "admin",
      full_name: data.adminName,
      email: normalizedEmail,
    });

    if (memberErr) {
      await supabaseAdmin.from("clinics").delete().eq("id", clinic.id);
      throw new Error("Could not link administrator account to clinic.");
    }

    return {
      clinicId: clinic.id,
      clinicName: clinic.name,
      status: clinic.status as ClinicStatus,
      needsEmailConfirmation,
    };
  });

export interface AdminClinicItem {
  id: string;
  name: string;
  country: string;
  city: string;
  clinicType: ClinicType;
  status: ClinicStatus;
  createdAt: string;
  reviewedAt: string | null;
  adminName: string;
  adminEmail: string;
  memberCount: number;
}

export const getAdminClinics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const [{ data: clinics, error: clinicsErr }, { data: members, error: membersErr }] = await Promise.all([
      context.supabase
        .from("clinics")
        .select("id, name, country, city, clinic_type, status, created_at, reviewed_at")
        .in("status", ["pending", "approved"])
        .order("created_at", { ascending: false }),
      context.supabase
        .from("clinic_members")
        .select("clinic_id, role, full_name, email"),
    ]);

    if (clinicsErr || membersErr) {
      throw new Error("Failed to load clinics");
    }

    const adminByClinic = new Map<string, { fullName: string; email: string }>();
    const countByClinic = new Map<string, number>();
    for (const m of members ?? []) {
      countByClinic.set(m.clinic_id, (countByClinic.get(m.clinic_id) ?? 0) + 1);
      if (m.role === "admin" && !adminByClinic.has(m.clinic_id)) {
        adminByClinic.set(m.clinic_id, { fullName: m.full_name, email: m.email });
      }
    }

    const mapped: AdminClinicItem[] = (clinics ?? []).map((c) => {
      const admin = adminByClinic.get(c.id);
      return {
        id: c.id,
        name: c.name,
        country: c.country,
        city: c.city,
        clinicType: c.clinic_type as ClinicType,
        status: c.status as ClinicStatus,
        createdAt: c.created_at,
        reviewedAt: c.reviewed_at,
        adminName: admin?.fullName ?? "—",
        adminEmail: admin?.email ?? "—",
        memberCount: countByClinic.get(c.id) ?? 0,
      };
    });

    return {
      pending: mapped.filter((c) => c.status === "pending"),
      approved: mapped.filter((c) => c.status === "approved"),
    };
  });

const reviewClinicSchema = z.object({
  clinicId: z.string().uuid(),
  decision: z.enum(["approved", "rejected"]),
});

export const reviewClinic = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reviewClinicSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context.supabase, context.userId);

    const { data: updated, error } = await context.supabase
      .from("clinics")
      .update({
        status: data.decision,
        reviewed_by: context.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", data.clinicId)
      .eq("status", "pending")
      .select("id, status")
      .maybeSingle();

    if (error || !updated) {
      throw new Error("Could not update clinic status.");
    }
    return { id: updated.id, status: updated.status as ClinicStatus };
  });

export interface UserClinicSummary {
  id: string;
  name: string;
  country: string;
  city: string;
  clinicType: ClinicType;
  status: ClinicStatus;
  role: ClinicRole;
  createdAt: string;
}

export interface ClinicMemberRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: ClinicRole;
  createdAt: string;
}

export interface ClinicInvitationRow {
  id: string;
  email: string;
  role: InvitableClinicRole;
  status: string;
  invitedByName: string | null;
  createdAt: string;
  expiresAt: string;
}

const dashboardInputSchema = z.object({
  clinicId: z.string().uuid().optional(),
});

export const getMyClinicDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => dashboardInputSchema.parse(input ?? {}))
  .handler(async ({ data, context }) => {
    const { data: memberships, error: memErr } = await context.supabase
      .from("clinic_members")
      .select("clinic_id, role")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true });

    if (memErr) throw new Error("Failed to load clinics");
    if (!memberships || memberships.length === 0) {
      return {
        clinics: [] as UserClinicSummary[],
        activeClinic: null as UserClinicSummary | null,
        members: [] as ClinicMemberRow[],
        invitations: [] as ClinicInvitationRow[],
      };
    }

    const clinicIds = memberships.map((m) => m.clinic_id);
    const { data: clinicRows, error: clinicErr } = await context.supabase
      .from("clinics")
      .select("id, name, country, city, clinic_type, status, created_at")
      .in("id", clinicIds);

    if (clinicErr) throw new Error("Failed to load clinic details");

    const clinicMap = new Map((clinicRows ?? []).map((c) => [c.id, c]));
    const clinics: UserClinicSummary[] = [];
    for (const m of memberships) {
      const c = clinicMap.get(m.clinic_id);
      if (!c) continue;
      clinics.push({
        id: c.id,
        name: c.name,
        country: c.country,
        city: c.city,
        clinicType: c.clinic_type as ClinicType,
        status: c.status as ClinicStatus,
        role: m.role as ClinicRole,
        createdAt: c.created_at,
      });
    }

    const activeClinic =
      (data.clinicId ? clinics.find((c) => c.id === data.clinicId) : undefined) ??
      clinics.find((c) => c.status === "approved") ??
      clinics[0] ??
      null;

    if (!activeClinic) {
      return {
        clinics,
        activeClinic: null,
        members: [] as ClinicMemberRow[],
        invitations: [] as ClinicInvitationRow[],
      };
    }

    const [{ data: memberRows }, { data: inviteRows }] = await Promise.all([
      context.supabase
        .from("clinic_members")
        .select("id, user_id, full_name, email, role, created_at")
        .eq("clinic_id", activeClinic.id)
        .order("created_at", { ascending: true }),
      context.supabase
        .from("clinic_invitations")
        .select("id, email, role, status, invited_by_name, created_at, expires_at")
        .eq("clinic_id", activeClinic.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false }),
    ]);

    return {
      clinics,
      activeClinic,
      members: (memberRows ?? []).map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.full_name,
        email: m.email,
        role: m.role as ClinicRole,
        createdAt: m.created_at,
      })),
      invitations: (inviteRows ?? []).map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role as InvitableClinicRole,
        status: inv.status,
        invitedByName: inv.invited_by_name,
        createdAt: inv.created_at,
        expiresAt: inv.expires_at,
      })),
    };
  });

export const updateClinicProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clinicProfileUpdateSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: updated, error } = await context.supabase
      .from("clinics")
      .update({
        name: data.name,
        country: data.country,
        city: data.city,
        clinic_type: data.clinicType,
      })
      .eq("id", data.clinicId)
      .select("id, name, country, city, clinic_type, status")
      .maybeSingle();

    if (error || !updated) {
      throw new Error(error?.message ?? "Could not update clinic profile.");
    }
    return {
      id: updated.id,
      name: updated.name,
      country: updated.country,
      city: updated.city,
      clinicType: updated.clinic_type as ClinicType,
      status: updated.status as ClinicStatus,
    };
  });

export const inviteClinicStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => clinicInviteSchema.parse(input))
  .handler(async ({ data, context }) => {
    const normalizedEmail = data.email.trim().toLowerCase();

    const [{ data: membership }, { data: clinic }] = await Promise.all([
      context.supabase
        .from("clinic_members")
        .select("role, full_name")
        .eq("clinic_id", data.clinicId)
        .eq("user_id", context.userId)
        .maybeSingle(),
      context.supabase
        .from("clinics")
        .select("id, name, status")
        .eq("id", data.clinicId)
        .maybeSingle(),
    ]);

    if (!membership || membership.role !== "admin") {
      throw new Error("Only clinic administrators can invite staff.");
    }
    if (!clinic || clinic.status !== "approved") {
      throw new Error("Staff can only be invited after the clinic is approved.");
    }

    const { data: existingMembers } = await context.supabase
      .from("clinic_members")
      .select("email")
      .eq("clinic_id", data.clinicId);

    if ((existingMembers ?? []).some((m) => m.email.toLowerCase() === normalizedEmail)) {
      throw new Error("This person is already a member of this clinic.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Revoke any previous pending invite for this email in this clinic
    await supabaseAdmin
      .from("clinic_invitations")
      .update({ status: "revoked" })
      .eq("clinic_id", data.clinicId)
      .ilike("email", normalizedEmail)
      .eq("status", "pending");

    const rawToken = generateRandomToken();
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: invitation, error: invErr } = await supabaseAdmin
      .from("clinic_invitations")
      .insert({
        clinic_id: data.clinicId,
        email: normalizedEmail,
        role: data.role,
        token_hash: tokenHash,
        invited_by: context.userId,
        invited_by_name: membership.full_name,
        status: "pending",
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (invErr || !invitation) {
      throw new Error("Could not create staff invitation.");
    }

    const origin = getRequestOrigin();
    const inviteUrl = `${origin}/clinic/invite?token=${encodeURIComponent(rawToken)}`;

    return {
      invitationId: invitation.id,
      inviteUrl,
      clinicName: clinic.name,
      roleLabel: CLINIC_ROLE_LABELS[data.role],
      inviterName: membership.full_name,
      recipientEmail: normalizedEmail,
    };
  });

export const getClinicInvitation = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ token: z.string().trim().min(16).max(200) }).parse(input))
  .handler(async ({ data }) => {
    const tokenHash = await sha256Hex(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: invite } = await supabaseAdmin
      .from("clinic_invitations")
      .select("id, clinic_id, email, role, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invite) return { state: "invalid" as const };
    if (invite.status === "accepted") return { state: "accepted" as const };
    if (invite.status !== "pending") return { state: "invalid" as const };
    if (new Date(invite.expires_at).getTime() <= Date.now()) return { state: "expired" as const };

    const { data: clinic } = await supabaseAdmin
      .from("clinics")
      .select("name, city, country, status")
      .eq("id", invite.clinic_id)
      .maybeSingle();

    if (!clinic || clinic.status !== "approved") return { state: "invalid" as const };

    return {
      state: "valid" as const,
      clinicName: clinic.name,
      city: clinic.city,
      country: clinic.country,
      role: invite.role as InvitableClinicRole,
      email: invite.email,
    };
  });

export const acceptClinicInvitation = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => acceptInviteSchema.parse(input))
  .handler(async ({ data }) => {
    const tokenHash = await sha256Hex(data.token);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: invite } = await supabaseAdmin
      .from("clinic_invitations")
      .select("id, clinic_id, email, role, status, expires_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (!invite || invite.status !== "pending" || new Date(invite.expires_at).getTime() <= Date.now()) {
      throw new Error("This invitation link is invalid or has expired.");
    }

    const { data: clinic } = await supabaseAdmin
      .from("clinics")
      .select("id, name, status")
      .eq("id", invite.clinic_id)
      .maybeSingle();

    if (!clinic || clinic.status !== "approved") {
      throw new Error("This clinic is no longer active.");
    }

    const normalizedEmail = invite.email.trim().toLowerCase();
    const supabasePublic = createServerPublishableClient();
    let userId: string | null = null;

    if (data.existingAccount) {
      const { data: signInData, error: signInErr } = await supabasePublic.auth.signInWithPassword({
        email: normalizedEmail,
        password: data.password,
      });
      if (signInErr || !signInData.user) {
        throw new Error("Incorrect password for this account.");
      }
      userId = signInData.user.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: data.password,
        email_confirm: true,
        user_metadata: {
          account_type: "clinic",
          full_name: data.fullName,
        },
      });

      if (createErr) {
        if (/already|exists|registered/i.test(createErr.message)) {
          const { data: signInData, error: signInErr } = await supabasePublic.auth.signInWithPassword({
            email: normalizedEmail,
            password: data.password,
          });
          if (signInErr || !signInData.user) {
            throw new Error(
              "An account with this email already exists. Switch to 'Sign in with existing account' and enter your password.",
            );
          }
          userId = signInData.user.id;
        } else {
          throw new Error(createErr.message);
        }
      } else if (created.user) {
        userId = created.user.id;
      }
    }

    if (!userId) {
      throw new Error("Could not complete account setup.");
    }

    const { error: memErr } = await supabaseAdmin
      .from("clinic_members")
      .upsert(
        {
          clinic_id: invite.clinic_id,
          user_id: userId,
          role: invite.role,
          full_name: data.fullName,
          email: normalizedEmail,
        },
        { onConflict: "clinic_id,user_id" },
      );

    if (memErr) {
      throw new Error("Could not link your account to the clinic.");
    }

    await supabaseAdmin
      .from("clinic_invitations")
      .update({
        status: "accepted",
        accepted_at: new Date().toISOString(),
        accepted_by: userId,
      })
      .eq("id", invite.id);

    return {
      clinicId: clinic.id,
      clinicName: clinic.name,
      email: normalizedEmail,
    };
  });