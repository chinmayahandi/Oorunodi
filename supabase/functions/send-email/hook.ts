import {
  type BrandEmailConfig,
  renderAuthHookEmails,
  type RenderedAuthEmail,
  sanitizeHeaderText,
  type SupabaseAuthUser,
  type SupabaseEmailData,
} from "./templates.ts";

export interface SendEmailHookPayload {
  user: SupabaseAuthUser;
  email_data: SupabaseEmailData;
}

export type EnvGetter = (name: string) => string | undefined;
export type FetchFn = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

const MAX_TIMESTAMP_DRIFT_SECONDS = 300;
const RESEND_API_URL = "https://api.resend.com/emails";

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(bin);
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verify Standard Webhooks signature used by Supabase Send Email Auth Hooks.
 * Accepts Supabase secret format `v1,whsec_<base64>` or `whsec_<base64>`.
 */
export async function verifyStandardWebhookSignature(params: {
  rawBody: string;
  headers: Headers;
  hookSecret: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const webhookId = params.headers.get("webhook-id") ?? params.headers.get("svix-id");
  const webhookTs = params.headers.get("webhook-timestamp") ?? params.headers.get("svix-timestamp");
  const webhookSig = params.headers.get("webhook-signature") ?? params.headers.get("svix-signature");

  if (!webhookId || !webhookTs || !webhookSig || !params.hookSecret) {
    return false;
  }

  const tsNum = Number.parseInt(webhookTs, 10);
  if (!Number.isFinite(tsNum)) {
    return false;
  }

  const now = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - tsNum) > MAX_TIMESTAMP_DRIFT_SECONDS) {
    return false;
  }

  let secretPart = params.hookSecret.trim();
  if (secretPart.startsWith("v1,")) {
    secretPart = secretPart.slice(3);
  }
  if (secretPart.startsWith("whsec_")) {
    secretPart = secretPart.slice(6);
  }

  let keyBytes: Uint8Array;
  try {
    keyBytes = decodeBase64(secretPart);
  } catch {
    return false;
  }

  const signedContent = `${webhookId}.${webhookTs}.${params.rawBody}`;
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedContent));
  const expectedBase64 = encodeBase64(new Uint8Array(sigBuffer));

  for (const part of webhookSig.split(/\s+/)) {
    const [version, signature] = part.trim().split(",", 2);
    if (version === "v1" && signature && timingSafeEqualString(signature, expectedBase64)) {
      return true;
    }
  }
  return false;
}

function buildConfig(env: EnvGetter, siteUrlFromPayload: string): BrandEmailConfig {
  const domain = (env("RESEND_SENDING_DOMAIN") || "oorunodi.online").trim().toLowerCase();
  const authEmail = (env("EMAIL_FROM_AUTH") || `auth@${domain}`).trim().toLowerCase();
  const securityEmail = (env("EMAIL_FROM_SECURITY") || `security@${domain}`).trim().toLowerCase();
  if (!authEmail.endsWith(`@${domain}`) || !securityEmail.endsWith(`@${domain}`)) {
    throw new Error(`Sender addresses must belong to verified domain ${domain}`);
  }

  const supabasePublicUrl = (
    env("SUPABASE_URL") ||
    env("PUBLIC_SUPABASE_URL") ||
    siteUrlFromPayload
  ).trim();

  return {
    fromName: sanitizeHeaderText(env("RESEND_FROM_NAME") || "OoruNodi"),
    sendingDomain: domain,
    authFromEmail: authEmail,
    securityFromEmail: securityEmail,
    logoUrl: env("EMAIL_BRAND_LOGO_URL")?.trim() || undefined,
    appPublicUrl: (env("APP_PUBLIC_URL") || siteUrlFromPayload || "http://localhost:3000").trim(),
    supabasePublicUrl,
  };
}

