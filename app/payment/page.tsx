"use client";

import { useEffect, useState } from "react";
import PaymentCenter from "@/components/payment-center";
import StudyShell from "@/components/study-shell";
import { useSession } from "@/components/use-session";
import { DEFAULT_REGULAR_PRICE_INR, isLaunchOfferActive, LAUNCH_OFFER_PRICE_INR } from "@/lib/launch-offer";

export default function PaymentPage() {
  const { user, loaded, signOut } = useSession();
  const [offerActive, setOfferActive] = useState<boolean | null>(null);

  useEffect(() => {
    const sync = () => setOfferActive(isLaunchOfferActive());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const kicker =
    offerActive === true
      ? `NEW YEAR 50% OFF · ₹${LAUNCH_OFFER_PRICE_INR} / 6 MONTHS (AUTO ₹${DEFAULT_REGULAR_PRICE_INR} AFTER JAN 2 MIDNIGHT)`
      : `PACK ACTIVATION · ₹${DEFAULT_REGULAR_PRICE_INR} / 6 MONTHS`;

  return (
    <StudyShell active="payment" breadcrumb="Unlock Pack" user={user} loaded={loaded} onSignOut={() => void signOut()}>
      <div className="section-head">
        <div>
          <div className="kicker">{kicker}</div>
          <h1>Proceed to Payment &amp; Verify UTR</h1>
          <p>Pay via UPI QR or UPI ID with zero extra fee, then verify your 12-digit UTR number to unlock all mock tests.</p>
        </div>
      </div>
      <PaymentCenter />
    </StudyShell>
  );
}
