"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type PlanInfo = {
  priceInr: number;
  planDays: number;
  merchantName: string;
  upiId: string;
  hasQr: boolean;
};

type PaymentRequestRow = {
  id: string;
  payerName: string;
  transactionRef: string;
  amountInr: number;
  planDays: number;
  note: string | null;
  status: "PENDING" | "APPROVED" | "DECLINED";
  createdAt: string;
  reviewedAt: string | null;
};

type PaymentUser = {
  id: string;
  email: string;
  displayName: string;
  role: "STUDENT" | "ADMIN";
  packActive: boolean;
};

type FeedbackState =
  | { tone: "green"; text: string }
  | { tone: "red"; text: string }
  | null;

export default function PaymentCenter() {
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<PlanInfo>({
    priceInr: 99,
    planDays: 180,
    merchantName: "Exam Odia",
    upiId: "",
    hasQr: false,
  });
  const [user, setUser] = useState<PaymentUser | null>(null);
  const [requests, setRequests] = useState<PaymentRequestRow[]>([]);
  const [email, setEmail] = useState("");
  const [payerName, setPayerName] = useState("");
  const [utr, setUtr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  const applyLoadedState = useCallback(
    (data: { plan?: PlanInfo; user?: PaymentUser | null; requests?: PaymentRequestRow[] }) => {
      if (data.plan) setPlan(data.plan);
      setUser(data.user ?? null);
      setRequests(data.requests ?? []);
      if (data.user) {
        setEmail((prev) => prev || data.user!.email);
        setPayerName((prev) => prev || data.user!.displayName);
      }
    },
    [],
  );

  const reloadState = useCallback(async () => {
    const response = await fetch("/api/payments", { cache: "no-store" });
    const data = (await response.json()) as {
      plan?: PlanInfo;
      user?: PaymentUser | null;
      requests?: PaymentRequestRow[];
    };
    applyLoadedState(data);
  }, [applyLoadedState]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payments", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { plan?: PlanInfo; user?: PaymentUser | null; requests?: PaymentRequestRow[] }) => {
        if (!cancelled) applyLoadedState(data);
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({ tone: "red", text: "Payment details could not be loaded. Refresh and try again." });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [applyLoadedState]);

  async function copyUpiId() {
    if (!plan.upiId) return;
    try {
      await navigator.clipboard.writeText(plan.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback({ tone: "red", text: `Copy failed — manually copy UPI ID: ${plan.upiId}` });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          payerName,
          transactionRef: utr,
        }),
      });
      const data = (await response.json()) as {
        status?: "green" | "red";
        message?: string;
        error?: string;
      };
      if (!response.ok || data.status === "red") {
        setFeedback({
          tone: "red",
          text: data.error ?? "Duplicate or invalid UTR / email. Check your receipt and try again.",
        });
        return;
      }
      setFeedback({
        tone: "green",
        text: data.message ?? "UTR verified as unique and submitted for admin approval.",
      });
      setUtr("");
      await reloadState();
    } catch {
      setFeedback({ tone: "red", text: "Could not verify UTR right now. Check your internet and retry." });
    } finally {
      setSubmitting(false);
    }
  }

  const pendingReq = requests.find((r) => r.status === "PENDING");

  if (loading) {
    return <div className="panel-card empty-box">Loading payment options…</div>;
  }

  return (
    <div className="payment-grid">
      <section className="panel-card payment-scanner-card" aria-labelledby="payment-methods-heading">
        <div className="payment-plan-strip">
          <div>
            <div className="kicker">ALL-ACCESS MOCK TEST PACK</div>
            <h2 id="payment-methods-heading">
              Pay ₹{plan.priceInr} for {Math.round(plan.planDays / 30)} Months ({plan.planDays} Days)
            </h2>
            <p>Unlocks all 7 chapter-wise subjects (22,800+ MCQs), answer review &amp; Paper 1 + Paper 2 full mocks.</p>
          </div>
          <div className="payment-price-badge">
            <b>₹{plan.priceInr}</b>
            <span>{plan.planDays} days</span>
          </div>
        </div>

        <div className="payment-qr-stage">
          {plan.hasQr ? (
            <div className="payment-qr-frame">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/payments/qr"
                alt={`UPI QR scanner to pay ₹${plan.priceInr} to ${plan.merchantName}`}
                width={220}
                height={220}
                fetchPriority="high"
                className="download-qr-img"
              />
            </div>
          ) : (
            <div className="app-notice is-alert" role="status" style={{ marginBottom: 0 }}>
              <span>
                Merchant UPI scanner is not configured yet. Admin: set <code>PAYMENT_UPI_ID</code> in <code>.env</code> or add{" "}
                <code>public/payment-qr.png</code>.
              </span>
            </div>
          )}

          {plan.upiId && (
            <div className="payment-upi-row">
              <div>
                <small>Merchant UPI ID</small>
                <code>{plan.upiId}</code>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyUpiId()}>
                {copied ? "Copied ✓" : "Copy UPI ID"}
              </button>
            </div>
          )}
        </div>

        <div className="payment-methods-box">
          <h3>3 Ways to Pay (₹0 Extra Fee)</h3>
          <ol className="payment-methods-list">
            <li>
              <strong>Scan with another phone:</strong> Open PhonePe, GPay, Paytm, or BHIM on a second phone and scan the QR code above for ₹{plan.priceInr}.
            </li>
            <li>
              <strong>Copy UPI ID and pay:</strong> Tap <em>Copy UPI ID</em> above, open your UPI app → <em>To UPI ID</em>, paste it, and pay ₹{plan.priceInr}.
            </li>
            <li>
              <strong>Download scanner and pay from gallery:</strong> Save the QR image below, open your UPI app → <em>Scan from Gallery</em>, select it, and pay ₹{plan.priceInr}.
            </li>
          </ol>
          {plan.hasQr && (
            <a className="btn btn-secondary btn-sm payment-download-btn" href="/api/payments/qr?download=1" download="ExamOdia-UPI-QR.png">
              ⬇ Download Scanner Image (.png)
            </a>
          )}
        </div>
      </section>

      <section className="panel-card payment-verify-card" aria-labelledby="utr-verify-heading">
        <div className="kicker">INSTANT DUPLICATE CHECK</div>
        <h2 id="utr-verify-heading">Submit Email &amp; UTR Number</h2>
        <p>
          After paying ₹{plan.priceInr}, enter your registered email and 12-digit UTR / reference number. Our database
          checks both to ensure zero duplicate claims.
        </p>

        {feedback && (
          <div
            className={`app-notice ${feedback.tone === "green" ? "is-good" : "is-alert"}`}
            role="status"
            aria-live="polite"
            style={{ marginTop: 12 }}
          >
            <span>
              <strong>{feedback.tone === "green" ? "✓ Verified & Saved: " : "✕ Blocked: "}</strong>
              {feedback.text}
            </span>
          </div>
        )}

        {!user ? (
          <div className="app-notice is-alert" style={{ marginTop: 14 }}>
            <div>
              <b>Sign in first to link payment to your account</b>
              <p style={{ margin: "4px 0 0" }}>
                Sign in or create your student account before submitting your UTR so your pack activates automatically on approval.
              </p>
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <Link className="btn btn-primary btn-sm" href="/login">
                  Sign in ↗
                </Link>
                <Link className="btn btn-secondary btn-sm" href="/register">
                  Create Account
                </Link>
              </div>
            </div>
          </div>
        ) : user.role === "ADMIN" ? (
          <div className="app-notice" style={{ marginTop: 14 }}>
            <span>
              You are signed in as Administrator. Review student UTR submissions in <Link href="/admin">Admin → Payments</Link>.
            </span>
          </div>
        ) : user.packActive ? (
          <div className="app-notice is-good" style={{ marginTop: 14 }}>
            <span>✓ Your 6-month pack is already active for {user.email}. No new payment needed!</span>
          </div>
        ) : pendingReq ? (
          <div className="app-notice is-good" style={{ marginTop: 14 }}>
            <span>
              ✓ Payment claim submitted! UTR <code>{pendingReq.transactionRef}</code> (₹{pendingReq.amountInr}) is{" "}
              <b>pending admin approval</b>. Please do not pay again.
            </span>
          </div>
        ) : (
          <form className="payment-form" action="/api/payments" method="POST" onSubmit={handleSubmit}>
            <div className="payment-field">
              <label htmlFor="payment-email">
                Registered Email <span aria-hidden="true">*</span>
              </label>
              <input
                id="payment-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-describedby="payment-email-help"
              />
              <small id="payment-email-help">Must match your signed-in account ({user.email}).</small>
            </div>

            <div className="payment-field">
              <label htmlFor="payment-utr">
                12-Digit UTR / UPI Reference Number <span aria-hidden="true">*</span>
              </label>
              <input
                id="payment-utr"
                name="transactionRef"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                enterKeyHint="next"
                required
                minLength={12}
                maxLength={24}
                placeholder="e.g. 432198765432"
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                aria-describedby="payment-utr-help"
              />
              <small id="payment-utr-help">
                Checked against the database for duplicates (shows green if unique, red if reused).
              </small>
            </div>

            <div className="payment-field">
              <label htmlFor="payment-payer">
                Payer Name (shown in UPI app) <span aria-hidden="true">*</span>
              </label>
              <input
                id="payment-payer"
                name="payerName"
                type="text"
                autoComplete="name"
                enterKeyHint="done"
                required
                minLength={2}
                maxLength={80}
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
              />
            </div>

            <button className="btn btn-primary payment-submit-btn" type="submit" disabled={submitting}>
              {submitting ? "Checking duplicate UTR…" : `Verify & Submit ₹${plan.priceInr} Payment ↗`}
            </button>
          </form>
        )}

        {requests.length > 0 && (
          <div className="payment-history">
            <h3>Your Submitted Payment Claims</h3>
            {requests.map((req) => (
              <div className="payment-history-row" key={req.id}>
                <div>
                  <b>UTR: {req.transactionRef}</b>
                  <small>
                    {req.payerName} · ₹{req.amountInr} ({req.planDays}d) · {new Date(req.createdAt).toLocaleString()}
                  </small>
                </div>
                <span
                  className={`status-pill ${
                    req.status === "APPROVED" ? "is-active" : req.status === "PENDING" ? "is-inactive" : ""
                  }`}
                >
                  {req.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
