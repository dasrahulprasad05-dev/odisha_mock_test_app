"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SitePreferences from "@/components/site-preferences";
import type { SessionUser } from "@/components/use-session";

export type NavSection = "overview" | "reasoning" | "english" | "odia" | "math" | "support" | "admin";

export default function StudyShell({
  active,
  breadcrumb,
  user,
  loaded = true,
  onSignOut,
  noteTitle,
  noteBody,
  noteHref,
  noteLabel,
  extraNav,
  children,
}: {
  active: NavSection;
  breadcrumb: string;
  user: SessionUser | null;
  loaded?: boolean;
  onSignOut?: () => void;
  noteTitle?: string;
  noteBody?: string;
  noteHref?: string;
  noteLabel?: string;
  extraNav?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const initial = user ? user.displayName.slice(0, 1).toUpperCase() : "G";
  const subtitle = !user
    ? "Sign in to practice"
    : user.role === "ADMIN"
      ? "Administrator"
      : user.pack.active && user.pack.expiresAt
        ? `Active until ${new Date(user.pack.expiresAt).toLocaleDateString()}`
        : "Pack inactive · Open Support";

  const pillClass = !user
    ? ""
    : user.role === "ADMIN" || user.pack.active
      ? "is-active"
      : "is-inactive";

  const pillText = !user
    ? "GUEST"
    : user.role === "ADMIN"
      ? "ADMIN"
      : user.pack.active
        ? "PACK ACTIVE"
        : "PACK INACTIVE";

  return (
    <div className={`app-shell ${drawerOpen ? "drawer-open" : ""}`}>
      <div className="app-drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className="app-sidebar">
        <Link className="app-brand" href="/" onClick={() => setDrawerOpen(false)}>
          <span className="app-brand-icon">o</span>
          <span className="app-brand-text">
            <span className="app-brand-title">
              odisha<span>prep</span>
            </span>
            <span className="app-brand-sub">STUDY WITH PURPOSE</span>
          </span>
        </Link>

        <div className="app-nav-label">STUDY SPACE</div>
        <nav className="app-nav" aria-label="Study navigation">
          <Link className={`app-nav-link ${active === "overview" ? "active" : ""}`} href="/" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">⌂</span>Overview
          </Link>
          <Link className={`app-nav-link ${active === "reasoning" ? "active" : ""}`} href="/reasoning" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">▦</span>Reasoning
          </Link>
          <Link className={`app-nav-link ${active === "english" ? "active" : ""}`} href="/english" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">Ab</span>English
          </Link>
          <Link className={`app-nav-link ${active === "odia" ? "active" : ""}`} href="/odia" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">ଓ</span>Odia
          </Link>
          <Link className={`app-nav-link ${active === "math" ? "active" : ""}`} href="/math" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">∑</span>Math
          </Link>
          <Link className={`app-nav-link ${active === "support" ? "active" : ""}`} href="/support" onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">✉</span>Support
          </Link>
          {user?.role === "ADMIN" && (
            <Link className={`app-nav-link ${active === "admin" ? "active" : ""}`} href="/admin" onClick={() => setDrawerOpen(false)}>
              <span className="app-nav-icon">♧</span>Admin
            </Link>
          )}
          {!user && (
            <>
              <Link className="app-nav-link" href="/login" onClick={() => setDrawerOpen(false)}>
                <span className="app-nav-icon">↪</span>Sign in
              </Link>
              <Link className="app-nav-link" href="/register" onClick={() => setDrawerOpen(false)}>
                <span className="app-nav-icon">＋</span>Register
              </Link>
            </>
          )}
          {extraNav}
        </nav>

        {noteTitle && noteBody && noteHref && noteLabel && (
          <div className="app-sidebar-note">
            <span>✳</span>
            <b>{noteTitle}</b>
            <p>{noteBody}</p>
            <a className="btn btn-primary btn-sm" href={noteHref} onClick={() => setDrawerOpen(false)}>
              {noteLabel}
            </a>
          </div>
        )}

        <div className="app-profile">
          <span className="app-avatar">{initial}</span>
          <div className="app-profile-meta">
            <b>{user ? user.displayName : "Guest visitor"}</b>
            <small>{subtitle}</small>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar-left">
            <button
              type="button"
              className="app-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen((value) => !value)}
            >
              ☰
            </button>
            <div className="app-breadcrumb">
              <span>Odisha Prep</span>
              <span>/</span>
              <b>{breadcrumb}</b>
            </div>
          </div>
          <div className="app-topbar-tools">
            {user && (
              <span className={`status-pill ${pillClass}`}>
                <span className="status-dot" />
                {pillText}
              </span>
            )}
            <SitePreferences />
            {user && onSignOut ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={onSignOut}>
                Sign out
              </button>
            ) : (
              loaded &&
              !user && (
                <Link className="btn btn-primary btn-sm" href="/login">
                  Sign in
                </Link>
              )
            )}
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
