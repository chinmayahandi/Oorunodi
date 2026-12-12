export type AuthEmailActionType =
  | "signup"
  | "recovery"
  | "email_change"
  | "invite"
  | "magiclink"
  | "reauthentication"
  | "password_changed_notification"
  | "email_changed_notification_old"
  | "email_changed_notification_new"
  | "phone_changed_notification"
  | "mfa_factor_enrolled_notification"
  | "mfa_factor_unenrolled_notification"
  | string;

export interface SupabaseAuthUser {
  id: string;
  email: string;
  new_email?: string;
  user_metadata?: {
    full_name?: string;
    requested_role?: string;
    [key: string]: unknown;
  };
}

export interface SupabaseEmailData {
  token: string;
  token_hash: string;
  redirect_to: string;
  email_action_type: AuthEmailActionType;
  site_url: string;
  token_new?: string;
  token_hash_new?: string;
}

export interface RenderedAuthEmail {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  idempotencySuffix: string;
}

export interface BrandEmailConfig {
  fromName: string;
  sendingDomain: string;
  authFromEmail: string;
  securityFromEmail: string;
  logoUrl?: string;
  appPublicUrl: string;
  supabasePublicUrl: string;
}

const DEFAULT_LOGO_URL =
  "https://res.cloudinary.com/dbq1w6izr/image/upload/w_120,c_limit,q_auto/v1797008156/oorunodi/system/branding/oorunodi-karnataka-map.png";

export function escapeHtml(input: string): string {
  return String(input)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function sanitizeHeaderText(value: string): string {
  return String(value).replace(/[\r\n]+/g, " ").trim();
}

function safeHref(url: string, fallback: string): string {
  const trimmed = (url || "").trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return escapeHtml(trimmed);
  }
  return escapeHtml(fallback);
}

export function buildSupabaseVerifyUrl(params: {
  supabasePublicUrl: string;
  tokenHash: string;
  actionType: string;
  redirectTo: string;
}): string {
  const base = params.supabasePublicUrl.replace(/\/+$/, "");
  const query = new URLSearchParams({
    token: params.tokenHash,
    type: params.actionType,
  });
  if (params.redirectTo) {
    query.set("redirect_to", params.redirectTo);
  }
  return `${base}/auth/v1/verify?${query.toString()}`;
}

