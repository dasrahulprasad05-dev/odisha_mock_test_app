import Link from "next/link";
import AuthForm from "@/components/auth-form";
import BrandMark from "@/components/brand-mark";

export default function LoginPage() {
  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card">
        <div className="kicker">WELCOME BACK</div>
        <h1>Sign in to Exam Odia</h1>
        <p>Sign in with your email and password. Administrators can click Admin login below.</p>
        <AuthForm mode="login" />
        <div className="account-switch">
          New to Exam Odia? <Link href="/register">Create a student account</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Exam Odia
        </Link>
      </section>
      <footer className="account-safety">Never share your password or authenticator code with anyone.</footer>
    </main>
  );
}
