"use client";

import { FormEvent, useState } from "react";
import { clearSessionCache } from "@/components/use-session";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [adminMode, setAdminMode] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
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
      let data: { error?: string; redirectTo?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { error?: string; redirectTo?: string }) : {};
      } catch {
        data = {};
      }
      if (!response.ok) throw new Error(data.error ?? `Request failed (HTTP ${response.status}). Check server settings.`);
      clearSessionCache();
      window.location.assign(data.redirectTo ?? "/");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "This request could not be completed.");
    } finally {
      setWorking(false);
    }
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
        <input name="email" type="email" autoComplete="email" maxLength={254} placeholder="you@example.com" required />
      </label>
      <label>
        Password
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
      <button className="btn btn-primary" disabled={working} style={{ width: "100%", minHeight: 44 }}>
        {working ? "Please wait…" : mode === "login" ? (adminMode ? "Admin sign in ↗" : "Sign in ↗") : "Create student account ↗"}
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
