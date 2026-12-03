import { supabase } from "@/integrations/supabase/client";

export interface SendTransactionalEmailResult {
  success: boolean;
  queued?: boolean;
  reason?: string;
  error?: string;
}

export async function sendTransactionalEmail(params: {
  templateName: string;
  recipientEmail: string;
  idempotencyKey?: string;
  templateData?: Record<string, unknown>;
}): Promise<SendTransactionalEmailResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    return { success: false, error: "Not signed in" };
  }
  const res = await fetch("/lovable/email/transactional/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(params),
  });
  const body = (await res.json().catch(() => ({}))) as SendTransactionalEmailResult;
  if (!res.ok) {
    return { success: false, error: body.error ?? "Failed to send email" };
  }
  return body;
}