function wrapOoruNodiLayout(options: {
  subject: string;
  preheader: string;
  categoryBadge: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
  config: BrandEmailConfig;
}): string {
  const rawLogo = (options.config.logoUrl || DEFAULT_LOGO_URL).trim();
  const safeLogoUrl =
    rawLogo.startsWith("https://") && !rawLogo.toLowerCase().includes("localhost")
      ? escapeHtml(rawLogo)
      : "";

  const logoBlock = safeLogoUrl
    ? `<td style="padding-right:12px; vertical-align:middle;">
         <div style="background-color:#FFF9EF; border:1px solid rgba(245,183,0,0.7); border-radius:10px; padding:4px; display:inline-block;">
           <img src="${safeLogoUrl}" alt="OoruNodi — Karnataka Local Tourism" width="40" height="47" style="display:block; border:0; max-width:40px; height:auto; color:#064E3B; font-size:12px; font-weight:700;" />
         </div>
       </td>`
    : "";

  const safeAppUrl = safeHref(options.config.appPublicUrl, "https://oorunodi.online");
  const year = new Date().getUTCFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(options.subject)}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .email-container { width: 100% !important; }
      .email-padding { padding: 26px 20px !important; }
      .email-header-padding { padding: 22px 20px !important; }
      .cta-button { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
      .header-badge { display: none !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; background-color:#FFF9EF; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#172B24; -webkit-font-smoothing:antialiased;">
  <div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:#FFF9EF;">${escapeHtml(options.preheader)}</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#FFF9EF; width:100%;">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="email-container" style="max-width:600px; width:100%; background-color:#FFFFFF; border:1px solid #E5DFD2; border-radius:16px; overflow:hidden; box-shadow:0 6px 22px rgba(6,78,59,0.08);">
          <tr>
            <td style="background-color:#F5B700; height:4px; line-height:4px; font-size:1px;">&nbsp;</td>
          </tr>
          <tr>
            <td class="email-header-padding" style="background-color:#064E3B; padding:24px 32px; border-bottom:3px solid #F5B700;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td align="left" style="vertical-align:middle;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        ${logoBlock}
                        <td style="vertical-align:middle;">
                          <div style="font-size:21px; font-weight:800; color:#FFFFFF; line-height:1.15;">OoruNodi</div>
                          <div style="font-size:11px; color:#F5B700; font-weight:600; letter-spacing:0.04em; margin-top:2px;">Explore Local. Discover More.</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" class="header-badge" style="vertical-align:middle;">
                    <span style="display:inline-block; background-color:#126B45; color:#F5B700; font-size:11px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; padding:6px 12px; border-radius:999px; border:1px solid rgba(245,183,0,0.45);">${escapeHtml(options.categoryBadge)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="email-padding" style="padding:34px 32px 28px 32px;">
              <p style="margin:0 0 8px 0; font-size:12px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#126B45;">${escapeHtml(options.eyebrow)}</p>
              <h1 style="margin:0 0 14px 0; font-size:25px; line-height:1.25; font-weight:800; color:#064E3B;">${escapeHtml(options.heading)}</h1>
              ${options.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAF6EC; padding:22px 32px; border-top:1px solid #EAE2CF;">
              <p style="margin:0 0 4px 0; font-size:14px; font-weight:800; color:#064E3B;">OoruNodi</p>
              <p style="margin:0 0 8px 0; font-size:12px; line-height:1.55; color:#475569;">
                Explore Local. Discover More. &bull; Smart Local Tourism Portal for Karnataka, India.
              </p>
              <p style="margin:0; font-size:11px; line-height:1.55; color:#64748B;">
                &copy; ${year} OoruNodi (<a href="${safeAppUrl}" style="color:#126B45; font-weight:600; text-decoration:underline;">oorunodi.online</a>). Never share verification or password reset links with anyone.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildSecurityBox(title: string, items: string[]): string {
  const bullets = items.map((line) => `&bull; ${escapeHtml(line)}`).join("<br />");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#FFF9EF; border:1px solid #EAE2CF; border-left:4px solid #F5B700; border-radius:10px; margin:0 0 18px 0;">
    <tr>
      <td style="padding:16px 18px; font-size:13px; line-height:1.62; color:#172B24;">
        <strong>${escapeHtml(title)}</strong><br />${bullets}
      </td>
    </tr>
  </table>`;
}

function buildCtaButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px 0;">
    <tr>
      <td>
        <a href="${safeHref(url, "https://oorunodi.online")}" class="cta-button" style="display:inline-block; background-color:#126B45; color:#FFFFFF; font-size:15px; font-weight:700; text-decoration:none; padding:14px 28px; border-radius:10px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;
}

function buildOtpBlock(token: string): string {
  if (!token) return "";
  return `<div style="background-color:#FFF9EF; border:1px solid #EAE2CF; border-radius:10px; padding:16px 20px; margin:0 0 22px 0; text-align:center;">
    <div style="font-size:11px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#64748B; margin-bottom:6px;">One-Time Verification Code</div>
    <div style="font-size:28px; font-weight:800; letter-spacing:0.2em; color:#064E3B; font-family:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">${escapeHtml(token)}</div>
  </div>`;
}

export function renderAuthHookEmails(params: {
  user: SupabaseAuthUser;
  emailData: SupabaseEmailData;
  config: BrandEmailConfig;
}): RenderedAuthEmail[] {
  const { user, emailData, config } = params;
  const fullName = sanitizeHeaderText(String(user.user_metadata?.full_name || "")).trim();
  const greeting = fullName ? `Hello ${escapeHtml(fullName)},` : "Hello,";
  const plainGreeting = fullName ? `Hello ${fullName},` : "Hello,";
  const appBase = config.appPublicUrl.replace(/\/+$/, "");
  const authSender = `${sanitizeHeaderText(config.fromName)} <${sanitizeHeaderText(config.authFromEmail)}>`;
  const securitySender = `${sanitizeHeaderText(config.fromName)} <${sanitizeHeaderText(config.securityFromEmail)}>`;
  const redirectTarget = (emailData.redirect_to || `${appBase}/auth/callback`).trim();
  const action = emailData.email_action_type;

  if (action === "signup") {
    const verifyUrl = buildSupabaseVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash: emailData.token_hash,
      actionType: "signup",
      redirectTo: redirectTarget || `${appBase}/auth/callback?next=/login`,
    });
    const subject = "Verify your email address | OoruNodi";
    const bodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        Thank you for creating an account with <strong>OoruNodi</strong>, Karnataka's local tourism discovery platform. Please verify that <strong>${escapeHtml(user.email)}</strong> belongs to you to activate your account and sign in safely.
      </p>
      ${buildCtaButton("Verify Email Address", verifyUrl)}
      ${buildSecurityBox("Verification & Security Notice:", [
        "This verification link expires automatically (up to 24 hours) and works once.",
        "Never forward or share this link with anyone.",
        "If you did not create an OoruNodi account, you can safely ignore this email.",
      ])}
      <p style="margin:0; font-size:12px; line-height:1.6; color:#64748B;">
        Expired link? Request a new confirmation email at <a href="${safeHref(`${appBase}/verify-email`, appBase)}" style="color:#126B45; font-weight:600; text-decoration:underline;">${escapeHtml(`${appBase}/verify-email`)}</a>.
      </p>`;
    return [
      {
        to: user.email,
        from: authSender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Confirm your email address to activate your OoruNodi account.",
          categoryBadge: "Email Verification",
          eyebrow: "Welcome to OoruNodi",
          heading: "Your journey begins here.",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nThank you for creating an account with OoruNodi.\n\nVerify your email address using this secure link (valid once):\n${verifyUrl}\n\nIf you did not register for OoruNodi, you can safely ignore this email.\n— OoruNodi`,
        idempotencySuffix: "signup",
      },
    ];
  }

  if (action === "recovery") {
    const recoveryUrl = buildSupabaseVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash: emailData.token_hash,
      actionType: "recovery",
      redirectTo: redirectTarget || `${appBase}/auth/callback?next=/reset-password`,
    });
    const subject = "Reset your OoruNodi password";
    const bodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        We received a password recovery request for the OoruNodi account associated with <strong>${escapeHtml(user.email)}</strong>. Use the secure button below to set a new password.
      </p>
      ${buildCtaButton("Reset Password", recoveryUrl)}
      ${buildSecurityBox("Security & Link Expiry:", [
        "This recovery link expires automatically (up to 1 hour) and is valid for single use.",
        "If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.",
        "Never share password reset links with anyone.",
      ])}
      <p style="margin:0; font-size:12px; line-height:1.6; color:#64748B;">
        Need another link? Visit <a href="${safeHref(`${appBase}/forgot-password`, appBase)}" style="color:#126B45; font-weight:600; text-decoration:underline;">${escapeHtml(`${appBase}/forgot-password`)}</a>.
      </p>`;
    return [
      {
        to: user.email,
        from: authSender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Use this one-time secure link to reset your OoruNodi password.",
          categoryBadge: "Password Recovery",
          eyebrow: "Account Security",
          heading: "Reset your OoruNodi password",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nWe received a request to reset the password for ${user.email}.\n\nReset your password here:\n${recoveryUrl}\n\nIf you did not request a password reset, you can safely ignore this email.\n— OoruNodi`,
        idempotencySuffix: "recovery",
      },
    ];
  }

  if (action === "email_change") {
    const messages: RenderedAuthEmail[] = [];
    const newEmail = (user.new_email || "").trim();
    const subject = "Confirm your new OoruNodi email address";

    // Supabase Send Email Hook swaps token_hash_new -> current email, token_hash -> new email when double_confirm_changes=true
    if (emailData.token_hash_new && user.email) {
      const confirmCurrentUrl = buildSupabaseVerifyUrl({
        supabasePublicUrl: config.supabasePublicUrl,
        tokenHash: emailData.token_hash_new,
        actionType: "email_change",
        redirectTo: redirectTarget || `${appBase}/auth/callback?next=/login?email_changed=1`,
      });
      const bodyHtml = `
        <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
        <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
          A request was made to change your OoruNodi login email from <strong>${escapeHtml(user.email)}</strong> to <strong>${escapeHtml(newEmail || "your new email address")}</strong>. Confirm from this current address to authorize the change.
        </p>
        ${buildCtaButton("Authorize Email Change", confirmCurrentUrl)}
        ${buildSecurityBox("Security Notice:", [
          "Both your current and new email addresses must confirm before your login email changes.",
          "If you did not initiate this request, do not click the link and reset your password immediately.",
        ])}`;
      messages.push({
        to: user.email,
        from: authSender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Authorize updating your OoruNodi account email address.",
          categoryBadge: "Security Confirmation",
          eyebrow: "Account Update",
          heading: "Confirm your new OoruNodi email address",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nAuthorize changing your OoruNodi email from ${user.email} to ${newEmail || "your new email"}:\n${confirmCurrentUrl}\n\nIf you did not request this, ignore this message and secure your account.\n— OoruNodi`,
        idempotencySuffix: "email_change_current",
      });
    }

    const targetNew = newEmail || user.email;
    const confirmNewUrl = buildSupabaseVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash: emailData.token_hash,
      actionType: "email_change",
      redirectTo: redirectTarget || `${appBase}/auth/callback?next=/login?email_changed=1`,
    });
    const newBodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        Please confirm <strong>${escapeHtml(targetNew)}</strong> as the new email address for your OoruNodi account.
      </p>
      ${buildCtaButton("Confirm New Email Address", confirmNewUrl)}
      ${buildSecurityBox("Security Notice:", [
        "This confirmation link expires automatically and works once.",
        "If you did not request this update, ignore this email.",
      ])}`;
    messages.push({
      to: targetNew,
      from: authSender,
      subject,
      html: wrapOoruNodiLayout({
        subject,
        preheader: "Confirm your new OoruNodi email address.",
        categoryBadge: "Security Confirmation",
        eyebrow: "Account Update",
        heading: "Confirm your new OoruNodi email address",
        bodyHtml: newBodyHtml,
        config,
      }),
      text: `${plainGreeting}\n\nConfirm ${targetNew} as your OoruNodi account email:\n${confirmNewUrl}\n\nIf you did not request this update, ignore this email.\n— OoruNodi`,
      idempotencySuffix: "email_change_new",
    });

    return messages;
  }

  if (action === "invite") {
    const inviteUrl = buildSupabaseVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash: emailData.token_hash,
      actionType: "invite",
      redirectTo: redirectTarget || `${appBase}/auth/callback?next=/reset-password?invited=1`,
    });
    const subject = "Your OoruNodi administrator invitation";
    const bodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        An authorized OoruNodi provisioning administrator has invited <strong>${escapeHtml(user.email)}</strong> to activate an administrator account.
      </p>
      ${buildCtaButton("Accept Invitation & Set Password", inviteUrl)}
      ${buildSecurityBox("Mandatory Security Steps:", [
        "No password is ever sent by email; choose a strong unique password after accepting.",
        "Multi-factor authentication (TOTP authenticator app) is required before accessing the administrator portal.",
        "If you were not expecting this invitation, ignore this email.",
      ])}`;
    return [
      {
        to: user.email,
        from: authSender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Accept your authorized OoruNodi administrator invitation.",
          categoryBadge: "Administrator Access",
          eyebrow: "Authorized Portal Access",
          heading: "Your OoruNodi administrator invitation",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nYou have been invited to OoruNodi. Accept your invitation and set your password:\n${inviteUrl}\n\nNo password is ever included in email; TOTP MFA is required on sign-in.\n— OoruNodi`,
        idempotencySuffix: "invite",
      },
    ];
  }

  if (action === "magiclink") {
    const magicUrl = buildSupabaseVerifyUrl({
      supabasePublicUrl: config.supabasePublicUrl,
      tokenHash: emailData.token_hash,
      actionType: "magiclink",
      redirectTo: redirectTarget || `${appBase}/auth/callback`,
    });
    const subject = "Your OoruNodi sign-in link";
    const bodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        Use the one-time sign-in button below or enter the verification code to sign in to <strong>OoruNodi</strong>.
      </p>
      ${buildOtpBlock(emailData.token)}
      ${buildCtaButton("Sign In to OoruNodi", magicUrl)}
      ${buildSecurityBox("Security Notice:", [
        "This sign-in link and code expire shortly and work once.",
        "If you did not request this sign-in link, ignore this message.",
      ])}`;
    return [
      {
        to: user.email,
        from: authSender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Your one-time OoruNodi sign-in link.",
          categoryBadge: "Sign-In Verification",
          eyebrow: "Account Access",
          heading: "Your OoruNodi sign-in link",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nOne-time verification code: ${emailData.token}\nOr use this link: ${magicUrl}\n\nIf you did not request this, ignore this email.\n— OoruNodi`,
        idempotencySuffix: "magiclink",
      },
    ];
  }

  if (action === "reauthentication") {
    const subject = "Confirm your identity | OoruNodi";
    const bodyHtml = `
      <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
      <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">
        Enter this one-time security code to verify your identity for a sensitive change on your OoruNodi account.
      </p>
      ${buildOtpBlock(emailData.token)}
      ${buildSecurityBox("Security Notice:", [
        "Never share this code with anyone, including anyone claiming to represent OoruNodi.",
        "If you did not initiate this request, change your password immediately.",
      ])}`;
    return [
      {
        to: user.email,
        from: securitySender,
        subject,
        html: wrapOoruNodiLayout({
          subject,
          preheader: "Your OoruNodi one-time identity confirmation code.",
          categoryBadge: "Security Code",
          eyebrow: "Identity Verification",
          heading: "Confirm your identity",
          bodyHtml,
          config,
        }),
        text: `${plainGreeting}\n\nYour OoruNodi one-time security code is: ${emailData.token}\n\nNever share this code with anyone.\n— OoruNodi`,
        idempotencySuffix: "reauthentication",
      },
    ];
  }

  // Supported Supabase Auth security notifications (when enabled in Auth project settings)
  const securitySummaryByAction: Record<string, { subject: string; heading: string; message: string }> = {
    password_changed_notification: {
      subject: "Your OoruNodi password has been updated",
      heading: "Your OoruNodi password has been updated",
      message: "The password for your OoruNodi account was recently changed.",
    },
    email_changed_notification_old: {
      subject: "Your OoruNodi email address was updated",
      heading: "Your OoruNodi email address was updated",
      message: "The login email address associated with this OoruNodi account was updated.",
    },
    email_changed_notification_new: {
      subject: "Your new OoruNodi email address is active",
      heading: "Your new OoruNodi email address is active",
      message: "This email address is now linked as the primary login for your OoruNodi account.",
    },
    phone_changed_notification: {
      subject: "Your OoruNodi phone number was updated",
      heading: "Your OoruNodi phone number was updated",
      message: "The phone number associated with your OoruNodi account was updated.",
    },
    mfa_factor_enrolled_notification: {
      subject: "Two-factor authentication enabled on OoruNodi",
      heading: "Two-factor authentication added",
      message: "A new multi-factor authentication method was enrolled on your OoruNodi account.",
    },
    mfa_factor_unenrolled_notification: {
      subject: "Two-factor authentication updated on OoruNodi",
      heading: "Two-factor authentication removed",
      message: "A multi-factor authentication method was removed from your OoruNodi account.",
    },
  };

  const secMeta = securitySummaryByAction[action] ?? {
    subject: "OoruNodi account security notification",
    heading: "OoruNodi account security update",
    message: "There was a security update on your OoruNodi account.",
  };

  const secBodyHtml = `
    <p style="margin:0 0 14px 0; font-size:15px; line-height:1.68; color:#172B24;">${greeting}</p>
    <p style="margin:0 0 22px 0; font-size:15px; line-height:1.68; color:#172B24;">${escapeHtml(secMeta.message)}</p>
    ${buildCtaButton("Review Account", `${appBase}/login`)}
    ${buildSecurityBox("Did not authorize this change?", [
      `Reset your password immediately at ${appBase}/forgot-password and review your account activity.`,
    ])}`;

  return [
    {
      to: user.email,
      from: securitySender,
      subject: secMeta.subject,
      html: wrapOoruNodiLayout({
        subject: secMeta.subject,
        preheader: secMeta.message,
        categoryBadge: "Security Alert",
        eyebrow: "Account Security",
        heading: secMeta.heading,
        bodyHtml: secBodyHtml,
        config,
      }),
      text: `${plainGreeting}\n\n${secMeta.message}\n\nIf you did not authorize this change, reset your password immediately at ${appBase}/forgot-password.\n— OoruNodi`,
      idempotencySuffix: action,
    },
  ];
}
