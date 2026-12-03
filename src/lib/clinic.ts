import { z } from "zod";

export const SUPER_ADMIN_EMAIL = "niklas@globedoc.com";

export const CLINIC_TYPES = ["clinic", "hospital", "other"] as const;
export type ClinicType = (typeof CLINIC_TYPES)[number];

export const CLINIC_STATUSES = ["pending", "approved", "rejected"] as const;
export type ClinicStatus = (typeof CLINIC_STATUSES)[number];

export const CLINIC_ROLES = ["admin", "clinician", "staff"] as const;
export type ClinicRole = (typeof CLINIC_ROLES)[number];

export const INVITABLE_ROLES = ["clinician", "staff"] as const;
export type InvitableClinicRole = (typeof INVITABLE_ROLES)[number];

export const CLINIC_TYPE_LABELS: Record<ClinicType, string> = {
  clinic: "Clinic",
  hospital: "Hospital",
  other: "Other",
};

export const CLINIC_ROLE_LABELS: Record<ClinicRole, string> = {
  admin: "Clinic admin",
  clinician: "Clinician",
  staff: "Staff",
};

export const CLINIC_STATUS_LABELS: Record<ClinicStatus, string> = {
  pending: "Pending approval",
  approved: "Approved",
  rejected: "Rejected",
};

export const clinicFieldsSchema = z.object({
  clinicName: z.string().trim().min(1, "Clinic name is required").max(160, "Clinic name is too long"),
  country: z.string().trim().min(1, "Country is required").max(120, "Country is too long"),
  city: z.string().trim().min(1, "City is required").max(120, "City is too long"),
  clinicType: z.enum(CLINIC_TYPES, { error: "Please select a clinic type" }),
  adminName: z.string().trim().min(1, "Admin name is required").max(160, "Admin name is too long"),
});

export const clinicRegistrationSchema = clinicFieldsSchema.extend({
  adminEmail: z.string().trim().email("Please enter a valid work email address").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const signedInClinicRegistrationSchema = clinicFieldsSchema.extend({
  registrationId: z.string().uuid(),
});

export const newClinicRegistrationSchema = clinicRegistrationSchema.extend({
  registrationId: z.string().uuid(),
});

export const clinicProfileUpdateSchema = z.object({
  clinicId: z.string().uuid("Invalid clinic ID"),
  name: z.string().trim().min(1, "Clinic name is required").max(160, "Clinic name is too long"),
  country: z.string().trim().min(1, "Country is required").max(120, "Country is too long"),
  city: z.string().trim().min(1, "City is required").max(120, "City is too long"),
  clinicType: z.enum(CLINIC_TYPES, { error: "Please select a clinic type" }),
});

export const clinicInviteSchema = z.object({
  clinicId: z.string().uuid("Invalid clinic ID"),
  email: z.string().trim().email("Please enter a valid email address").max(255),
  role: z.enum(INVITABLE_ROLES, { error: "Please select a role" }),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(16, "Invalid invitation link").max(200),
  fullName: z.string().trim().min(1, "Full name is required").max(160),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  existingAccount: z.boolean().optional(),
});

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function shouldShowClinicSwitcher(clinicCount: number): boolean {
  return clinicCount > 1;
}

export function canEditClinicProfile(role: ClinicRole | null | undefined, status: ClinicStatus | null | undefined): boolean {
  return role === "admin" && status === "approved";
}

export function canInviteClinicStaff(role: ClinicRole | null | undefined, status: ClinicStatus | null | undefined): boolean {
  return role === "admin" && status === "approved";
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** Formats ISO date strings as "24 October 2026" per GlobeDoc British English standard. */
export function formatClinicDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getUTCDate();
  const month = MONTHS[date.getUTCMonth()] ?? "";
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
}
/** Clinic membership determines the entry view; rejected memberships keep their existing status view. */
export function getClinicEntryDestination(
  signedIn: boolean,
  clinics: readonly { status: ClinicStatus }[],
): "/clinic/signin" | "/clinic/register" | "/clinic/dashboard" {
  if (!signedIn) return "/clinic/signin";
  return clinics.length > 0 ? "/clinic/dashboard" : "/clinic/register";
}

export function canRegisterAnotherClinic(clinics: readonly { role: ClinicRole }[]): boolean {
  return clinics.some((clinic) => clinic.role === "admin");
}
