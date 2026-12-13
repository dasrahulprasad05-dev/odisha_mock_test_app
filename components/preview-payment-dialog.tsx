"use client";

import Link from "next/link";
import { useRef } from "react";
import { useLightDismissDialog } from "@/components/confirm-submit-dialog";

export default function PreviewPaymentDialog({
  open,
  chapterTitle,
  answered,
  previewLimit,
  fullTotal,
  isSignedIn,
  onClose,
}: {
  open: boolean;
  chapterTitle: string;
  answered: number;
  previewLimit: number;
  fullTotal: number;
  isSignedIn: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useLightDismissDialog(ref, open, onClose);
  const lockedCount = Math.max(0, fullTotal - previewLimit);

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
      <div className="kicker">PROCEED TO PAYMENT</div>
      <h1 id="preview-payment-title">Unlock the full mock test</h1>
      <p>
        You previewed the first <b>{previewLimit}</b> questions of <b>{chapterTitle}</b> ({answered} selected). Submit,
        score tracking, answer explanations, and {lockedCount > 0 ? `all ${lockedCount} remaining questions` : "the full mock"} (plus Paper 1 &amp; Paper 2) unlock once your pack is activated.
      </p>
      <div className="app-notice" style={{ marginTop: 12, marginBottom: 0 }}>
        <span>
          {isSignedIn
            ? "Scan the UPI QR / copy UPI ID on the Payment page and submit your 12-digit UTR for approval."
            : "Sign in or create your student account, then pay via UPI on the Payment page and submit your 12-digit UTR."}
        </span>
      </div>
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" autoFocus onClick={onClose}>
          Keep viewing Q1–Q{previewLimit}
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
