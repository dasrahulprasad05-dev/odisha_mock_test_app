import Link from "next/link";
import BrandMark from "@/components/brand-mark";
import ResendVerificationForm from "@/components/resend-verification-form";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status = params.status;

  const statusText =
    status === "invalid"
      ? "That verification link is invalid, expired, or was already used."
      : status === "rate-limited"
        ? "Too many verification attempts. Please wait a little and request a fresh link."
        : status === "error"
          ? "We could not complete email verification right now. Please request a fresh link below."
          : null;

  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card">
        <div className="kicker">EMAIL VERIFICATION</div>
        <h1>Verify your student email</h1>
        <p>
          Students must verify their email address before signing in. If you don&apos;t see the email in your inbox,
          please check your <strong>Spam / Junk</strong> folder before requesting a new link.
        </p>

        {statusText && (
          <div className="app-notice is-alert" role="alert" style={{ marginBottom: 16 }}>
            <span>{statusText}</span>
          </div>
        )}

        <ResendVerificationForm />

        <div className="account-switch">
          Already verified? <Link href="/login">Sign in</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Exam Odia
        </Link>
      </section>
      <footer className="account-safety">
        Clicking your verification email link signs you in automatically and opens the home page.
      </footer>
    </main>
  );
}
