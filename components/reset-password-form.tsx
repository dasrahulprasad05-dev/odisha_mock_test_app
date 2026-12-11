"use client";

import Link from "next/link";
import { FormEvent, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { clearSessionCache } from "@/components/use-session";

export default function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const passwordId = useId();
  const helpId = useId();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  if (!token) {
    return (
      <div className="app-notice is-alert" role="alert">
        <span>
          This password reset link is missing or incomplete. <Link href="/forgot-password">Request a new reset link</Link>.
        </span>
      </div>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setError("");
    setWorking(true);

    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; redirectTo?: string };
      if (!response.ok) {
        throw new Error(data.error ?? `Request failed (HTTP ${response.status}).`);
      }
      clearSessionCache();
      router.replace(data.redirectTo ?? "/login?reset=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update password.");
      setWorking(false);
    }
  }

  return (
    <form className="account-form" onSubmit={onSubmit}>
      <label htmlFor={passwordId}>
        New password
        <div className="account-input-row">
          <input
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            enterKeyHint="done"
            minLength={6}
            maxLength={128}
            placeholder="At least 6 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={helpId}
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
        <small id={helpId} style={{ color: "var(--ink-soft)", fontWeight: 400 }}>
          Use at least 6 characters that are easy for you to remember.
        </small>
      </label>

      {error && (
        <div className="app-notice is-alert" role="alert" style={{ marginBottom: 0 }}>
          <span>{error}</span>
        </div>
      )}

      <button type="submit" className="btn btn-primary" disabled={working} style={{ width: "100%", minHeight: 44 }}>
        {working ? "Updating password…" : "Save new password ↗"}
      </button>
    </form>
  );
}
