"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLightDismissDialog } from "@/components/confirm-submit-dialog";
import {
  formatOfferCountdown,
  isLaunchOfferActive,
  LAUNCH_OFFER_ENDS_AT_MS,
  LAUNCH_OFFER_POSTER_URL,
  LAUNCH_OFFER_PRICE_INR,
} from "@/lib/launch-offer";

const DISMISS_KEY = "examodia_launch_offer_dismissed_v1";

export default function LaunchOfferPopup({
  shouldAutoShow,
  forceOpen,
  onForceOpenHandled,
}: {
  shouldAutoShow: boolean;
  forceOpen: boolean;
  onForceOpenHandled: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [open, setOpen] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [offerLive, setOfferLive] = useState(false);
  const autoCheckedRef = useRef(false);

  useEffect(() => {
    const syncClock = () => {
      const now = Date.now();
      const active = isLaunchOfferActive(now);
      setOfferLive(active);
      setCountdown(active ? formatOfferCountdown(now, LAUNCH_OFFER_ENDS_AT_MS) : "");
      if (!active) setOpen(false);
    };
    syncClock();
    const timer = window.setInterval(syncClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!forceOpen) return;
    if (isLaunchOfferActive()) {
      const frame = window.requestAnimationFrame(() => setOpen(true));
      onForceOpenHandled();
      return () => window.cancelAnimationFrame(frame);
    }
    onForceOpenHandled();
  }, [forceOpen, onForceOpenHandled]);

  useEffect(() => {
    if (autoCheckedRef.current || !shouldAutoShow) return;
    autoCheckedRef.current = true;
    if (!isLaunchOfferActive()) return;
    try {
      if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      // Ignore storage errors in private mode.
    }
    const timer = window.setTimeout(() => {
      if (isLaunchOfferActive()) setOpen(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [shouldAutoShow]);

  const handleClose = () => {
    setOpen(false);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
  };

  useLightDismissDialog(ref, open, handleClose);

  if (!offerLive && !open) return null;

  return (
    <dialog
      ref={ref}
      className="app-dialog launch-offer-dialog"
      aria-labelledby="launch-offer-dialog-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <button
        type="button"
        className="dialog-close launch-offer-close"
        aria-label="Close launch offer poster"
        onClick={handleClose}
      >
        ×
      </button>

      <h2 id="launch-offer-dialog-title" className="sr-only">
        Exam Odia New Year 2027 Grand Launch Offer — 50% OFF, ₹50 for 6 months
      </h2>

      <div className="launch-offer-poster-wrap">
        <Link href="/payment" onClick={handleClose} aria-label="Claim 50% OFF Launch Offer for ₹50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={LAUNCH_OFFER_POSTER_URL}
            alt="Exam Odia New Year 2027 Grand Launch — 50% OFF, 48 hours only (Jan 1 & Jan 2 until 12:00 AM midnight). ₹50 for 6 months full access covering 37,900+ MCQs, 177 Mock Tests, 8 Subjects, Odia and English."
            width={1122}
            height={1402}
            fetchPriority="high"
            className="launch-offer-poster-img"
          />
        </Link>
      </div>

      <div className="launch-offer-footer">
        <div className="launch-offer-timer">
          <small>ENDS JAN 2 MIDNIGHT</small>
          <b>{countdown || "48 HRS ONLY"}</b>
        </div>
        <div className="launch-offer-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClose}>
            Close
          </button>
          <Link className="btn btn-primary btn-sm launch-offer-cta" href="/payment" onClick={handleClose}>
            Claim ₹{LAUNCH_OFFER_PRICE_INR} Offer ↗
          </Link>
        </div>
      </div>
    </dialog>
  );
}
