"use client";

import { FormEvent, useId, useState } from "react";

export default function ResendVerificationForm() {
  const emailId = useId();
  const statusId = useId();
  const [email, setEmail] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [sentMessage, setSentMessage] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setError("");
    setSentMessage("");
    setWorking(true);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!response.ok) {
        throw new Error(data.error ?? `Request failed (HTTP ${response.status}).`);
      }
      setSentMessage(
        data.message ??
          "If an unverified student account exists for that email, we sent a fresh verification link. Check your inbox and Spam/Junk folder.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend verification email.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="account-form" onSubmit={onSubmit}>
      <label htmlFor={emailId}>
        Student email address
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby={sentMessage || error ? statusId : undefined}
          required
        />
      </label>

      {error && (
        <div id={statusId} className="app-notice is-alert" role="alert" style={{ marginBottom: 0 }}>
          <span>{error}</span>
        </div>
      )}

      {sentMessage && (
        <div id={statusId} className="app-notice is-good" role="status" style={{ marginBottom: 0 }}>
          <span>{sentMessage}</span>
        </div>
      )}

      <button type="submit" className="btn btn-primary" disabled={working} style={{ width: "100%", minHeight: 44 }}>
        {working ? "Sending verification link…" : "Resend verification email ↗"}
      </button>
    </form>
  );
}
