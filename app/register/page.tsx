import Link from "next/link";
import AuthForm from "@/components/auth-form";
import BrandMark from "@/components/brand-mark";

export default function RegisterPage() {
  return (
    <main className="account-page">
      <BrandMark style={{ marginBottom: 18 }} />
      <section className="account-card">
        <div className="kicker">START PRACTICING</div>
        <h1>Create your student account</h1>
        <p>Sign up to save your test attempts and contact the Exam Odia administrator through Support.</p>
        <AuthForm mode="register" />
        <div className="account-switch">
          Already registered? <Link href="/login">Sign in</Link>
        </div>
        <Link className="account-back" href="/">
          ← Back to Exam Odia
        </Link>
      </section>
      <footer className="account-safety">
        Support messages are visible to Exam Odia administrators. Don’t send passwords, one-time codes, or sensitive personal information.
      </footer>
    </main>
  );
}
