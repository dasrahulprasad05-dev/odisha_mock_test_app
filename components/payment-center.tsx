"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import SocialLinks from "@/components/social-links";
import { formatOfferCountdown } from "@/lib/launch-offer";

type PlanInfo = {
  priceInr: number;
  regularPriceInr: number;
  isOfferActive: boolean;
  offerEndsAt: string;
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

declare global {
  interface Window {
    ExamOdiaAndroid?: {
      saveBase64Image?: (base64DataUrl: string, fileName: string) => boolean;
    };
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not encode QR image."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read QR image."));
    reader.readAsDataURL(blob);
  });
}

export default function PaymentCenter() {
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<PlanInfo>({
    priceInr: 99,
    regularPriceInr: 99,
    isOfferActive: false,
    offerEndsAt: "2027-01-03T00:00:00+05:30",
    planDays: 180,
    merchantName: "Exam Odia",
    upiId: "9040786464@axl",
    hasQr: true,
  });
  const [countdown, setCountdown] = useState("");
  const [user, setUser] = useState<PaymentUser | null>(null);
  const [requests, setRequests] = useState<PaymentRequestRow[]>([]);
  const [termsChecked, setTermsChecked] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [email, setEmail] = useState("");
  const [payerName, setPayerName] = useState("");
  const [utr, setUtr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);
  const [qrNotice, setQrNotice] = useState<string | null>(null);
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

  async function downloadQrScanner() {
    if (downloadingQr) return;
    setDownloadingQr(true);
    setQrNotice(null);
    try {
      let response = await fetch("/api/payments/qr?download=1", { cache: "no-store" });
      if (!response.ok) {
        response = await fetch("/payment-qr.png", { cache: "no-store" });
      }
      if (!response.ok) {
        throw new Error("QR download unavailable");
      }
      const blob = await response.blob();

      if (typeof window.ExamOdiaAndroid?.saveBase64Image === "function") {
        const dataUrl = await blobToDataUrl(blob);
        const saved = window.ExamOdiaAndroid.saveBase64Image(dataUrl, "ExamOdia-UPI-QR.png");
        if (saved) {
          setQrNotice("QR saved to your Gallery / Pictures folder. Open PhonePe or GPay -> Scan from Gallery.");
          return;
        }
      }

      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = "ExamOdia-UPI-QR.png";
      anchor.rel = "noopener";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
      setQrNotice("Scanner downloaded (ExamOdia-UPI-QR.png). Check Chrome Downloads or Gallery.");
    } catch {
      window.open("/api/payments/qr", "_blank", "noopener,noreferrer");
      setQrNotice("Opened scanner image — long-press the QR image and tap Save / Download Image.");
    } finally {
      setDownloadingQr(false);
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

  useEffect(() => {
    if (!plan.isOfferActive) return;
    const endMs = Date.parse(plan.offerEndsAt);
    const tick = () => {
      const now = Date.now();
      if (now >= endMs) {
        setCountdown("");
        void reloadState();
        return;
      }
      setCountdown(formatOfferCountdown(now, endMs));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [plan.isOfferActive, plan.offerEndsAt, reloadState]);

  const offerBanner = plan.isOfferActive ? (
    <div className="launch-offer-strip launch-offer-inline" role="status">
      <div className="launch-offer-strip-copy">
        <strong>
          🎉 New Year 50% OFF: <span className="launch-offer-strike">₹{plan.regularPriceInr}</span> → ₹{plan.priceInr}
        </strong>
        <span>48 Hours Only (Jan 1 &amp; Jan 2) · Automatically resets to ₹{plan.regularPriceInr} after Jan 2, 12:00 AM IST</span>
      </div>
      <div className="launch-offer-countdown-pill">
        <small>ENDS IN</small>
        <b>{countdown || "—"}</b>
      </div>
    </div>
  ) : null;

  const pendingReq = requests.find((r) => r.status === "PENDING");
  const bypassTermsGate = Boolean(user?.packActive || pendingReq);

  if (loading) {
    return <div className="panel-card empty-box">Loading payment options…</div>;
  }

  if (!termsAccepted && !bypassTermsGate) {
    return (
      <section
        className="panel-card payment-terms-card odia-text"
        data-no-translate
        aria-labelledby="payment-terms-odia-heading"
      >
        {offerBanner}
        <div className="payment-plan-strip">
          <div>
            <div className="kicker">ନିୟମ ଓ ସର୍ତ୍ତାବଳୀ · ₹{plan.priceInr} / ୬ ମାସ</div>
            <h2 id="payment-terms-odia-heading" className="terms-odia-title">
              ପେମେଣ୍ଟ ପୂର୍ବରୁ ନିୟମ ଓ ସର୍ତ୍ତାବଳୀ ପଢ଼ନ୍ତୁ ଏବଂ ସମ୍ମତି ଦିଅନ୍ତୁ
            </h2>
            <p className="terms-odia-lead">
              <strong>
                ₹{plan.priceInr} (୬ ମାସ / {plan.planDays} ଦିନ) ପେମେଣ୍ଟ ପୃଷ୍ଠା ଖୋଲିବା ପୂର୍ବରୁ ନିମ୍ନଲିଖିତ ସମସ୍ତ ନିୟମକୁ ଭଲ ଭାବରେ ପଢ଼ନ୍ତୁ:
              </strong>
            </p>
          </div>
          <div className="payment-price-badge">
            <b>₹{plan.priceInr}</b>
            <span>୬ ମାସ ({plan.planDays}d)</span>
          </div>
        </div>

        <ol className="terms-odia-list">
          <li>
            <strong>
              କଠୋର ଚେତାବନୀ — ଡୁପ୍ଲିକେଟ୍ UPI ID / UTR ବା ଇମେଲ୍ ମନା: ଆପଣ ପୂର୍ବରୁ ବ୍ୟବହାର କରିସାରିଥିବା ସେହି ଏକା UPI ID, UTR ନମ୍ବର କିମ୍ବା ଇମେଲ୍ ପୁନର୍ବାର ବ୍ୟବହାର କରନ୍ତୁ ନାହିଁ। ଯଦି କେହି ଏପରି ଡୁପ୍ଲିକେଟ୍ ବା ନକଲି ତଥ୍ୟ ଦେଇ ଧରାପଡ଼ନ୍ତି, ତେବେ ଆପଣଙ୍କ ଆକାଉଣ୍ଟ ସବୁଦିନ ପାଇଁ (Permanently) ବ୍ଲକ୍ କରାଯିବ।
            </strong>
          </li>
          <li>
            <strong>
              ଥରେ ପେମେଣ୍ଟ ହୋଇଗଲେ ଫେରସ୍ତ (Refund) ହେବ ନାହିଁ: ଥରେ ₹{plan.priceInr} ପେମେଣ୍ଟ ସମ୍ପୂର୍ଣ୍ଣ ହୋଇଗଲେ, ତାହା କୌଣସି ପରିସ୍ଥିତିରେ ଫେରସ୍ତ (Reversible / Refund) ହେବ ନାହିଁ। ପେମେଣ୍ଟ କରିବା ପୂର୍ବରୁ ରାଶି ଓ ବିବରଣୀ ସଠିକ୍ ଭାବେ ଯାଞ୍ଚ କରନ୍ତୁ।
            </strong>
          </li>
          <li>
            <strong>
              ଶୃଙ୍ଖଳା ବଜାୟ ରଖନ୍ତୁ: ଆପ୍ ଭିତରେ ସଚ୍ଚୋଟତା ଓ ଶୃଙ୍ଖଳା ବଜାୟ ରଖନ୍ତୁ। କୌଣସି ଅଶୋଭନୀୟ ଆଚରଣ, ପ୍ରଶ୍ନପତ୍ରର ଅପବ୍ୟବହାର କିମ୍ବା ଅନ୍ୟ ଛାତ୍ରଛାତ୍ରୀଙ୍କୁ ବିଭ୍ରାନ୍ତ କଲେ ଆକାଉଣ୍ଟ ତୁରନ୍ତ ବନ୍ଦ କରାଯିବ।
            </strong>
          </li>
          <li>
            <strong>
              ଗୋଟିଏ ପେମେଣ୍ଟ — ଗୋଟିଏ ଛାତ୍ର ଆକାଉଣ୍ଟ: ₹{plan.priceInr} ପ୍ୟାକ୍ କେବଳ ଗୋଟିଏ ପଞ୍ଜୀକୃତ ଛାତ୍ର ଇମେଲ୍ ପାଇଁ ଲାଗୁ ହେବ। ନିଜର ଆକାଉଣ୍ଟ ପାସୱାର୍ଡ ଅନ୍ୟ କାହା ସହିତ ସେୟାର କରନ୍ତୁ ନାହିଁ।
            </strong>
          </li>
          <li>
            <strong>
              ସଠିକ୍ ୧୨-ଅଙ୍କ UTR ନମ୍ବର ପ୍ରଦାନ କରନ୍ତୁ: ପେମେଣ୍ଟ କରିବା ପରେ PhonePe / GPay / Paytm ରସିଦରୁ ସଠିକ୍ ୧୨-ଅଙ୍କ UTR ନମ୍ବର ଏବଂ ନିଜର ପଞ୍ଜୀକୃତ ଇମେଲ୍ ଠିକଣା ଦିଅନ୍ତୁ। ଭୁଲ୍ UTR ଦେଲେ ଆକ୍ଟିଭେସନ୍ ହେବ ନାହିଁ।
            </strong>
          </li>
          <li>
            <strong>
              ୬ ମାସ ସମ୍ପୂର୍ଣ୍ଣ ମକ୍ ଟେଷ୍ଟ୍ ଆକ୍ସେସ୍: ଆଡମିନ୍ ଯାଞ୍ଚ ପରେ ଆପଣ ୬ ମାସ ({plan.planDays} ଦିନ) ପାଇଁ ସମସ୍ତ ଅଧ୍ୟାୟ-ୱାରି (Reasoning, English, Odia, Math, Computer, GK, Physics, Computer (Communication Constable)) ଏବଂ Paper 1 + Paper 2 ମକ୍ ଟେଷ୍ଟ୍ ଦେଇପାରିବେ।
            </strong>
          </li>
          <li>
            <strong>
              ଟେକ୍ନିକାଲ୍ ସହାୟତା: କୌଣସି ଟେକ୍ନିକାଲ୍ ସମସ୍ୟା, ପେମେଣ୍ଟ କିମ୍ବା ଆକାଉଣ୍ଟ ସମ୍ବନ୍ଧୀୟ ସହାୟତା ପାଇଁ ଆପ୍ ଭିତରେ ଥିବା ସପୋର୍ଟ (Support) ସେକ୍ସନ୍ କିମ୍ବା ଆମ Instagram ରେ ମେସେଜ୍ କରନ୍ତୁ।
            </strong>
          </li>
        </ol>

        <label className="terms-accept-row" htmlFor="accept-payment-terms">
          <input
            id="accept-payment-terms"
            type="checkbox"
            checked={termsChecked}
            onChange={(event) => setTermsChecked(event.target.checked)}
          />
          <span>
            <strong>
              ମୁଁ ଉପରୋକ୍ତ ସମସ୍ତ ନିୟମ ଓ ସର୍ତ୍ତାବଳୀ ପଢ଼ିଛି, ଶୃଙ୍ଖଳା ବଜାୟ ରଖିବି ଏବଂ ଡୁପ୍ଲିକେଟ୍ UPI/UTR ବା ଇମେଲ୍ ବ୍ୟବହାର କରିବି ନାହିଁ ବୋଲି ସମ୍ମତି ଦେଉଛି।
            </strong>
          </span>
        </label>

        <div className="terms-actions-row">
          <button
            type="button"
            className="btn btn-primary payment-terms-btn"
            disabled={!termsChecked}
            onClick={() => setTermsAccepted(true)}
          >
            ସମ୍ମତି ଦିଅନ୍ତୁ ଓ ₹{plan.priceInr} ପେମେଣ୍ଟ ଖୋଲନ୍ତୁ ↗
          </button>
          <Link className="btn btn-secondary" href="/support">
            Support ରେ ମେସେଜ୍ କରନ୍ତୁ
          </Link>
        </div>
        <div style={{ marginTop: 14 }}>
          <SocialLinks compact />
        </div>
      </section>
    );
  }

  return (
    <div className="payment-grid">
      <section className="panel-card payment-scanner-card" aria-labelledby="payment-methods-heading">
        {offerBanner}
        <div className="payment-plan-strip">
          <div>
            <div className="kicker">ALL-ACCESS MOCK TEST PACK</div>
            <h2 id="payment-methods-heading">
              Pay ₹{plan.priceInr} for 6 Months ({plan.planDays} Days)
            </h2>
            <p>Unlocks all 8 chapter-wise subjects + Paper 1 &amp; Paper 2 full mocks (37,900 verified MCQs) after admin approval.</p>
          </div>
          <div className="payment-price-badge">
            <b>₹{plan.priceInr}</b>
            <span>6 Months</span>
          </div>
        </div>

        <div className="payment-qr-stage">
          {plan.hasQr ? (
            <div className="payment-qr-frame">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/payments/qr"
                alt={`PhonePe UPI QR scanner to pay ₹${plan.priceInr} to ${plan.merchantName}`}
                width={260}
                height={368}
                fetchPriority="high"
                className="payment-qr-card-img"
              />
            </div>
          ) : (
            <div className="app-notice is-alert" role="status" style={{ marginBottom: 0 }}>
              <span>Payment scanner is not available yet. Contact Support for assistance.</span>
            </div>
          )}

          {plan.upiId && (
            <div className="payment-upi-row">
              <div>
                <small>UPI ID ({plan.merchantName})</small>
                <code>{plan.upiId}</code>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyUpiId()}>
                {copied ? "Copied ✓" : "Copy UPI ID"}
              </button>
            </div>
          )}
        </div>

        <div className="payment-methods-box">
          <h3>3 Ways to Pay ₹{plan.priceInr} (₹0 Extra Fee)</h3>
          <ol className="payment-methods-list">
            <li>
              <strong>Scan with another phone:</strong> Open PhonePe, GPay, Paytm, or BHIM on another phone and scan the QR code above for ₹{plan.priceInr}.
            </li>
            <li>
              <strong>Copy UPI ID and pay:</strong> Tap <em>Copy UPI ID</em> above (<code>{plan.upiId}</code>), open your UPI app → <em>To UPI ID</em>, paste it, and pay ₹{plan.priceInr}.
            </li>
            <li>
              <strong>Download scanner and pay from gallery:</strong> Tap Download below, open your UPI app → <em>Scan from Gallery</em>, select the downloaded QR, and pay ₹{plan.priceInr}.
            </li>
          </ol>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {plan.hasQr && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={downloadingQr}
                onClick={() => void downloadQrScanner()}
              >
                {downloadingQr ? "Saving QR..." : "⬇ Download Scanner (.png)"}
              </button>
            )}
            {plan.hasQr && (
              <a
                className="btn btn-ghost btn-sm"
                href="/api/payments/qr"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open QR Fullscreen
              </a>
            )}
            {!bypassTermsGate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTermsAccepted(false)}>
                View Odia Terms
              </button>
            )}
          </div>
          {qrNotice && (
            <p className="field-hint" style={{ marginTop: 8, color: "var(--accent)", fontWeight: 600 }}>
              {qrNotice}
            </p>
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
                Sign in or create your student account before submitting your UTR so your 6-month pack activates automatically on approval.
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
              <b>pending admin approval</b>. All mock tests remain locked until an administrator approves your payment — please do not pay again.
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
