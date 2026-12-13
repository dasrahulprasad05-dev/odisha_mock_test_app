"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearSessionCache, primeSessionCache, type SessionUser } from "@/components/use-session";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [verificationMsg, setVerificationMsg] = useState("");
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState("");

  useEffect(() => {
    router.prefetch("/dashboard");
    router.prefetch("/");
    if (mode === "login") router.prefetch("/admin");
  }, [mode, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setNotice("");
    setResendStatus("");
    setWorking(true);
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
        cache: "no-store",
      });
      const rawText = await response.text();
      let data: {
        error?: string;
        code?: string;
        email?: string;
        message?: string;
        verificationRequired?: boolean;
        redirectTo?: string;
        user?: SessionUser;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        data = {};
      }
      if (!response.ok) {
        if (response.status === 403 && data.code === "EMAIL_NOT_VERIFIED" && data.email) {
          clearSessionCache();
          setPendingEmail(data.email);
          setVerificationMsg(
            data.error ??
              "Please verify your email address before signing in. Check your inbox and Spam / Junk folder.",
          );
          setWorking(false);
          return;
        }
        throw new Error(data.error ?? `Request failed (HTTP ${response.status}). Check server settings.`);
      }
      if (data.verificationRequired && data.email) {
        clearSessionCache();
        setPendingEmail(data.email);
        setVerificationMsg(
          data.message ??
            "Verification link sent! Check your inbox and Spam / Junk folder, then click Verify email to sign in automatically.",
        );
        setWorking(false);
        return;
      }
      if (data.user) {
        primeSessionCache(data.user);
      } else {
        clearSessionCache();
      }
      router.replace(data.redirectTo ?? "/dashboard");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "This request could not be completed.");
      setWorking(false);
    }
  }

  async function resendVerification() {
    if (!pendingEmail || resending) return;
    setResending(true);
    setResendStatus("");
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error ?? `Could not resend verification email (HTTP ${response.status}).`);
      setResendStatus(data.message ?? "Fresh verification link sent! Check your inbox and Spam / Junk folder.");
    } catch (error) {
      setResendStatus(error instanceof Error ? error.message : "Could not resend verification email.");
    } finally {
      setResending(false);
    }
  }

  if (pendingEmail) {
    return (
      <div className="account-form">
        <div className="app-notice is-good" role="status" style={{ marginBottom: 0 }}>
          <div>
            <strong style={{ display: "block", marginBottom: 6 }}>Verify your email: {pendingEmail}</strong>
            <span>{verificationMsg}</span>
            <p style={{ margin: "10px 0 0", fontSize: 13 }}>
              Didn&apos;t see it? <strong>Check your Spam / Junk folder</strong> before requesting another link. Once you click the verification button in the email, you&apos;ll be signed in automatically and sent to the home page.
            </p>
          </div>
        </div>
        {resendStatus && (
          <div className="app-notice" role="status" style={{ marginBottom: 0 }}>
            <span>{resendStatus}</span>
          </div>
        )}
        <button
          type="button"
          className="btn btn-primary"
          disabled={resending}
          onClick={() => void resendVerification()}
          style={{ width: "100%", minHeight: 44 }}
        >
          {resending ? "Sending verification email…" : "Resend verification email ↻"}
        </button>
        <Link
          className="btn btn-secondary"
          href="/login"
          style={{ width: "100%", minHeight: 40, justifyContent: "center" }}
        >
          Already verified in browser? Sign in →
        </Link>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            setPendingEmail("");
            setVerificationMsg("");
            setResendStatus("");
            setNotice("");
          }}
          style={{ width: "100%", minHeight: 38 }}
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form className="account-form" onSubmit={submit}>
      {mode === "register" && (
        <label>
          Display name
          <input name="displayName" autoComplete="name" minLength={2} maxLength={80} placeholder="Your name" required />
        </label>
      )}
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete={mode === "login" ? "username" : "email"}
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          maxLength={254}
          placeholder="you@example.com"
          required
        />
      </label>
      <label>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span>Password</span>
          {mode === "login" && (
            <Link
              href="/forgot-password"
              style={{ color: "var(--accent)", fontWeight: 700, fontSize: 12.5, textDecoration: "none" }}
            >
              Forgot password?
            </Link>
          )}
        </span>
        <div className="account-input-row">
          <input
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            minLength={mode === "register" ? 6 : 1}
            maxLength={128}
            placeholder={mode === "register" ? "At least 6 characters" : "Enter your password"}
            required
          />
          <button
            type="button"
            className="account-toggle-pw"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {mode === "register" && (
          <small style={{ color: "var(--ink-soft)", fontWeight: 400 }}>
            Use at least 6 characters that are easy for you to remember.
          </small>
        )}
      </label>
      {mode === "login" && adminMode && (
        <label>
          <span>
            Administrator verification code <span style={{ color: "var(--ink-soft)", fontWeight: 400 }}>(admins only)</span>
          </span>
          <input
            name="totpCode"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="6-digit authenticator code"
            required
          />
        </label>
      )}
      {notice && (
        <div className="app-notice is-alert" role="alert" style={{ marginBottom: 0 }}>
          <span>{notice}</span>
        </div>
      )}
      <button type="submit" className="btn btn-primary" disabled={working} style={{ width: "100%", minHeight: 44 }}>
        {working
          ? mode === "login"
            ? "Signing in…"
            : "Creating account…"
          : mode === "login"
            ? adminMode
              ? "Admin sign in ↗"
              : "Sign in ↗"
            : "Create student account ↗"}
      </button>
      {mode === "login" && (
        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={adminMode}
          onClick={() => {
            setAdminMode((value) => !value);
            setNotice("");
          }}
          style={{ width: "100%", minHeight: 40 }}
        >
          {adminMode ? "Back to student login" : "Admin login"}
        </button>
      )}
    </form>
  );
}
