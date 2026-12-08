"use client";

import { FormEvent, useState } from "react";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [notice, setNotice] = useState("");
  const [working, setWorking] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setWorking(true);
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values), cache: "no-store" });
      const data = await response.json() as { error?: string; redirectTo?: string };
      if (!response.ok) throw new Error(data.error ?? "This request could not be completed.");
      window.location.assign(data.redirectTo ?? "/reasoning");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "This request could not be completed.");
    } finally { setWorking(false); }
  }
  return <form className="account-form" onSubmit={submit}>
    {mode === "register" && <label>Display name<input name="displayName" autoComplete="name" minLength={2} maxLength={80} required /></label>}
    <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Password<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={mode === "register" ? 12 : 1} maxLength={128} required />{mode === "register" && <small>Use at least 12 characters. Avoid a password you use elsewhere.</small>}</label>
    {mode === "login" && <label>Administrator verification code <span className="account-optional">admins only</span><input name="totpCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="6-digit code" /></label>}
    {notice && <div className="account-notice" role="alert">{notice}</div>}
    <button className="english-primary account-submit" disabled={working}>{working ? "Please wait…" : mode === "login" ? "Sign in" : "Create student account"}<span>↗</span></button>
  </form>;
}
