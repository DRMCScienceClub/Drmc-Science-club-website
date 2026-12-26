import assert from "node:assert/strict";
import test from "node:test";
import {
  ResendRegistrationEmailError,
  sendAndRecordRegistrationEmail,
  sendWithResend,
} from "../src/lib/resend-registration-email-core";

const message = {
  to: "participant@example.test",
  subject: "Confirm your registration",
  text: "Synthetic test email",
  html: "<p>Synthetic test email</p>",
};

test("Resend accepts an initial or resend request only with a provider email ID", async () => {
  let requestBody: Record<string, unknown> | undefined;
  const id = await sendWithResend({
    apiKey: "test-api-key",
    from: "DRMC Science Club <contact@drmcsc.org>",
    message,
    fetcher: async (_input, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ id: "email_test_123" }, { status: 200 });
    },
  });
  assert.equal(id, "email_test_123");
  assert.deepEqual(requestBody?.to, [message.to]);
  assert.equal(requestBody?.from, "DRMC Science Club <contact@drmcsc.org>");
});

test("Resend rejection and network failures expose only safe categories", async () => {
  await assert.rejects(
    sendWithResend({
      apiKey: "test-api-key",
      from: "DRMC Science Club <contact@drmcsc.org>",
      message,
      fetcher: async () => new Response("synthetic provider detail", { status: 422 }),
    }),
    (error: unknown) => error instanceof ResendRegistrationEmailError && error.category === "provider_rejected",
  );
  await assert.rejects(
    sendWithResend({
      apiKey: "test-api-key",
      from: "DRMC Science Club <contact@drmcsc.org>",
      message,
      fetcher: async () => { throw new Error("synthetic network detail"); },
    }),
    (error: unknown) => error instanceof ResendRegistrationEmailError && error.category === "network_error",
  );
});

for (const flow of ["initial send", "resend"] as const) {
  test(`${flow} reports success only after Resend accepts and delivery recording succeeds`, async () => {
    let sent = false;
    const success = await sendAndRecordRegistrationEmail(
      async () => { sent = true; },
      async accepted => accepted && sent,
    );
    assert.equal(success.state, "accepted");

    const recordFailed = await sendAndRecordRegistrationEmail(
      async () => {},
      async () => false,
    );
    assert.equal(recordFailed.state, "uncertain");
    assert.equal(recordFailed.category, "delivery_record_failed");

    const providerFailed = await sendAndRecordRegistrationEmail(
      async () => { throw new Error("synthetic failure"); },
      async accepted => !accepted,
    );
    assert.equal(providerFailed.state, "failed");
    assert.equal(providerFailed.category, "provider_send_failed");
  });
}
