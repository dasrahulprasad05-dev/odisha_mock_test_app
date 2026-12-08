import Link from "next/link";
import AuthForm from "@/components/auth-form";

export default function LoginPage() {
  return (
    <main className="account-page">
      <Link className="app-brand" href="/" style={{ marginBottom: 18 }}>
        <span className="app-brand-icon">o</span>
        <span className="app-brand-text">
          <span className="app-brand-title">
            odisha<span>prep</span>
          </span>
          <span className="app-brand-sub">STUDY WITH PURPOSE</span>
        </span>
      </Link>
      <section className="account-card">
        <div className="kicker">WELCOME BACK</div>
        <h1>Sign in to Odisha Prep</h1>
        <p>Student accounts use email and password. Administrators also enter an authenticator code.</p>
        <AuthForm mode="login" />
        <div className="account-switch">
          New to Odisha Prep? <Link href="/register">Create a student account</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Odisha Prep
        </Link>
      </section>
      <footer className="account-safety">Never share your password or authenticator code with anyone.</footer>
    </main>
  );
}
