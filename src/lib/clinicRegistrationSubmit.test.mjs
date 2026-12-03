import { describe, it, expect } from "bun:test";
import { createClinicRegistrationSubmitter } from "./clinicRegistrationSubmit.ts";

const fields = {
  registrationId: "550e8400-e29b-41d4-a716-446655440000",
  clinicName: "GlobeDoc Demo Clinic",
  country: "Sweden",
  city: "Stockholm",
  clinicType: "clinic",
  adminName: "Clinic admin",
};

describe("clinic registration submission", () => {
  it("makes only one signup request for simultaneous submissions", async () => {
    const submit = createClinicRegistrationSubmitter();
    let signupCalls = 0;
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    const states = [];
    const actions = {
      registerNew: async () => { signupCalls++; await pending; return { needsEmailConfirmation: true }; },
      registerSignedIn: async () => { throw new Error("Unexpected signed-in registration"); },
      setSubmitting: (busy) => states.push(busy),
    };
    const input = { ...fields, adminEmail: "registration@example.org", password: "Test-password-123" };
    const first = submit(input, false, actions);
    expect(await submit(input, false, actions)).toBeNull();
    expect(signupCalls).toBe(1);
    expect(states).toEqual([true]);
    release();
    expect(await first).toEqual({ needsEmailConfirmation: true });
    expect(states).toEqual([true, false]);
  });

  it("registers a signed-in clinic without email, password, or a signup request", async () => {
    let signupCalls = 0;
    let submitted;
    const result = await createClinicRegistrationSubmitter()(fields, true, {
      registerNew: async () => { signupCalls++; throw new Error("Unexpected signup"); },
      registerSignedIn: async (data) => { submitted = data; return { needsEmailConfirmation: false }; },
      setSubmitting: () => {},
    });
    expect(signupCalls).toBe(0);
    expect(submitted).toEqual(fields);
    expect(result.needsEmailConfirmation).toBe(false);
  });

  it("unlocks after a failure and retains the registration ID when retried", async () => {
    const submit = createClinicRegistrationSubmitter();
    const ids = [];
    const actions = {
      registerNew: async () => { throw new Error("Unexpected signup"); },
      registerSignedIn: async (data) => {
        ids.push(data.registrationId);
        if (ids.length === 1) throw new Error("Temporary failure");
        return { needsEmailConfirmation: false };
      },
      setSubmitting: () => {},
    };
    await expect(submit(fields, true, actions)).rejects.toThrow("Temporary failure");
    expect(await submit(fields, true, actions)).toEqual({ needsEmailConfirmation: false });
    expect(ids).toEqual([fields.registrationId, fields.registrationId]);
  });
});