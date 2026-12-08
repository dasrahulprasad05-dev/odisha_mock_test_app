# Odisha Prep

Odisha Prep is a mock-test platform for Odisha Police, OSSC, and OSSSC exam preparation.

## Current stage

Odisha Prep runs end-to-end against PostgreSQL for student/admin authentication, MFA, support conversations, pack access grants, question banks (Reasoning, English, Math, and Odia), incremental answer autosave, server-side grading, and saved attempt history. Reasoning figure crops are stored in `QuestionAsset.data` in PostgreSQL during seeding so authenticated asset delivery works in both local and serverless deployments without committing `private-data/` to Git.

## Launch checklist (PostgreSQL + Seed + Publish)

1. Configure `.env` (locally) or host environment variables (`DATABASE_URL`, `AUTH_SECRET`, `APP_URL`).
2. Run `npm install`, `npm run db:generate`, and `npm run db:migrate:deploy`.
3. Seed all four question banks into PostgreSQL:
   - `npm run db:seed:all` (seeds as `DRAFT`, preserving any already `PUBLISHED` tests), or pass `--publish` to each script (`tsx tools/seed_reasoning_import.ts --publish`, etc.).
   - Individual seed commands: `npm run db:seed:reasoning`, `npm run db:seed:english`, `npm run db:seed:math`, `npm run db:seed:odia`.
4. Create the initial administrator with `npm run db:create-admin`, add the printed TOTP URI to an authenticator app, sign in at `/login`, and publish reviewed tests in `/admin` → **Tests & publishing**.

The current pack model is one grant per student that unlocks every published test for an admin-selected time window. Students can self-register in the planned flow. There is no online payment processing. The future request flow will ask for a payer name and transaction reference through a private conversation; it must not request bank/card credentials or one-time codes.

## Run locally

1. Install Node.js 24.11+ and Docker Desktop (or PostgreSQL 15+).
2. Copy `.env.example` to `.env`; set a random `POSTGRES_PASSWORD`, use the same value in `DATABASE_URL`, and set a unique random `AUTH_SECRET` of at least 32 characters.
3. Run `docker compose up -d database` to start a local database bound to this computer only.
4. Run `npm install`, `npm run db:generate`, and `npm run db:migrate`.
5. Create the initial administrator from a local terminal. Set `ADMIN_EMAIL`, `ADMIN_DISPLAY_NAME`, and a unique `ADMIN_PASSWORD` of at least 16 characters in the terminal environment, then run `npm run db:create-admin`. Save the printed authenticator setup URI privately and add it to an authenticator app. The command is one-time and there is no public admin registration.
6. Run `npm run dev` and open `http://localhost:3000`. Student registration is at `/register`, sign-in is at `/login`, the support inbox is at `/support`, and the protected admin workspace is at `/admin`.

Students sign up with a display name, email, and password of at least 12 characters. Sign-in uses database-backed sessions whose random tokens are stored only as hashes; passwords use scrypt. Admin sign-in additionally requires a time-based authenticator code, which cannot be reused, and access changes require an MFA-authenticated session from the last 10 minutes. Student/admin role checks run in the server handlers. Support is a plain-text, admin-visible conversation; students are told not to share passwords, one-time codes, or sensitive personal information. Sign-up email verification and password recovery are not configured because no email provider is connected.

## Security notes

- Never rely on browser-only role checks. Enforce student/admin access on the server in every protected handler.
- Keep answer keys server-side; do not send correctness fields to the student before grading.
- Create the initial admin only through the one-time local setup command; require MFA before production use.
- Use private storage for uploaded PDFs, protect secrets in the host's secret manager, and enable database backups before launch.
- Shared rankings should use student-selected display names and be opt-in. Do not show emails or private support messages.
- The page Content Security Policy uses a fresh per-request nonce. Production also sends HSTS; serve the production site over HTTPS.

See [PROJECT_PLAN.md](./PROJECT_PLAN.md) for the agreed product plan and remaining choices.

## Stage a reasoning PDF

PDF-derived questions and image crops go into ignored, private local staging under `private-data/`. They are imported as **draft** tests and must be reviewed before an admin publishes them.

```powershell
python -m pip install --target .deps -r tools/requirements-pdf.txt
python tools/extract_reasoning_book.py "D:\path\to\reasoning-book.pdf"
```

The current extraction creates 100 questions per chapter, using available source questions first and adding clearly marked original questions to fill chapters with fewer than 100. Answer keys become correct-option flags in the import data. Source diagram crops are kept outside the public web root; each asset has a private storage key for a later entitlement-checked image route.

Once PostgreSQL is available and `.env` is configured, generate/migrate the schema and load the staged bank:

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run db:seed:reasoning
```

## Stage the supplied English chapters

The English importer reads the supplied chapter PDFs (1, 2, 3, 4, 6 and 7) from `D:\ENGLISH OUSSSC`, checks that each 300-question chapter has four options, matches all answers to both the key and detailed explanation, and rejects duplicate multiple-choice items. It stages PDF explanations and target phrases for answer review. Source question text and images remain local and are not pushed to a public repository.

The Odia importer reads the three supplied editable Word chapters from a local source directory. It checks for 300 questions per chapter, A–D options, detailed answer keys, and agreement with any compact answer index. Keep the generated bank private; it is not committed to Git.

```powershell
python tools/extract_odia_questions.py --source-dir "D:\KAUSHUK MOHANTY MATH APTITUDE"
```

To stage the extracted Odia bank in the database, configure `DATABASE_URL`, apply the Prisma migration, then run `npm run db:seed:odia`. The importer creates draft tests so an administrator can review and publish them. The local Odia practice preview shows answer colors and the source explanation after submission.

```powershell
python tools/extract_english_questions.py
npm run db:seed:english
```

The English preview also grades on the server, shows the correct option in green and a wrong selection in red, and displays the PDF clue after submission. Preview scores stay in browser storage until database-backed attempts are connected.

## Scaling target: 100 concurrent students

The current preview is not a production deployment and has not been load-tested. Before inviting students, complete authentication and access checks, store tests and attempts in PostgreSQL, add a pooled database connection string, and persist an attempt before returning its result. Keep question extraction out of request handlers. Cache read-only chapter catalogs; rate-limit sign-in and submission; monitor request latency, errors, database connections, and backup status. Run a staged load test with 100 simulated concurrent test takers before announcing a live exam. No hosting platform can promise zero delay or errors without a measured workload and a tested recovery plan.

For a small public beta, deploy the Next.js app on Vercel and use a managed PostgreSQL provider with connection pooling, such as Neon. Keep production secrets in the host's environment settings. The current APIs intentionally return `503` in production until server-side access controls are implemented, and the ignored `private-data/` bank will not be present in a Git deployment. Deploying the current preview would therefore not provide working student tests.
