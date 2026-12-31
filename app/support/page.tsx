"use client";

import SocialLinks from "@/components/social-links";
import StudyShell from "@/components/study-shell";
import SupportCenter from "@/components/support-center";
import { useSession } from "@/components/use-session";

export default function SupportPage() {
  const { user, loaded, signOut } = useSession();

  return (
    <StudyShell active="support" breadcrumb="Support" user={user} loaded={loaded} onSignOut={() => void signOut()}>
      <div className="section-head">
        <div>
          <div className="kicker">ACCOUNT HELP &amp; PACK ACTIVATION</div>
          <h2>Support conversation</h2>
          <p>Private conversation between your account and the Exam Odia administrator team.</p>
        </div>
      </div>
      <SupportCenter />
      <div className="panel-card" style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="kicker">OFFICIAL CHANNELS</div>
        <p style={{ margin: 0, color: "var(--ink-muted)", fontSize: 14 }}>
          You can also reach us or get daily exam updates on Instagram, Telegram, and WhatsApp:
        </p>
        <SocialLinks />
      </div>
    </StudyShell>
  );
}
