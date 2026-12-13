type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type MailSendResult =
  | { sent: true; provider: "resend" | "brevo"; messageId: string | null }
  | { sent: false; reason: "NOT_CONFIGURED" | "PROVIDER_ERROR"; error?: string };

type ProviderConfig =
  | { provider: "resend"; apiKey: string; from: string; replyTo?: string }
  | { provider: "brevo"; apiKey: string; senderName: string; senderEmail: string; replyTo?: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function parseFromAddress(rawFrom: string): { name: string; email: string } {
  const match = rawFrom.match(/^(.+?)\s*<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^["']|["']$/g, ""), email: match[2].trim() };
  }
  return { name: "Exam Odia", email: rawFrom.trim() };
}

function getProviderConfig(): ProviderConfig | null {
  const from = process.env.MAIL_FROM?.trim();
  if (!from || from.includes("example.com")) return null;
  const replyTo = process.env.MAIL_REPLY_TO?.trim() || undefined;

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey && !resendKey.startsWith("replace-")) {
    return { provider: "resend", apiKey: resendKey, from, replyTo };
  }

  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey && !brevoKey.startsWith("replace-")) {
    const parsed = parseFromAddress(from);
    return { provider: "brevo", apiKey: brevoKey, senderName: parsed.name, senderEmail: parsed.email, replyTo };
  }

  return null;
}

export function isMailerConfigured(): boolean {
  return getProviderConfig() !== null;
}

export function getAppBaseUrl(): string {
  const explicit = process.env.APP_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit.replace(/\/+$/, "");
  }
  const prodDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || process.env.VERCEL_URL?.trim();
  if (prodDomain) {
    const clean = prodDomain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    return `https://${clean}`;
  }
  return "http://localhost:3000";
}

export function getRequestBaseUrl(request: Request): string {
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (host) {
    const scheme = proto === "http" || proto === "https" ? proto : host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
    return `${scheme}://${host}`;
  }
  try {
    return new URL(request.url).origin;
  } catch {
    return getAppBaseUrl();
  }
}

