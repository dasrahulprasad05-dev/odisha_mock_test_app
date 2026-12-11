import Link from "next/link";
import BrandMark from "@/components/brand-mark";
import ResetPasswordForm from "@/components/reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";

  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card">
        <div className="kicker">NEW PASSWORD</div>
        <h1>Set a new password</h1>
        <p>Choose a new password for your Exam Odia account.</p>
        <ResetPasswordForm token={token} />
        <div className="account-switch">
          Need a fresh link? <Link href="/forgot-password">Request another reset email</Link>
        </div>
        <Link className="account-back" href="/login">
          ← Back to Sign in
        </Link>
      </section>
      <footer className="account-safety">All previous active sessions will be signed out when your password changes.</footer>
    </main>
  );
}
