import { describe, it, expect } from "bun:test";
import {
  SUPER_ADMIN_EMAIL,
  getClinicEntryDestination,
  canRegisterAnotherClinic,
  clinicRegistrationSchema,
  clinicInviteSchema,
  isSuperAdminEmail,
  shouldShowClinicSwitcher,
  canEditClinicProfile,
  canInviteClinicStaff,
  formatClinicDate,
} from "./clinic.ts";

describe("clinic rules", () => {
  it("restricts super-admin exclusively to niklas@globedoc.com", () => {
    expect(SUPER_ADMIN_EMAIL).toBe("niklas@globedoc.com");
    expect(isSuperAdminEmail("niklas@globedoc.com")).toBe(true);
    expect(isSuperAdminEmail("Niklas@GlobeDoc.com")).toBe(true);
    expect(isSuperAdminEmail("other@globedoc.com")).toBe(false);
    expect(isSuperAdminEmail(null)).toBe(false);
  });

  it("shows the clinic switcher only when a user belongs to several clinics", () => {
    expect(shouldShowClinicSwitcher(0)).toBe(false);
    expect(shouldShowClinicSwitcher(1)).toBe(false);
    expect(shouldShowClinicSwitcher(2)).toBe(true);
    expect(shouldShowClinicSwitcher(4)).toBe(true);
  });

  it("allows editing profile and inviting staff only for clinic admins of approved clinics", () => {
    expect(canEditClinicProfile("admin", "approved")).toBe(true);
    expect(canInviteClinicStaff("admin", "approved")).toBe(true);
    expect(canEditClinicProfile("admin", "pending")).toBe(false);
    expect(canInviteClinicStaff("admin", "pending")).toBe(false);
    expect(canEditClinicProfile("admin", "rejected")).toBe(false);
    expect(canEditClinicProfile("clinician", "approved")).toBe(false);
    expect(canInviteClinicStaff("staff", "approved")).toBe(false);
  });

  it("validates clinic registration fields and supported clinic types", () => {
    const valid = clinicRegistrationSchema.safeParse({
      clinicName: "Nordic Care Clinic",
      country: "Sweden",
      city: "Stockholm",
      clinicType: "clinic",
      adminName: "Dr Anna Lindqvist",
      adminEmail: "anna@nordiccare.se",
      password: "Password123!",
    });
    expect(valid.success).toBe(true);

    const badType = clinicRegistrationSchema.safeParse({
      clinicName: "Nordic Care Clinic",
      country: "Sweden",
      city: "Stockholm",
      clinicType: "pharmacy",
      adminName: "Dr Anna Lindqvist",
      adminEmail: "anna@nordiccare.se",
      password: "Password123!",
    });
    expect(badType.success).toBe(false);
  });

  it("allows inviting only Clinician or Staff roles", () => {
    const valid = clinicInviteSchema.safeParse({
      clinicId: "550e8400-e29b-41d4-a716-446655440000",
      email: "clinician@nordiccare.se",
      role: "clinician",
    });
    expect(valid.success).toBe(true);

    const adminInvite = clinicInviteSchema.safeParse({
      clinicId: "550e8400-e29b-41d4-a716-446655440000",
      email: "boss@nordiccare.se",
      role: "admin",
    });
    expect(adminInvite.success).toBe(false);
  });

  it("formats dates in British English style", () => {
    expect(formatClinicDate("2026-10-24T12:00:00Z")).toBe("24 October 2026");
  });
});
describe("clinic login routing", () => {
  it("sends signed-out visitors to clinic sign-in", () => {
    expect(getClinicEntryDestination(false, [])).toBe("/clinic/signin");
  });
  it("sends an approved clinic member straight to the dashboard", () => {
    expect(getClinicEntryDestination(true, [{ status: "approved" }])).toBe("/clinic/dashboard");
  });
  it("sends pending clinic members to their approval status rather than registration", () => {
    expect(getClinicEntryDestination(true, [{ status: "pending" }])).toBe("/clinic/dashboard");
  });
  it("shows registration only to signed-in users without a clinic", () => {
    expect(getClinicEntryDestination(true, [])).toBe("/clinic/register");
    expect(getClinicEntryDestination(true, [{ status: "rejected" }])).toBe("/clinic/dashboard");
  });
  it("offers another registration to admins regardless of clinic approval status or active membership", () => {
    expect(canRegisterAnotherClinic([{ role: "admin", status: "pending" }])).toBe(true);
    expect(canRegisterAnotherClinic([{ role: "admin", status: "approved" }])).toBe(true);
    expect(canRegisterAnotherClinic([{ role: "staff" }, { role: "admin" }])).toBe(true);
  });
  it("does not offer the admin registration link to clinicians or staff", () => {
    expect(canRegisterAnotherClinic([{ role: "clinician" }, { role: "staff" }])).toBe(false);
    expect(canRegisterAnotherClinic([])).toBe(false);
  });
});
