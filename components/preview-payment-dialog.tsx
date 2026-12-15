"use client";

import Link from "next/link";
import { useRef } from "react";
import { useLightDismissDialog } from "@/components/confirm-submit-dialog";

export default function PreviewPaymentDialog({
  open,
  chapterTitle,
  fullTotal,
  isSignedIn,
  onClose,
}: {
  open: boolean;
  chapterTitle: string;
  fullTotal: number;
  isSignedIn: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useLightDismissDialog(ref, open, onClose);

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="preview-payment-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <button type="button" className="dialog-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="dialog-icon">🔒</div>
      <div className="kicker">ALL QUESTIONS LOCKED</div>
      <h1 id="preview-payment-title">All questions are locked</h1>
      <p>
        All <b>{fullTotal}</b> questions in <b>{chapterTitle}</b> are locked. Complete your ₹99 (6 months) payment on the Payment page to unlock all chapter-wise tests, Paper 1, and Paper 2 mocks.
      </p>
      <div className="app-notice" style={{ marginTop: 12, marginBottom: 0 }}>
        <span>
          {isSignedIn
            ? "Pay ₹99 via UPI QR or UPI ID on the Payment page and submit your 12-digit UTR for verification."
            : "Sign in or create your student account, then pay ₹99 via UPI on the Payment page and submit your 12-digit UTR."}
        </span>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" autoFocus onClick={onClose}>
          Close
        </button>
        {isSignedIn ? (
          <Link className="btn btn-primary" href="/payment">
            Proceed to Payment ↗
          </Link>
        ) : (
          <>
            <Link className="btn btn-secondary" href="/register">
              Register
            </Link>
            <Link className="btn btn-primary" href="/login">
              Sign in &amp; Pay ↗
            </Link>
          </>
        )}
      </div>
    </dialog>
  );
}
