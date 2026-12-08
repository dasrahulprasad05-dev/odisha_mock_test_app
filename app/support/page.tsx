"use client";

import SitePreferences from "@/components/site-preferences";
import StudySidebar from "@/components/study-sidebar";
import SupportCenter from "@/components/support-center";
import { useSession } from "@/components/use-session";

export default function SupportPage() {
  const { user, signOut } = useSession();

  return (
    <main className="english-shell">
      <StudySidebar active="support" user={user} />
      <section className="english-main">
        <header className="english-topbar">
          <div>
            You are here <span>/</span> <b>Support</b>
          </div>
          <div className="english-topbar-tools">
            <SitePreferences />
            {user && (
              <button className="english-secondary" onClick={() => void signOut()}>
                Sign out
              </button>
            )}
          </div>
        </header>
        <div className="english-content">
          <section className="support-page-head">
            <div className="english-kicker">ACCOUNT HELP</div>
            <h1>Support conversation</h1>
            <p>
              Send a private message to the Odisha Prep administrators. Your conversation is available only to you and the admin team.
            </p>
          </section>
          <SupportCenter />
        </div>
      </section>
    </main>
  );
}
