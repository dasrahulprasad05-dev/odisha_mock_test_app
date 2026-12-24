import "dotenv/config";
import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");
import { prisma } from "../lib/prisma";

function extractExplanationAnswer(explanation: string | null): string | null {
  if (!explanation) return null;
  const trimmed = explanation.trim();
  const patterns = [
    /^Correct\s+Answer\s*[:\-–]?\s*\(?([ABCD])\)?(?:\b|[\s.·—\-:,]|$)/i,
    /^Ans(?:wer)?\s*[:\-–]?\s*\(?([ABCD])\)?(?:\b|[\s.·—\-:,]|$)/i,
    /^Option\s*\(?([ABCD])\)?(?:\b|[\s.·—\-:,]|$)/i,
    /^\(([ABCD])\)\s+/,
    /^ଉତ୍ତର\s*[:\-–]?\s*\(?([ABCD])\)?(?:\b|[\s.·—\-:,]|$)/i,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m) return m[1].toUpperCase();
  }
  return null;
}

async function main() {
  const tests = await prisma.test.findMany({
    orderBy: [{ subject: "asc" }, { slug: "asc" }],
    select: {
      id: true,
      slug: true,
      subject: true,
      category: true,
      status: true,
      durationMins: true,
      totalMarks: true,
      negativeMarks: true,
      _count: { select: { questions: true } },
    },
  });

  console.log(`TOTAL TESTS IN DB: ${tests.length}`);
  const summaryBySubject = new Map<string, { tests: number; published: number; draft: number; questions: number; badOptCount: number; badCorrectCount: number; expMismatch: number; emptyPrompt: number; emptyOpt: number; dupOpt: number; emptyExp: number; badLabels: number; checkedExp: number }>();

  const issueSamples: string[] = [];

  for (const test of tests) {
    const key = `${test.subject} (${test.category})`;
    let s = summaryBySubject.get(key);
    if (!s) {
      s = { tests: 0, published: 0, draft: 0, questions: 0, badOptCount: 0, badCorrectCount: 0, expMismatch: 0, emptyPrompt: 0, emptyOpt: 0, dupOpt: 0, emptyExp: 0, badLabels: 0, checkedExp: 0 };
      summaryBySubject.set(key, s);
    }
    s.tests += 1;
    if (test.status === "PUBLISHED") s.published += 1;
    else s.draft += 1;

    const questions = await prisma.question.findMany({
      where: { testId: test.id },
      orderBy: { position: "asc" },
      select: {
        id: true,
        position: true,
        prompt: true,
        explanation: true,
        options: {
          orderBy: { label: "asc" },
          select: { label: true, text: true, isCorrect: true },
        },
      },
    });

    for (const q of questions) {
      s.questions += 1;
      if (!q.prompt.trim()) {
        s.emptyPrompt += 1;
        if (issueSamples.length < 30) issueSamples.push(`EMPTY_PROMPT ${test.slug} Q${q.position}`);
      }
      if (q.options.length !== 4) {
        s.badOptCount += 1;
        if (issueSamples.length < 30) issueSamples.push(`BAD_OPT_COUNT(${q.options.length}) ${test.slug} Q${q.position}`);
      }
      const labels = q.options.map((o) => o.label).join("");
      if (labels !== "ABCD") {
        s.badLabels += 1;
        if (issueSamples.length < 30) issueSamples.push(`BAD_LABELS(${labels}) ${test.slug} Q${q.position}`);
      }
      const correctOpts = q.options.filter((o) => o.isCorrect);
      if (correctOpts.length !== 1) {
        s.badCorrectCount += 1;
        if (issueSamples.length < 30) issueSamples.push(`BAD_CORRECT_COUNT(${correctOpts.length}) ${test.slug} Q${q.position}`);
      }
      if (q.options.some((o) => !o.text.trim())) {
        s.emptyOpt += 1;
        if (issueSamples.length < 30) issueSamples.push(`EMPTY_OPT ${test.slug} Q${q.position}`);
      }
      const normTexts = new Set(q.options.map((o) => o.text.trim()));
      if (normTexts.size < 4) {
        s.dupOpt += 1;
        if (issueSamples.length < 30) issueSamples.push(`DUP_OPT ${test.slug} Q${q.position}: ${q.options.map((o) => `${o.label}=${o.text}`).join(" | ")}`);
      }
      if (!q.explanation || !q.explanation.trim()) {
        s.emptyExp += 1;
      } else {
        const expLbl = extractExplanationAnswer(q.explanation);
        if (expLbl) {
          s.checkedExp += 1;
          if (correctOpts.length === 1 && correctOpts[0].label !== expLbl) {
            s.expMismatch += 1;
            if (issueSamples.length < 30) {
              issueSamples.push(`EXP_MISMATCH ${test.slug} Q${q.position}: db=${correctOpts[0].label} exp=${expLbl} | ${q.explanation.slice(0, 80)}`);
            }
          }
        }
      }
    }
  }

  console.log("\n=== PER-SECTION DB ANSWER AUDIT ===");
  let totalQs = 0;
  let totalBadCorrect = 0;
  let totalBadOptCount = 0;
  let totalBadLabels = 0;
  let totalExpMismatch = 0;
  let totalDupOpt = 0;
  let totalEmptyPrompt = 0;
  let totalEmptyOpt = 0;
  let totalEmptyExp = 0;
  let totalCheckedExp = 0;
  let totalDraftTests = 0;

  for (const [section, s] of summaryBySubject.entries()) {
    totalQs += s.questions;
    totalBadCorrect += s.badCorrectCount;
    totalBadOptCount += s.badOptCount;
    totalBadLabels += s.badLabels;
    totalExpMismatch += s.expMismatch;
    totalDupOpt += s.dupOpt;
    totalEmptyPrompt += s.emptyPrompt;
    totalEmptyOpt += s.emptyOpt;
    totalEmptyExp += s.emptyExp;
    totalCheckedExp += s.checkedExp;
    totalDraftTests += s.draft;
    console.log(
      `${section}: ${s.tests} tests (${s.published} PUB, ${s.draft} DRAFT) | ${s.questions} Qs | badOpt=${s.badOptCount} badLbl=${s.badLabels} badCorrect=${s.badCorrectCount} emptyPrompt=${s.emptyPrompt} emptyOpt=${s.emptyOpt} dupOpt=${s.dupOpt} emptyExp=${s.emptyExp} expChecked=${s.checkedExp} expMismatch=${s.expMismatch}`,
    );
  }

  console.log("\n=== GRAND TOTALS ===");
  console.log({
    tests: tests.length,
    draftTests: totalDraftTests,
    questions: totalQs,
    badOptCount: totalBadOptCount,
    badLabels: totalBadLabels,
    badCorrectCount: totalBadCorrect,
    emptyPrompt: totalEmptyPrompt,
    emptyOpt: totalEmptyOpt,
    dupOpt: totalDupOpt,
    emptyExp: totalEmptyExp,
    expChecked: totalCheckedExp,
    expMismatch: totalExpMismatch,
  });

  if (issueSamples.length > 0) {
    console.log("\n=== SAMPLE ISSUES (up to 30) ===");
    for (const line of issueSamples) console.log("  -", line);
  }

  const draftList = tests.filter((t) => t.status !== "PUBLISHED");
  if (draftList.length > 0) {
    console.log("\n=== UNPUBLISHED / DRAFT TESTS ===");
    for (const t of draftList) console.log(`  [${t.status}] ${t.subject} · ${t.slug} (${t._count.questions} Qs)`);
  }

  // Also check Paper 2 negativeMarks consistency across ALL Paper 2 tests
  const p2Tests = tests.filter((t) => t.subject === "Paper 2");
  const badP2 = p2Tests.filter((t) => t.negativeMarks !== 0.25 || t.totalMarks !== 300 || t.durationMins !== 120);
  if (badP2.length) {
    console.log("\n=== PAPER 2 SCHEME MISMATCH ===");
    for (const t of badP2) console.log(`  ${t.slug}: totalMarks=${t.totalMarks} neg=${t.negativeMarks} dur=${t.durationMins}`);
  } else {
    console.log(`\nPaper 2 scheme check OK: all ${p2Tests.length} tests are 300 marks, -0.25 neg, 120 min.`);
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