async function sendViaResendApi(params: {
  email: RenderedAuthEmail;
  resendApiKey: string;
  replyTo?: string;
  idempotencyKey: string;
  timeoutMs: number;
  fetchImpl: FetchFn;
}): Promise<{ ok: boolean; id?: string; status: number; errorMessage?: string }> {
  const body: Record<string, unknown> = {
    from: params.email.from,
    to: [params.email.to],
    subject: sanitizeHeaderText(params.email.subject),
    html: params.email.html,
    text: params.email.text,
  };
  if (params.replyTo && !/[\r\n]/.test(params.replyTo)) {
    body.reply_to = params.replyTo.trim();
  }

  const maxAttempts = 2;
  let lastStatus = 502;
  let lastError = "Resend email delivery failed.";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const resp = await params.fetchImpl(RESEND_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.resendApiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": params.idempotencyKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(params.timeoutMs),
      });

      if (resp.ok) {
        const parsed = (await resp.json().catch(() => ({}))) as { id?: string };
        return { ok: true, id: parsed.id, status: resp.status };
      }

      lastStatus = resp.status;
      const errData = (await resp.json().catch(() => ({}))) as { message?: string; name?: string };
      lastError = errData.message || `Resend returned HTTP ${resp.status}`;

      // Do not retry non-transient 4xx errors except 429 rate-limit
      if (resp.status >= 400 && resp.status < 500 && resp.status !== 429) {
        return { ok: false, status: resp.status, errorMessage: lastError };
      }
    } catch (err) {
      lastStatus = 504;
      lastError = err instanceof Error ? err.message : "Network timeout calling Resend API";
    }
  }

  return { ok: false, status: lastStatus, errorMessage: lastError };
}

export async function handleSendEmailRequest(
  req: Request,
  env: EnvGetter,
  fetchImpl: FetchFn = fetch,
): Promise<Response> {
  if (req.method !== "POST") {
    return Response.json({ error: { message: "Method not allowed" } }, { status: 405 });
  }

  const hookSecret = env("SEND_EMAIL_HOOK_SECRET")?.trim();
  const resendApiKey = env("RESEND_API_KEY")?.trim();
  if (!hookSecret || !resendApiKey) {
    console.error("Send Email Auth Hook misconfigured: required server secret missing.");
    return Response.json(
      { error: { message: "Email hook secrets are not configured." } },
      { status: 500 },
    );
  }

  const rawBody = await req.text();
  const isValidSignature = await verifyStandardWebhookSignature({
    rawBody,
    headers: req.headers,
    hookSecret,
  });

  if (!isValidSignature) {
    return Response.json(
      { error: { http_code: 401, message: "Invalid Send Email Auth Hook signature." } },
      { status: 401 },
    );
  }

  let payload: SendEmailHookPayload;
  try {
    payload = JSON.parse(rawBody) as SendEmailHookPayload;
    if (!payload?.user?.email || !payload?.email_data?.email_action_type) {
      throw new Error("Missing required user.email or email_data.email_action_type");
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid Auth Hook JSON payload";
    return Response.json({ error: { http_code: 400, message: msg } }, { status: 400 });
  }

  let config: BrandEmailConfig;
  try {
    config = buildConfig(env, payload.email_data.site_url || "");
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid sender domain configuration";
    return Response.json({ error: { http_code: 500, message: msg } }, { status: 500 });
  }

  const emails = renderAuthHookEmails({
    user: payload.user,
    emailData: payload.email_data,
    config,
  });

  const webhookId = (req.headers.get("webhook-id") || req.headers.get("svix-id") || "").trim();
  const replyTo = env("EMAIL_REPLY_TO")?.trim() || undefined;
  const parsedTimeout = Number.parseFloat(env("EMAIL_TIMEOUT_SECONDS") || "10");
  const timeoutMs = Number.isFinite(parsedTimeout) ? Math.max(1000, Math.min(60000, parsedTimeout * 1000)) : 10000;

  for (const email of emails) {
    const idempotencyKey = webhookId
      ? `authhook:${webhookId}:${email.idempotencySuffix}`
      : `authhook:${payload.user.id}:${email.idempotencySuffix}:${payload.email_data.token_hash.slice(0, 16)}`;

    const result = await sendViaResendApi({
      email,
      resendApiKey,
      replyTo,
      idempotencyKey: idempotencyKey.slice(0, 255),
      timeoutMs,
      fetchImpl,
    });

    if (!result.ok) {
      console.error("Resend Send Email Hook dispatch failed:", {
        action: payload.email_data.email_action_type,
        status: result.status,
        reason: result.errorMessage,
      });
      return Response.json(
        {
          error: {
            http_code: result.status,
            message: result.errorMessage || "Failed to send authentication email via Resend.",
          },
        },
        { status: 500 },
      );
    }

    console.info("Resend Send Email Hook accepted:", {
      action: payload.email_data.email_action_type,
      resendMessageId: result.id ?? null,
    });
  }

  return new Response(JSON.stringify({}), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
