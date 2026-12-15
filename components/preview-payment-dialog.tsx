"use client";

import Link from "next/link";
import { useRef } from "react";
import { useLightDismissDialog } from "@/components/confirm-submit-dialog";

export default function PreviewPaymentDialog({
  open,
  chapterTitle,
  answered = 0,
  previewLimit = 0,
  fullTotal,
  isSignedIn,
  onClose,
}: {
  open: boolean;
  chapterTitle: string;
  answered?: number;
  previewLimit?: number;
  fullTotal: number;
  isSignedIn: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useLightDismissDialog(ref, open, onClose);
  const hasPreview = previewLimit > 0;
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
      <div className="kicker">{hasPreview ? "PROCEED TO PAYMENT" : "ALL QUESTIONS LOCKED"}</div>
      <h1 id="preview-payment-title">
        {hasPreview ? "Unlock the full mock test" : "All questions are locked"}
      </h1>
      <p>
        {hasPreview ? (
          <>
            You previewed Q1–Q<b>{previewLimit}</b> of <b>{chapterTitle}</b> ({answered} answered). Test submission and{" "}
            {lockedCount > 0 ? `all ${lockedCount} remaining questions (Q${previewLimit + 1}–Q${fullTotal})` : "the full mock"}{" "}
            plus Paper 1 &amp; Paper 2 are locked until your ₹99 (6 months) pack is activated.
          </>
        ) : (
          <>
            All <b>{fullTotal}</b> questions in <b>{chapterTitle}</b> are locked. Complete your ₹99 (6 months) payment on the Payment page to unlock all chapter-wise tests, Paper 1, and Paper 2 mocks.
          </>
        )}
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
          {hasPreview ? `Keep viewing Q1–Q${previewLimit}` : "Close"}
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
