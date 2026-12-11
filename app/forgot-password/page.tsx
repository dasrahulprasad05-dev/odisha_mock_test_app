import Link from "next/link";
import BrandMark from "@/components/brand-mark";
import ForgotPasswordForm from "@/components/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card">
        <div className="kicker">ACCOUNT RECOVERY</div>
        <h1>Forgot your password?</h1>
        <p>Enter the email address for your Exam Odia account and we will send you a password reset link.</p>
        <ForgotPasswordForm />
        <div className="account-switch">
          Remembered it? <Link href="/login">Back to Sign in</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Exam Odia
        </Link>
      </section>
      <footer className="account-safety">Password reset links expire after 30 minutes for your safety.</footer>
    </main>
  );
}