function wrapEmailLayout(title: string, bodyHtml: string, footerNote: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px 12px;background:#f4f4fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1b1a29;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e6e5f2;border-radius:16px;overflow:hidden;">
      <tr>
        <td style="padding:20px 26px;background:#5944c9;color:#ffffff;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;font-weight:700;">EXAM ODIA</div>
          <div style="font-size:20px;font-weight:800;margin-top:4px;">${escapeHtml(title)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:26px;font-size:15px;line-height:1.6;color:#27263a;">
          ${bodyHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 26px;background:#f9f9fd;border-top:1px solid #ecebf5;font-size:12px;line-height:1.5;color:#6c6a80;">
          ${escapeHtml(footerNote)}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendEmail(input: SendEmailInput): Promise<MailSendResult> {
  const cfg = getProviderConfig();
  if (!cfg) {
    return { sent: false, reason: "NOT_CONFIGURED" };
  }

  try {
    if (cfg.provider === "resend") {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: cfg.from,
          to: [input.to],
          ...(cfg.replyTo ? { reply_to: cfg.replyTo } : {}),
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string; error?: string };
      if (!response.ok) {
        return {
          sent: false,
          reason: "PROVIDER_ERROR",
          error: payload.message || payload.error || `Resend HTTP ${response.status}`,
        };
      }
      return { sent: true, provider: "resend", messageId: payload.id ?? null };
    }

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": cfg.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: { name: cfg.senderName, email: cfg.senderEmail },
        to: [{ email: input.to }],
        ...(cfg.replyTo ? { replyTo: { email: cfg.replyTo } } : {}),
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const payload = (await response.json().catch(() => ({}))) as { messageId?: string; message?: string };
    if (!response.ok) {
      return {
        sent: false,
        reason: "PROVIDER_ERROR",
        error: payload.message || `Brevo HTTP ${response.status}`,
      };
    }
    return { sent: true, provider: "brevo", messageId: payload.messageId ?? null };
  } catch (error) {
    return {
      sent: false,
      reason: "PROVIDER_ERROR",
      error: error instanceof Error ? error.message : "Network error while sending email",
    };
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  displayName: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<MailSendResult> {
  const safeName = escapeHtml(params.displayName);
  const safeUrl = escapeHtml(params.resetUrl);
  const html = wrapEmailLayout(
    "Reset your password",
    `<p style="margin:0 0 14px;">Hi ${safeName},</p>
     <p style="margin:0 0 18px;">We received a request to reset the password for your Exam Odia account. Click the button below to choose a new password:</p>
     <p style="margin:0 0 22px;">
       <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#5944c9;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;">Reset password</a>
     </p>
     <p style="margin:0 0 10px;font-size:13px;color:#5a5870;">This link expires in ${params.expiresMinutes} minutes and can be used once.</p>
     <p style="margin:0;font-size:12px;color:#6c6a80;word-break:break-all;">If the button does not open, copy this link: ${safeUrl}</p>`,
    "If you did not request a password reset, you can safely ignore this email.",
  );
  const text = `Hi ${params.displayName},\n\nReset your Exam Odia password using this link (valid for ${params.expiresMinutes} minutes):\n${params.resetUrl}\n\nIf you did not request this, ignore this email.`;
  return sendEmail({
    to: params.to,
    subject: "Reset your Exam Odia password",
    html,
    text,
  });
}

export async function sendPackApprovedEmail(params: {
  to: string;
  displayName: string;
  days: number;
  expiresAt: Date;
  extended: boolean;
  appUrl: string;
}): Promise<MailSendResult> {
  const safeName = escapeHtml(params.displayName);
  const formattedExpiry = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long",
    timeZone: "Asia/Kolkata",
  }).format(params.expiresAt);
  const actionLabel = params.extended ? "extended" : "activated";
  const safeDashboard = escapeHtml(`${params.appUrl}/dashboard`);

  const html = wrapEmailLayout(
    `Your Test Pack is ${params.extended ? "Extended" : "Active"}`,
    `<p style="margin:0 0 14px;">Hi ${safeName},</p>
     <p style="margin:0 0 16px;">Your <strong>Exam Odia Test Pack</strong> has been ${actionLabel} for <strong>${params.days} days</strong>.</p>
     <div style="margin:0 0 18px;padding:14px 16px;background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;">
       <div style="font-size:13px;color:#5a5870;">Valid until</div>
       <div style="font-size:16px;font-weight:800;color:#27263a;margin-top:2px;">${escapeHtml(formattedExpiry)}</div>
     </div>
     <p style="margin:0 0 20px;">You now have full access to all chapter-wise mock tests across Reasoning, English, Odia, Math, Computer, and GK, as well as Paper 1 and Paper 2 full-length mocks with worked explanations.</p>
     <p style="margin:0;">
       <a href="${safeDashboard}" style="display:inline-block;padding:12px 22px;background:#5944c9;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;">Open My Dashboard</a>
     </p>`,
    "Thank you for learning with Exam Odia.",
  );
  const text = `Hi ${params.displayName},\n\nYour Exam Odia Test Pack has been ${actionLabel} for ${params.days} days (valid until ${formattedExpiry}).\n\nStart practicing here: ${params.appUrl}/dashboard\n\nThank you for learning with Exam Odia.`;
  return sendEmail({
    to: params.to,
    subject: params.extended ? "Your Exam Odia Test Pack has been extended" : "Exam Odia Test Pack Activated — Purchase Confirmed",
    html,
    text,
  });
}

export async function sendVerificationEmail(params: {
  to: string;
  displayName: string;
  verifyUrl: string;
}): Promise<MailSendResult> {
  const safeName = escapeHtml(params.displayName);
  const safeUrl = escapeHtml(params.verifyUrl);
  const html = wrapEmailLayout(
    "Verify your email to get started",
    `<p style="margin:0 0 14px;">Hi ${safeName},</p>
     <p style="margin:0 0 18px;">Welcome to <strong>Exam Odia</strong>! Confirm your email address to activate your student account. Clicking the button below will verify your email, sign you in automatically, and take you straight to the home page:</p>
     <p style="margin:0 0 22px;">
       <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#5944c9;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;">Verify email &amp; sign in</a>
     </p>
     <p style="margin:0 0 10px;font-size:13px;color:#5a5870;">This verification link expires in 24 hours and can only be used once.</p>
     <p style="margin:0;font-size:12px;color:#6c6a80;word-break:break-all;">If the button does not open, copy this link: ${safeUrl}</p>`,
    "If you did not create an Exam Odia account, you can safely ignore this email.",
  );
  const text = `Hi ${params.displayName},\n\nWelcome to Exam Odia! Verify your email address and sign in automatically here (link valid for 24 hours):\n${params.verifyUrl}\n\nIf you did not create this account, ignore this email.`;
  return sendEmail({
    to: params.to,
    subject: "Verify your Exam Odia email address",
    html,
    text,
  });
}
