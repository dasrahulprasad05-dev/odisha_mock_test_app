"use client";

import { useEffect, useRef, useState } from "react";

const PRESETS = [
  { label: "15 min", seconds: 900 },
  { label: "30 min", seconds: 1800 },
  { label: "60 min", seconds: 3600 },
  { label: "90 min", seconds: 5400 },
  { label: "120 min", seconds: 7200 },
  { label: "225 min", seconds: 13500 },
];

function TimerDialogInner({
  open,
  onClose,
  onStart,
  defaultSeconds,
}: {
  open: boolean;
  onClose: () => void;
  onStart: (seconds: number) => void;
  defaultSeconds: number;
}) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const [seconds, setSeconds] = useState(String(defaultSeconds));
  const parsed = Number(seconds);
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 86400;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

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
  }, [onClose]);

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby="timer-setup-title"
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <button type="button" className="dialog-close" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="dialog-icon">◷</div>
      <div className="kicker">CONFIGURE TIMER</div>
      <h1 id="timer-setup-title">Set your test duration</h1>
      <p>Pick a quick preset or enter custom seconds (1 to 86,400).</p>

      <div className="preset-row" role="group" aria-label="Quick time presets">
        {PRESETS.map((preset) => (
          <button
            key={preset.seconds}
            type="button"
            className={`preset-chip ${parsed === preset.seconds ? "is-selected" : ""}`}
            onClick={() => setSeconds(String(preset.seconds))}
          >
            {preset.label}
          </button>
        ))}
      </div>

      <label className="timer-field">
        Duration in seconds
        <input
          type="number"
          min="1"
          max="86400"
          step="1"
          value={seconds}
          onChange={(event) => setSeconds(event.target.value)}
          aria-label="Total test duration in seconds"
        />
      </label>
      <small style={{ color: "var(--ink-soft)", fontSize: 12 }}>
        {valid ? `Equals ${Math.floor(parsed / 60)} min ${parsed % 60} sec` : "Enter a whole number between 1 and 86,400."}
      </small>

      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" autoFocus disabled={!valid} onClick={() => onStart(parsed)}>
          Start test ↗
        </button>
      </div>
    </dialog>
  );
}

export default function TimerSetupDialog({
  open,
  onClose,
  onStart,
  defaultSeconds = 13500,
}: {
  open: boolean;
  onClose: () => void;
  onStart: (seconds: number) => void;
  defaultSeconds?: number;
}) {
  return (
    <TimerDialogInner
      key={`${defaultSeconds}-${open ? "open" : "closed"}`}
      open={open}
      onClose={onClose}
      onStart={onStart}
      defaultSeconds={defaultSeconds}
    />
  );
}
