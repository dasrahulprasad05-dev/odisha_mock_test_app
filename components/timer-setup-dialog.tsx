"use client";

import { useState } from "react";

function TimerSetupDialogBody({
  onClose,
  onStart,
  defaultSeconds,
}: {
  onClose: () => void;
  onStart: (seconds: number) => void;
  defaultSeconds: number;
}) {
  const [seconds, setSeconds] = useState(String(defaultSeconds));
  const parsed = Number(seconds);
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 86400;
  return (
    <div
      className="english-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="english-modal timer-setup-modal" role="dialog" aria-modal="true" aria-labelledby="timer-setup-title">
        <button className="english-modal-x" aria-label="Close" onClick={onClose}>×</button>
        <span className="english-modal-icon">◷</span>
        <div className="english-kicker">MAKE IT YOURS</div>
        <h2 id="timer-setup-title">Set your test time</h2>
        <p>Choose the total time for this chapter test.</p>
        <label className="timer-setup-label">
          Total duration
          <span>
            <input
              type="number"
              min="1"
              max="86400"
              step="1"
              value={seconds}
              onChange={(event) => setSeconds(event.target.value)}
              aria-label="Total test duration in seconds"
            /> seconds
          </span>
        </label>
        <small className="timer-setup-help">1 to 86,400 seconds. You can finish and submit earlier.</small>
        <div className="english-modal-actions">
          <button className="english-secondary" onClick={onClose}>Cancel</button>
          <button className="english-primary" disabled={!valid} onClick={() => onStart(parsed)}>
            Start test <span>↗</span>
          </button>
        </div>
      </section>
    </div>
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
  if (!open) return null;
  return <TimerSetupDialogBody key={defaultSeconds} onClose={onClose} onStart={onStart} defaultSeconds={defaultSeconds} />;
}
