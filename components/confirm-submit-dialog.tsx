"use client";

import { useEffect, useRef } from "react";

export function useLightDismissDialog(
  ref: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        dialog.setAttribute("open", "");
      }
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, ref]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    // Fallback for browsers without native <dialog closedby="any">
    let cleanupFallback: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
    };
  }, [onClose, ref]);
}

export default function ConfirmSubmitDialog({
  open,
  answered,
  total,
  markedCount,
  markedUnansweredCount,
  working,
  onClose,
  onConfirm,
}: {
  open: boolean;
  answered: number;
  total: number;
  markedCount?: number;
  markedUnansweredCount?: number;
  working: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useLightDismissDialog(ref, open, onClose);
  const unanswered = Math.max(0, total - answered);

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="confirm-submit-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <button type="button" className="dialog-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="dialog-icon">✓</div>
      <div className="kicker">CHECK YOUR TEST</div>
      <h1 id="confirm-submit-title">Submit your answers?</h1>
      <p>
        You have answered <b>{answered}</b> of {total} questions
        {typeof markedCount === "number" && markedCount > 0 ? ` and marked ${markedCount} for review` : ""}.
      </p>
      {typeof markedUnansweredCount === "number" && markedUnansweredCount > 0 && (
        <div className="app-notice is-alert" style={{ marginTop: 12, marginBottom: 0 }}>
          <span>
            {markedUnansweredCount} Marked for Review question{markedUnansweredCount > 1 ? "s have" : " has"} no option selected and will be counted as unattempted (0 marks).
          </span>
        </div>
      )}
      {unanswered > 0 && (
        <div className="app-notice is-alert" style={{ marginTop: 12, marginBottom: 0 }}>
          <span>{unanswered} questions remain unanswered. You can submit now or keep practicing.</span>
        </div>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" autoFocus onClick={onClose}>
          Keep practicing
        </button>
        <button type="button" className="btn btn-primary" disabled={working} onClick={onConfirm}>
          {working ? "Checking…" : "Submit test ↗"}
        </button>
      </div>
    </dialog>
  );
}
