import { newClinicRegistrationSchema, signedInClinicRegistrationSchema } from "./clinic";
import type { z } from "zod";

type RegistrationResult = { needsEmailConfirmation: boolean };
type Actions = {
  registerNew: (data: z.infer<typeof newClinicRegistrationSchema>) => Promise<RegistrationResult>;
  registerSignedIn: (data: z.infer<typeof signedInClinicRegistrationSchema>) => Promise<RegistrationResult>;
  setSubmitting: (busy: boolean) => void;
};

/** Synchronous latch prevents a second submit before React updates the button. */
export function createClinicRegistrationSubmitter() {
  let busy = false;
  return async (input: unknown, signedIn: boolean, actions: Actions) => {
    if (busy) return null;
    busy = true;
    actions.setSubmitting(true);
    try {
      return signedIn
        ? await actions.registerSignedIn(signedInClinicRegistrationSchema.parse(input))
        : await actions.registerNew(newClinicRegistrationSchema.parse(input));
    } finally {
      busy = false;
      actions.setSubmitting(false);
    }
  };
}