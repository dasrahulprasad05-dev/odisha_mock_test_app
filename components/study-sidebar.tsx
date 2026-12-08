"use client";

import Link from "next/link";
import type { SessionUser } from "@/components/use-session";

export type NavSection = "overview" | "reasoning" | "english" | "odia" | "math" | "support" | "admin";

export default function StudySidebar({
  active,
  user,
  noteTitle,
  noteBody,
  noteHref,
  noteLabel,
}: {
  active: NavSection;
  user: SessionUser | null;
  noteTitle?: string;
  noteBody?: string;
  noteHref?: string;
  noteLabel?: string;
}) {
  const initial = user ? user.displayName.slice(0, 1).toUpperCase() : "G";
  const subtitle = !user
    ? "Sign in to practice"
    : user.role === "ADMIN"
      ? "Administrator"
      : user.pack.active && user.pack.expiresAt
        ? `Active until ${new Date(user.pack.expiresAt).toLocaleDateString()}`
        : "Pack inactive · Open Support";

  return (
    <aside className="english-sidebar">
      <Link className="english-brand" href="/">
        <span className="english-brand-icon">o</span>
        <span>
          odisha<span>prep</span>
          <small>STUDY WITH PURPOSE</small>
        </span>
      </Link>
      <div className="english-nav-label">STUDY SPACE</div>
      <nav className="english-nav" aria-label="Study subjects">
        <Link className={active === "overview" ? "active" : ""} href="/">
          <span>⌂</span>Overview
        </Link>
        <Link className={active === "reasoning" ? "active" : ""} href="/reasoning">
          <span>▦</span>Reasoning
        </Link>
        <Link className={active === "english" ? "active" : ""} href="/english">
          <span>Ab</span>English
        </Link>
        <Link className={active === "odia" ? "active" : ""} href="/odia">
          <span>ଓ</span>Odia
        </Link>
        <Link className={active === "math" ? "active" : ""} href="/math">
          <span>∑</span>Math
        </Link>
        <Link className={active === "support" ? "active" : ""} href="/support">
          <span>✉</span>Support
        </Link>
        {user?.role === "ADMIN" && (
          <Link className={active === "admin" ? "active" : ""} href="/admin">
            <span>♧</span>Admin
          </Link>
        )}
        {!user && (
          <>
            <Link href="/login">
              <span>↪</span>Sign in
            </Link>
            <Link href="/register">
              <span>＋</span>Register
            </Link>
          </>
        )}
      </nav>
      {noteTitle && noteBody && noteHref && noteLabel && (
        <div className="english-sidebar-bottom">
          <span>✳</span>
          <b>{noteTitle}</b>
          <p>{noteBody}</p>
          <a href={noteHref}>{noteLabel}</a>
        </div>
      )}
      <div className="english-profile">
        <span>{initial}</span>
        <div>
          <b>{user ? user.displayName : "Guest visitor"}</b>
          <small>{subtitle}</small>
        </div>
      </div>
    </aside>
  );
}
