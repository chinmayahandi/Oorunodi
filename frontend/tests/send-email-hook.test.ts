import { describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";

import {
  handleSendEmailRequest,
  verifyStandardWebhookSignature,
} from "../../supabase/functions/send-email/hook";

function signWebhookPayload(
  rawBody: string,
  whsecSecret: string,
  webhookId = "msg_test_hook_1",
  timestampSec = Math.floor(Date.now() / 1000)
): Headers {
  const keyBase64 = whsecSecret.replace(/^v1,/, "").replace(/^whsec_/, "");
  const keyBytes = Buffer.from(keyBase64, "base64");
  const signedContent = `${webhookId}.${timestampSec}.${rawBody}`;
  const sig = crypto.createHmac("sha256", keyBytes).update(signedContent).digest("base64");
  return new Headers({
    "Content-Type": "application/json",
    "webhook-id": webhookId,
    "webhook-timestamp": String(timestampSec),
    "webhook-signature": `v1,${sig}`,
  });
}

function makeEnv(overrides: Record<string, string> = {}) {
  const rawKey = Buffer.from("0123456789abcdef0123456789abcdef", "utf-8").toString("base64");
  const envMap: Record<string, string> = {
    SEND_EMAIL_HOOK_SECRET: `v1,whsec_${rawKey}`,
    RESEND_API_KEY: "re_test_hook_key_123",
    RESEND_FROM_NAME: "OoruNodi",
    RESEND_SENDING_DOMAIN: "oorunodi.online",
    EMAIL_FROM_AUTH: "auth@oorunodi.online",
    EMAIL_FROM_SECURITY: "security@oorunodi.online",
    APP_PUBLIC_URL: "http://localhost:3000",
    SUPABASE_URL: "https://ntkcvmtmhilxyqytobkg.supabase.co",
    EMAIL_REPLY_TO: "OoruNodi@gmail.com",
    EMAIL_TIMEOUT_SECONDS: "10",
    ...overrides,
  };
  return (name: string) => envMap[name];
}

describe("Supabase Send Email Auth Hook Edge Function", () => {
  it("verifies Standard Webhooks signatures and rejects invalid or expired hooks with 401", async () => {
    const env = makeEnv();
    const secret = env("SEND_EMAIL_HOOK_SECRET")!;
    const body = JSON.stringify({
      user: { id: "user-1", email: "traveler@example.com", user_metadata: { full_name: "Asha Rao" } },
      email_data: {
        token: "123456",
        token_hash: "pkce_hash_abc123",
        redirect_to: "http://localhost:3000/auth/callback?next=/login",
        email_action_type: "signup",
        site_url: "http://localhost:3000",
      },
    });

    const validHeaders = signWebhookPayload(body, secret);
    expect(
      await verifyStandardWebhookSignature({
        rawBody: body,
        headers: validHeaders,
        hookSecret: secret,
      })
    ).toBe(true);

    // Invalid signature rejected 401
    const badReq = new Request("https://example.supabase.co/functions/v1/send-email", {
      method: "POST",
      headers: new Headers({
        "webhook-id": "msg_bad",
        "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
        "webhook-signature": "v1,invalidSignature==",
      }),
      body,
    });
    const fetchSpy = vi.fn();
    const badRes = await handleSendEmailRequest(badReq, env, fetchSpy);
    expect(badRes.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Expired timestamp rejected 401
    const oldTs = Math.floor(Date.now() / 1000) - 600;
    const oldHeaders = signWebhookPayload(body, secret, "msg_old", oldTs);
    const oldReq = new Request("https://example.supabase.co/functions/v1/send-email", {
      method: "POST",
      headers: oldHeaders,
      body,
    });
    const oldRes = await handleSendEmailRequest(oldReq, env, fetchSpy);
    expect(oldRes.status).toBe(401);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("dispatches branded OoruNodi signup & recovery emails through Resend API without Supabase branding", async () => {
    const env = makeEnv();
    const secret = env("SEND_EMAIL_HOOK_SECRET")!;
    const sentPayloads: Array<{ url: string; headers: HeadersInit | undefined; body: Record<string, unknown> }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      sentPayloads.push({
        url: String(input),
        headers: init?.headers,
        body: JSON.parse(String(init?.body || "{}")) as Record<string, unknown>,
      });
      return new Response(JSON.stringify({ id: "re_hook_msg_1" }), { status: 200 });
    });

    const signupBody = JSON.stringify({
      user: {
        id: "user-signup-1",
        email: "tourist@example.com",
        user_metadata: { full_name: '<script>alert("x")</script> Kavya' },
      },
      email_data: {
        token: "654321",
        token_hash: "pkce_signup_hash_999",
        redirect_to: "http://localhost:3000/auth/callback?next=/login",
        email_action_type: "signup",
        site_url: "http://localhost:3000",
      },
    });
    const signupRes = await handleSendEmailRequest(
      new Request("https://example.supabase.co/functions/v1/send-email", {
        method: "POST",
        headers: signWebhookPayload(signupBody, secret, "msg_signup_1"),
        body: signupBody,
      }),
      env,
      fetchMock
    );
    expect(signupRes.status).toBe(200);
    expect(await signupRes.json()).toEqual({});
    expect(sentPayloads).toHaveLength(1);

    const email1 = sentPayloads[0];
    if (!email1) throw new Error("Expected sentPayloads[0]");
    expect(email1.url).toBe("https://api.resend.com/emails");
    expect(email1.body.from).toBe("OoruNodi <auth@oorunodi.online>");
    expect(email1.body.subject).toBe("Verify your email address | OoruNodi");
    const html1 = String(email1.body.html);
    expect(html1).toContain("Your journey begins here.");
    expect(html1).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; Kavya");
    expect(html1).not.toContain("<script>");
    expect(html1).toContain(
      "https://ntkcvmtmhilxyqytobkg.supabase.co/auth/v1/verify?token=pkce_signup_hash_999&amp;type=signup&amp;redirect_to=http%3A%2F%2Flocalhost%3A3000%2Fauth%2Fcallback%3Fnext%3D%2Flogin"
    );
    expect(html1).not.toContain("Supabase");
  });

  it("maps double_confirm_changes email_change tokens correctly and handles security notifications", async () => {
    const env = makeEnv();
    const secret = env("SEND_EMAIL_HOOK_SECRET")!;
    const calls: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body || "{}")) as Record<string, unknown>);
      return new Response(JSON.stringify({ id: "re_hook_msg_change" }), { status: 200 });
    });

    const changeBody = JSON.stringify({
      user: {
        id: "user-2",
        email: "old@example.com",
        new_email: "new@example.com",
        user_metadata: { full_name: "Arjun" },
      },
      email_data: {
        token: "111111",
        token_hash: "hash_for_new_email",
        token_new: "222222",
        token_hash_new: "hash_for_old_email",
        redirect_to: "http://localhost:3000/auth/callback",
        email_action_type: "email_change",
        site_url: "http://localhost:3000",
      },
    });
    const res = await handleSendEmailRequest(
      new Request("https://example.supabase.co/functions/v1/send-email", {
        method: "POST",
        headers: signWebhookPayload(changeBody, secret, "msg_change_1"),
        body: changeBody,
      }),
      env,
      fetchMock
    );
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(2);
    const firstCall = calls[0];
    const secondCall = calls[1];
    if (!firstCall || !secondCall) throw new Error("Expected 2 email_change calls");
    expect(firstCall.to).toEqual(["old@example.com"]);
    expect(String(firstCall.html)).toContain("token=hash_for_old_email");
    expect(secondCall.to).toEqual(["new@example.com"]);
    expect(String(secondCall.html)).toContain("token=hash_for_new_email");

    // Password changed notification from Supabase Auth sends via security identity
    const secBody = JSON.stringify({
      user: { id: "user-2", email: "arjun@example.com", user_metadata: { full_name: "Arjun" } },
      email_data: {
        token: "",
        token_hash: "",
        redirect_to: "",
        email_action_type: "password_changed_notification",
        site_url: "http://localhost:3000",
      },
    });
    const secRes = await handleSendEmailRequest(
      new Request("https://example.supabase.co/functions/v1/send-email", {
        method: "POST",
        headers: signWebhookPayload(secBody, secret, "msg_sec_1"),
        body: secBody,
      }),
      env,
      fetchMock
    );
    expect(secRes.status).toBe(200);
    const secCall = calls[2];
    if (!secCall) throw new Error("Expected security notification call");
    expect(secCall.from).toBe("OoruNodi <security@oorunodi.online>");
    expect(secCall.subject).toBe("Your OoruNodi password has been updated");
  });

  it("retries once on Resend 5xx and fails closed (500) instead of falling back", async () => {
    const env = makeEnv();
    const secret = env("SEND_EMAIL_HOOK_SECRET")!;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ message: "Upstream error" }), { status: 502 }));

    const body = JSON.stringify({
      user: { id: "user-3", email: "fail@example.com" },
      email_data: {
        token: "999999",
        token_hash: "pkce_hash_fail",
        redirect_to: "http://localhost:3000/auth/callback?next=/reset-password",
        email_action_type: "recovery",
        site_url: "http://localhost:3000",
      },
    });
    const res = await handleSendEmailRequest(
      new Request("https://example.supabase.co/functions/v1/send-email", {
        method: "POST",
        headers: signWebhookPayload(body, secret, "msg_fail_1"),
        body,
      }),
      env,
      fetchMock
    );
    expect(res.status).toBe(500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
