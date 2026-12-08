# Odisha Prep — Architecture and Build Plan

## Product goal

A free-to-use mock-test platform for Odisha exam preparation, starting with Odisha Police and exams conducted by OSSC and OSSSC. Students can take chapter-wise, full-length, and most-expected tests, review results, and track their progress. An administrator can manage tests and student access windows. There is no online payment integration in the first version.

## Proposed stack

- **Web app and server:** Next.js (TypeScript, App Router). One codebase for the student/admin interface and server-side API routes.
- **Database:** PostgreSQL, accessed through Prisma ORM.
- **Authentication:** Database-backed opaque sessions, scrypt password hashes, server-side student/admin roles, and authenticator-based MFA for administrators. Email verification and password recovery require an email provider and remain deployment prerequisites.
- **Background work:** A small job worker for PDF parsing and other tasks that should not block web requests.
- **PDF storage:** Private object storage (such as an S3-compatible service); never expose uploaded source PDFs as public files.
- **Deployment:** A managed application host and managed PostgreSQL with automated backups, TLS, secret storage, and separate development/production environments.

This keeps the first version manageable while leaving room to split the worker or API into separate services if traffic grows.

## Main areas

### Student

- Sign up, verify email, sign in, and recover an account.
- Dashboard with recent scores, completion history, topic strengths, access expiry, and a shared student progress/ranking view using display names.
- Browse tests by **Chapter-wise**, **Full-length**, and **Most expected** categories.
- See test instructions and eligibility before starting; save answers and submit reliably.
- See score, correct/incorrect/unanswered counts, explanations when provided, and prior attempts.
- Send an access request to the admin with the payer name and transaction reference through a private in-app conversation. Do not ask for card numbers, passwords, bank login details, or one-time codes.
- Use a private support conversation with the admin for the request and its status.

### Admin

- A protected admin dashboard with student, request, test, and attempt summaries.
- Approve or decline an access request; set an explicit start/end date; extend, suspend, or revoke access.
- Manage test visibility, questions, answer keys, explanations, and categories.
- Review imported questions before publishing them.
- View audit history for sensitive actions, including access changes and test edits.

## Access model

- **Roles:** `STUDENT` and `ADMIN`. Role checks happen on the server for every protected operation; hiding a button in the browser is not authorization.
- **Entitlements:** One approved pack unlocks all published tests for that student until its expiry date. Store each access grant with `startsAt`, `expiresAt`, status, and the admin who changed it. Check the grant on the server when listing, starting, resuming, and submitting a test.
- **Admin account safety:** No public admin sign-up. Create the first admin through a one-time setup command or controlled database operation. Require MFA and re-authentication for high-impact actions.
- **Access changes:** Suspending/revoking a grant blocks new attempts immediately. Define whether a running attempt may finish; proposed default is to let an already-started attempt finish, while blocking new starts.

## Initial data model

- `User`, `Session`, `VerificationToken`
- `AccessRequest`, `AccessGrant`, `SupportMessage`
- `Test`, `Section`, `Question`, `Option`, `AnswerKey`, `Explanation`
- `Attempt`, `AttemptAnswer`, `AttemptResult`
- `AuditEvent`

Keep answer keys and grading logic server-side. A student's attempt should save answers incrementally so a refresh or brief connection loss does not erase work.

## Security and privacy baseline

- TLS in transit; encrypted managed database and private file storage at rest.
- Secure, HTTP-only, SameSite cookies; CSRF protections for state-changing actions; strict server-side input validation.
- Least-privilege database and storage credentials; secrets only in the deployment secret store.
- Rate limits and abuse controls on sign-in, account recovery, access requests, and test submission; generic login errors to reduce account discovery.
- Restrictive security headers, including a Content Security Policy; escape user-authored content and avoid rendering uploaded PDF content as trusted HTML.
- Record security-sensitive admin actions in an audit log. Do not log passwords, session tokens, private messages, or full submitted payment credentials.
- Collect only the student information needed to operate the service. Set retention/deletion rules for accounts, messages, attempts, and source PDFs before launch.
- Backups, restore instructions, dependency updates, and an incident contact/process are part of deployment, not optional polish.

## PDF-to-test workflow

1. Admin uploads a PDF into private storage.
2. A background job extracts text and, where practical, page references and images. Scanned PDFs may need OCR.
3. Convert extracted content into draft questions with choices, answer, explanation, and source page. Preserve the original page reference for review.
4. Admin checks the question text and answer key against the PDF, fixes extraction errors, and publishes the test.
5. Students only see published questions. Keep a source/version reference so corrections can be traced.

PDF extraction can misread columns, symbols, tables, and diagrams, so every imported answer must be reviewed before it is used in a scored test.

## Capacity target: 100 concurrent students

Treat 100 simultaneous active students as a capacity target to verify, not a guarantee. Keep the Next.js web layer stateless, store attempts and access grants in PostgreSQL, use the provider's pooled connection URL for serverless runtimes, and keep question keys on the server. Load the selected chapter once per attempt and grade in a bounded server request. Persist answers periodically so a network interruption does not erase a long test. Move PDF extraction and image processing to a background worker. Before launch, run a 100-user load test against the staging database and monitor p95/p99 request latency, error rate, function concurrency, and database pool saturation.

## Build sequence

1. Confirm exam audience, scoring rules, and visibility rules.
2. Create the Next.js app, database schema, environment setup, and secure authentication/roles.
3. Build the admin test editor and PDF upload/import review workflow.
4. Build test browsing, attempt saving/submission, scoring, and result review.
5. Build the student dashboard and admin progress/request/access controls.
6. Add audit history, backups, deployment configuration, and a security review before launch.

## Agreed product decisions

1. **Audience:** Odisha Police and exams conducted by OSSC and OSSSC. We should confirm the exact exam names/subjects as the question PDFs arrive.
2. **Student accounts:** Students can register themselves.
3. **Progress visibility:** Provide shared progress/rankings. Use student display names in shared views; do not expose email addresses or private request/chat details.
4. **Manual approval:** Students send payer name and transaction reference in a private conversation with the admin. No payment gateway in version one.
5. **Pack:** One approved pack grants access to all tests for the admin-selected number of days.
6. **Future payments:** Consider Razorpay or another payment provider after the site and funding grow. Keep payment processing out of version one and avoid storing card/bank credentials.

## Remaining product choices

- Set the first pack durations and clarify whether the access period starts when the admin approves or on a date the admin chooses. Proposed default: it starts at approval and the admin chooses the duration.
- Configure email verification and account recovery with a transactional email provider before production accounts are opened.
- Decide the scoring rules, negative marking, timer behavior, and whether explanations are shown immediately or after a test closes.
- Decide whether shared rankings are opt-in and whether display names are pseudonyms. Proposed default: let students choose a display name and offer a leaderboard visibility setting.
