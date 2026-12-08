import Link from "next/link";
import AuthForm from "@/components/auth-form";

export default function RegisterPage() {
  return (
    <main className="account-page">
      <Link className="english-brand account-brand" href="/">
        <span className="english-brand-icon">o</span>
        <span>
          odisha<span>prep</span>
          <small>STUDY WITH PURPOSE</small>
        </span>
      </Link>
      <section className="account-card">
        <div className="english-kicker">START PRACTICING</div>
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
