import type { Metadata } from "next";
import Link from "next/link";
import BrandMark from "@/components/brand-mark";
import { LATEST_APK_SIZE_LABEL, LATEST_APK_VERSION_NAME } from "@/lib/apk-release";

export const metadata: Metadata = {
  title: "Download Exam Odia Android App (.apk)",
  description:
    "Scan the QR code or download the official Exam Odia Android APK for Odisha Police, OSSC, and OSSSC mock tests.",
};

export default function DownloadAppPage() {
  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card download-card" aria-labelledby="download-app-heading">
        <div className="kicker">ANDROID APP (.APK)</div>
        <h1 id="download-app-heading">Get Exam Odia on Android</h1>
        <p>
          Install the official Exam Odia Android app ({LATEST_APK_SIZE_LABEL}, v{LATEST_APK_VERSION_NAME}) to practice all mock tests with full-screen focus
          and automatic live updates whenever new tests are published.
        </p>

        <div className="download-qr-wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/downloads/exam-odia-apk-qr.png"
            alt="QR code to open and download Exam Odia Android APK"
            width={240}
            height={240}
            fetchPriority="high"
            className="download-qr-img"
          />
          <p className="download-qr-caption">Scan with any phone camera to open this download page</p>
        </div>

        <div className="download-actions">
          <a className="btn btn-primary download-cta" href="/downloads/ExamOdia.apk" download="ExamOdia.apk">
            Download Android App (.apk — {LATEST_APK_SIZE_LABEL})
          </a>
          <a
            className="btn btn-secondary download-cta"
            href="/downloads/exam-odia-apk-qr.png"
            download="ExamOdia-QR.png"
          >
            Save QR Code Image (.png)
          </a>
        </div>

        <section className="download-steps" aria-labelledby="install-steps-heading">
          <h2 id="install-steps-heading">How to install in 3 steps</h2>
          <ol>
            <li>
              Tap <strong>Download Android App (.apk)</strong> above and wait a few seconds for the download to finish
              (if you are updating from an older app and tapping download does not start, open{" "}
              <code>examodia.online/download</code> in Chrome once).
            </li>
            <li>
              Open the downloaded <code>ExamOdia.apk</code> notification (or check Chrome → <strong>Downloads</strong>).
            </li>
            <li>
              If Android asks once for permission, tap <strong>Settings → Allow from this source</strong>, then tap{" "}
              <strong>Install</strong>.
            </li>
          </ol>
        </section>

        <Link className="account-back" href="/">
          ← Back to Exam Odia
        </Link>
      </section>
      <footer className="account-safety">
        Signed release package (<code>com.examodia.mocktest</code>) · Requires Android 6.0 or newer.
      </footer>
    </main>
  );
}
