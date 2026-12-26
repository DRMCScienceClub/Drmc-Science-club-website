export type RegistrationEmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type ResendFailureCategory =
  | "invalid_configuration"
  | "provider_rejected"
  | "invalid_provider_response"
  | "network_error";

export class ResendRegistrationEmailError extends Error {
  constructor(readonly category: ResendFailureCategory) {
    super("Registration email provider request failed.");
    this.name = "ResendRegistrationEmailError";
  }
}

type ResendFetch = typeof fetch;

function validSender(sender: string) {
  return !/[\r\n]/.test(sender) && /^(?:[^<>]*\s)?<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>$/.test(sender);
}

export async function sendWithResend(options: {
  apiKey: string;
  from: string;
  message: RegistrationEmailMessage;
  fetcher?: ResendFetch;
}) {
  if (!options.apiKey.trim() || !validSender(options.from)) {
    throw new ResendRegistrationEmailError("invalid_configuration");
  }

  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: options.from,
        to: [options.message.to],
        subject: options.message.subject,
        text: options.message.text,
        html: options.message.html,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ResendRegistrationEmailError("network_error");
  }

  if (!response.ok) throw new ResendRegistrationEmailError("provider_rejected");

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ResendRegistrationEmailError("invalid_provider_response");
  }
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string" || !body.id) {
    throw new ResendRegistrationEmailError("invalid_provider_response");
  }
  return body.id;
}

export type RecordedEmailResult =
  | { state: "accepted"; category: null }
  | { state: "failed"; category: "provider_send_failed" }
  | { state: "uncertain"; category: "delivery_record_failed" };

/** A send is successful to the caller only after its existing DB delivery marker succeeds. */
export async function sendAndRecordRegistrationEmail(
  send: () => Promise<void>,
  record: (accepted: boolean) => Promise<boolean>,
): Promise<RecordedEmailResult> {
  try {
    await send();
  } catch {
    try {
      await record(false);
    } catch {
      // Keep the provider failure result; callers log only the safe category.
    }
    return { state: "failed", category: "provider_send_failed" };
  }

  try {
    if (await record(true)) return { state: "accepted", category: null };
  } catch {
    // Provider acceptance without the existing DB record is not success.
  }
  return { state: "uncertain", category: "delivery_record_failed" };
}
