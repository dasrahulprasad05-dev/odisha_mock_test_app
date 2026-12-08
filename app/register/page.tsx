import Link from "next/link";
import AuthForm from "@/components/auth-form";

export default function RegisterPage() {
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
        <div className="kicker">START PRACTICING</div>
        <h1>Create your student account</h1>
        <p>Sign up to save your test attempts and contact the Odisha Prep administrator through Support.</p>
        <AuthForm mode="register" />
        <div className="account-switch">
          Already registered? <Link href="/login">Sign in</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Odisha Prep
        </Link>
      </section>
      <footer className="account-safety">
        Support messages are visible to Odisha Prep administrators. Don’t send passwords, one-time codes, or sensitive personal information.
      </footer>
    </main>
  );
}
