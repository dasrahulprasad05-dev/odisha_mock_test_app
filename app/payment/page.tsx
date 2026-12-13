"use client";

import PaymentCenter from "@/components/payment-center";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";

export default function PaymentPage() {
  const { user, loaded, signOut } = useSession();

  return (
    <StudyShell active="payment" breadcrumb="Unlock Pack" user={user} loaded={loaded} onSignOut={() => void signOut()}>
      <div className="section-head">
        <div>
          <div className="kicker">PACK ACTIVATION · ₹99 / 6 MONTHS</div>
          <h1>Proceed to Payment &amp; Verify UTR</h1>
          <p>Pay via UPI QR or UPI ID with zero extra fee, then verify your 12-digit UTR number to unlock all mock tests.</p>
        </div>
      </div>
      <PaymentCenter />
    </StudyShell>
  );
}
