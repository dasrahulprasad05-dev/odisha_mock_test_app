"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import BrandMark from "@/components/brand-mark";
import ApkUpdateBanner from "@/components/apk-update-banner";
import SitePreferences from "@/components/site-preferences";
import type { SessionUser } from "@/components/use-session";

export type NavSection =
  | "overview"
  | "dashboard"
  | "planner"
  | "reasoning"
  | "english"
  | "odia"
  | "math"
  | "computer"
  | "gk"
  | "physics"
  | "computer-comm"
  | "paper-1"
  | "paper-2"
  | "payment"
  | "support"
  | "admin";

export default function StudyShell({
  active,
  breadcrumb,
  user,
  loaded = true,
  onSignOut,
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
  const [pendingNav, setPendingNav] = useState<NavSection | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  const currentNav = pendingNav ?? active;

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

  const handleNavClick = (target: NavSection) => {
    setPendingNav(target);
    setDrawerOpen(false);
  };

  return (
    <div className={`app-shell ${drawerOpen ? "drawer-open" : ""}`}>
      <div className="app-drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className="app-sidebar">
        <BrandMark onClick={() => handleNavClick("overview")} />

        <div className="app-nav-label">STUDY SPACE</div>
        <nav className="app-nav" aria-label="Study navigation">
          <Link className={`app-nav-link ${currentNav === "overview" ? "active" : ""}`} href="/" prefetch onClick={() => handleNavClick("overview")}>
            <span className="app-nav-icon">⌂</span>Overview
          </Link>
          <Link className={`app-nav-link ${currentNav === "dashboard" ? "active" : ""}`} href="/dashboard" prefetch onClick={() => handleNavClick("dashboard")}>
            <span className="app-nav-icon">◔</span>My Dashboard
          </Link>
          <Link className={`app-nav-link ${currentNav === "planner" ? "active" : ""}`} href="/planner" prefetch onClick={() => handleNavClick("planner")}>
            <span className="app-nav-icon">◫</span>Study Planner
          </Link>
          <Link className={`app-nav-link ${currentNav === "reasoning" ? "active" : ""}`} href="/reasoning" prefetch onClick={() => handleNavClick("reasoning")}>
            <span className="app-nav-icon">▦</span>Reasoning
          </Link>
          <Link className={`app-nav-link ${currentNav === "english" ? "active" : ""}`} href="/english" prefetch onClick={() => handleNavClick("english")}>
            <span className="app-nav-icon">Ab</span>English
          </Link>
          <Link className={`app-nav-link ${currentNav === "odia" ? "active" : ""}`} href="/odia" prefetch onClick={() => handleNavClick("odia")}>
            <span className="app-nav-icon">ଓ</span>Odia
          </Link>
          <Link className={`app-nav-link ${currentNav === "math" ? "active" : ""}`} href="/math" prefetch onClick={() => handleNavClick("math")}>
            <span className="app-nav-icon">∑</span>Math
          </Link>
          <Link className={`app-nav-link ${currentNav === "computer" ? "active" : ""}`} href="/computer" prefetch onClick={() => handleNavClick("computer")}>
            <span className="app-nav-icon">⌘</span>Computer
          </Link>
          <Link className={`app-nav-link ${currentNav === "gk" ? "active" : ""}`} href="/gk" prefetch onClick={() => handleNavClick("gk")}>
            <span className="app-nav-icon">◈</span>GK
          </Link>
          <Link className={`app-nav-link ${currentNav === "physics" ? "active" : ""}`} href="/physics" prefetch onClick={() => handleNavClick("physics")}>
            <span className="app-nav-icon">⚛</span>Physics
          </Link>
          <Link className={`app-nav-link ${currentNav === "computer-comm" ? "active" : ""}`} href="/computer-comm" prefetch onClick={() => handleNavClick("computer-comm")}>
            <span className="app-nav-icon">⌨</span>Computer (Communication Constable)
          </Link>
          <div className="app-nav-label" style={{ marginTop: 10 }}>FULL-LENGTH MOCKS</div>
          <Link className={`app-nav-link ${currentNav === "paper-1" ? "active" : ""}`} href="/paper-1" prefetch onClick={() => handleNavClick("paper-1")}>
            <span className="app-nav-icon">P1</span>Paper 1 (100M)
          </Link>
          <Link className={`app-nav-link ${currentNav === "paper-2" ? "active" : ""}`} href="/paper-2" prefetch onClick={() => handleNavClick("paper-2")}>
            <span className="app-nav-icon">P2</span>Paper 2 (300M)
          </Link>
          <Link className={`app-nav-link ${currentNav === "payment" ? "active" : ""}`} href="/payment" prefetch onClick={() => handleNavClick("payment")}>
            <span className="app-nav-icon">₹</span>Unlock Pack
          </Link>
          <Link className={`app-nav-link ${currentNav === "support" ? "active" : ""}`} href="/support" prefetch onClick={() => handleNavClick("support")}>
            <span className="app-nav-icon">✉</span>Support
          </Link>
          <Link className="app-nav-link" href="/download" prefetch onClick={() => setDrawerOpen(false)}>
            <span className="app-nav-icon">⬇</span>Android App &amp; QR
          </Link>
          {user?.role === "ADMIN" && (
            <Link className={`app-nav-link ${currentNav === "admin" ? "active" : ""}`} href="/admin" prefetch onClick={() => handleNavClick("admin")}>
              <span className="app-nav-icon">♧</span>Admin
            </Link>
          )}
          {!user && (
            <>
              <Link className="app-nav-link" href="/login" prefetch onClick={() => setDrawerOpen(false)}>
                <span className="app-nav-icon">↪</span>Sign in
              </Link>
              <Link className="app-nav-link" href="/register" prefetch onClick={() => setDrawerOpen(false)}>
                <span className="app-nav-icon">＋</span>Register
              </Link>
            </>
          )}
          {extraNav}
        </nav>

        <div className="app-profile">
          <span className="app-avatar">{initial}</span>
          <div className="app-profile-meta" data-no-translate>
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
              <span className="breadcrumb-root">Exam Odia</span>
              <span className="breadcrumb-sep">/</span>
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

        <main className="app-content">
          <ApkUpdateBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
