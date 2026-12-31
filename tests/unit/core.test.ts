import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  apiOriginIsSame,
  encryptTotpSecret,
  hashPassword,
  summarizeGrants,
  verifyPassword,
  verifyTotp,
} from "@/lib/auth";
import { addDaysPlain, buildStarterSchedule, dayDiffPlain, isValidPlainDate } from "@/lib/planner-dates";
import { buildUpiUri, getPaymentConfig, isValidUtr, normalizeUtr } from "@/lib/payments";
import { LATEST_APK_VERSION_CODE, LATEST_APK_VERSION_NAME, shouldPromptApkUpdate } from "@/lib/apk-release";
import { getRequestBaseUrl } from "@/lib/mailer";
import { getOrSetCached, invalidateTestCache } from "@/lib/server-cache";
import { chapterNoFromSlug, fullPaperDefaults, summarizeGradedReview } from "@/lib/test-engine";

process.env.AUTH_SECRET = process.env.AUTH_SECRET ?? "unit-test-secret-key-at-least-32-chars-long";

describe("fullPaperDefaults & chapterNoFromSlug", () => {
  it("returns fixed 120-minute exam rules for Paper 1 and Paper 2", () => {
    const p1 = fullPaperDefaults("Paper 1");
    assert.deepEqual(p1, {
      paper: "Paper 1",
      totalQuestions: 100,
      totalMarks: 100,
      marksPerQuestion: 1,
      negativeMarks: 0.25,
      durationMins: 120,
    });

    const p2 = fullPaperDefaults("Paper 2");
    assert.deepEqual(p2, {
      paper: "Paper 2",
      totalQuestions: 100,
      totalMarks: 300,
      marksPerQuestion: 3,
      negativeMarks: 0.25,
      durationMins: 120,
    });
  });

  it("maps chapter numbers across subjects and fallback patterns", () => {
    assert.equal(chapterNoFromSlug("English", "english-vocabulary"), 1);
    assert.equal(chapterNoFromSlug("Math", "math-profit-and-loss"), 5);
    assert.equal(chapterNoFromSlug("Computer", "computer-cyber-safety"), 8);
    assert.equal(chapterNoFromSlug("Reasoning", "reasoning-ch09-figure-analogy"), 9);
    assert.equal(chapterNoFromSlug("Reasoning", "reasoning-ch10-mirror-image-and-water-image"), 10);
    assert.equal(chapterNoFromSlug("Reasoning", "reasoning-ch11-figure-classification-odd-one-out"), 11);
    assert.equal(chapterNoFromSlug("Reasoning", "math-ch13-analogy-classification"), 12);
    assert.equal(chapterNoFromSlug("GK", "gk-ch05-polity"), 5);
    assert.equal(chapterNoFromSlug("Physics", "physics-ch01-electrostatics"), 1);
    assert.equal(chapterNoFromSlug("Physics", "physics-ch03-magnetic-effects-of-current-and-magnetism"), 3);
    assert.equal(chapterNoFromSlug("Physics", "physics-ch09-em-waves-and-communication-systems"), 9);
    assert.equal(chapterNoFromSlug("Physics", "physics-ch10-oscillations-and-waves"), 10);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch01-computer-fundamentals"), 1);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch04-data-and-number-systems"), 4);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch07-problem-solving-techniques"), 7);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch10-computer-networks-and-internet"), 10);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch11-cyber-security-and-information-security"), 11);
    assert.equal(chapterNoFromSlug("Computer (Communication Constable)", "computer-comm-ch12-digital-communication-systems"), 12);
    assert.equal(chapterNoFromSlug("Odia", "odia-10-karaka-bibhakti"), 10);
    assert.equal(chapterNoFromSlug("Odia", "odia-11-abyaya"), 11);
    assert.equal(chapterNoFromSlug("Odia", "odia-15-sandhi"), 15);
    assert.equal(chapterNoFromSlug("Odia", "odia-17-krudanta"), 17);
    assert.equal(chapterNoFromSlug("Odia", "odia-18-taddhita"), 18);
    assert.equal(chapterNoFromSlug("Odia", "odia-20-bakya"), 20);
    assert.equal(chapterNoFromSlug("Odia", "odia-22-kriyara-bachya"), 22);
  });
});

describe("summarizeGradedReview", () => {
  it("scores Paper 1 (+1 / -0.25 / 0) accurately including negative net floor", () => {
    const items = [
      { section: "Section A — GK", marks: 1, selected: "A", correct: true },
      { section: "Section A — GK", marks: 1, selected: "B", correct: false },
      { section: "Section A — GK", marks: 1, selected: null, correct: false },
      { section: "Section B — Math", marks: 1, selected: "C", correct: false },
      { section: "Section B — Math", marks: 1, selected: "D", correct: false },
    ];
    const summary = summarizeGradedReview(items, 0.25, 5);
    assert.equal(summary.correctCount, 1);
    assert.equal(summary.answeredCount, 4);
    assert.equal(summary.incorrectCount, 3);
    assert.equal(summary.unansweredCount, 1);
    assert.equal(summary.positiveMarks, 1);
    assert.equal(summary.penaltyMarks, 0.75);
    assert.equal(summary.netScore, 0.25);
    assert.equal(summary.accuracyPercent, 25);
    assert.equal(summary.scorePercent, 5);
    assert.equal(summary.sectionBreakdown.length, 2);
    assert.equal(summary.sectionBreakdown[0]?.netMarks, 0.75);
    assert.equal(summary.sectionBreakdown[1]?.netMarks, -0.5);
  });

  it("scores Paper 2 (+3 / -0.25 / 0) and handles all-unattempted safely", () => {
    const items = [
      { section: "Physics", marks: 3, selected: null, correct: false },
      { section: "Physics", marks: 3, selected: null, correct: false },
    ];
    const blank = summarizeGradedReview(items, 0.25, 6);
    assert.equal(blank.netScore, 0);
    assert.equal(blank.accuracyPercent, 0);
    assert.equal(blank.scorePercent, 0);

    const mixed = summarizeGradedReview(
      [
        { section: "Physics", marks: 3, selected: "A", correct: true },
        { section: "Physics", marks: 3, selected: "B", correct: false },
      ],
      0.25,
      6,
    );
    assert.equal(mixed.positiveMarks, 3);
    assert.equal(mixed.penaltyMarks, 0.25);
    assert.equal(mixed.netScore, 2.75);
    assert.equal(mixed.accuracyPercent, 50);
  });
});

describe("server-cache singleflight & invalidation", () => {
  it("coalesces 200 concurrent cache misses into one loader call", async () => {
    invalidateTestCache();
    let loaderCalls = 0;
    const key = "unit-singleflight-paper-1";

    const results = await Promise.all(
      Array.from({ length: 200 }, (_, idx) =>
        getOrSetCached(key, 60_000, async () => {
          loaderCalls += 1;
          await new Promise((resolve) => setTimeout(resolve, 15));
          return { loadedAtIndex: idx, total: 100 };
        }),
      ),
    );

    assert.equal(loaderCalls, 1);
    assert.equal(results.length, 200);
    assert.ok(results.every((r) => r.total === 100));

    invalidateTestCache("unit-singleflight-");
    await getOrSetCached(key, 60_000, async () => {
      loaderCalls += 1;
      return { loadedAtIndex: 999, total: 100 };
    });
    assert.equal(loaderCalls, 2);
  });

  it("retains hot keys via LRU eviction and caps cache entries", async () => {
    const { getCacheStats } = await import("@/lib/server-cache");
    invalidateTestCache();
    await getOrSetCached("hot-exam-key", 60_000, async () => "ACTIVE");
    for (let i = 0; i < 600; i++) {
      if (i % 100 === 0) {
        assert.equal(await getOrSetCached("hot-exam-key", 60_000, async () => "REPLACED"), "ACTIVE");
      }
      await getOrSetCached(`churn-${i}`, 60_000, async () => i);
    }
    assert.equal(await getOrSetCached("hot-exam-key", 60_000, async () => "REPLACED"), "ACTIVE");
    const stats = getCacheStats();
    assert.equal(stats.size, stats.maxEntries);
    assert.ok(stats.evictions >= 100);
  });
});

describe("auth crypto, grants, and same-origin guard", () => {
  it("hashes & verifies passwords and TOTP tokens cleanly", async () => {
    const hash = await hashPassword("OdishaPolice#2026");
    assert.equal(await verifyPassword("OdishaPolice#2026", hash), true);
    assert.equal(await verifyPassword("WrongPassword123", hash), false);

    const rawSecret = "JBSWY3DPEHPK3PXP";
    const encrypted = encryptTotpSecret(rawSecret);
    assert.notEqual(encrypted, rawSecret);
    assert.equal(verifyTotp(rawSecret, "00000"), null);
  });

  it("summarizes active and expired grants accurately", () => {
    const now = new Date("2026-12-12T08:00:00Z");
    const active = summarizeGrants(
      [{ status: "ACTIVE", startsAt: new Date("2026-12-01T00:00:00Z"), expiresAt: new Date("2027-01-01T00:00:00Z") }],
      now,
    );
    assert.equal(active.active, true);

    const expired = summarizeGrants(
      [{ status: "ACTIVE", startsAt: new Date("2026-10-01T00:00:00Z"), expiresAt: new Date("2026-11-01T00:00:00Z") }],
      now,
    );
    assert.equal(expired.active, false);
  });

  it("validates same-origin requests and blocks cross-site origin", () => {
    const okReq = new Request("https://examodia.vercel.app/api/attempts/answer", {
      method: "POST",
      headers: {
        origin: "https://examodia.vercel.app",
        "sec-fetch-site": "same-origin",
      },
    });
    assert.equal(apiOriginIsSame(okReq), true);

    const crossReq = new Request("https://examodia.vercel.app/api/attempts/answer", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
    });
    assert.equal(apiOriginIsSame(crossReq), false);
  });
});

describe("planner-dates calendar calculations", () => {
  it("handles leap days and rejects invalid dates", () => {
    assert.equal(isValidPlainDate("2026-02-30"), false);
    assert.equal(isValidPlainDate("2024-02-29"), true);
    assert.equal(addDaysPlain("2024-02-28", 2), "2024-03-01");
    assert.equal(dayDiffPlain("2026-12-09", "2026-12-12"), 3);

    const schedule = buildStarterSchedule(5, 14);
    assert.ok(schedule.some((t) => t.dayNumber === 7 && t.subject === "Paper 1"));
    assert.ok(schedule.some((t) => t.dayNumber === 14));

    const compactSchedule = buildStarterSchedule(0.5, 3);
    assert.equal(compactSchedule.length, 3);
  });
});

describe("staged Paper 1 Mixed JSON data integrity", () => {
  it("validates staged mixed tests and cropped PNG assets if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "paper1-mixed", "tests.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      tests: Array<{
        slug: string;
        durationMins: number;
        totalMarks: number;
        negativeMarks: number;
        questions: Array<{
          position: number;
          prompt: string;
          explanation: string;
          options: Array<{ label: string; text: string; isCorrect: boolean }>;
          media?: Array<{ storageKey: string }>;
        }>;
      }>;
    };

    assert.equal(parsed.tests.length, 32);
    for (const test of parsed.tests) {
      assert.ok(test.slug.startsWith("paper-1-mixed-"));
      assert.equal(test.durationMins, 120);
      assert.equal(test.totalMarks, 100);
      assert.equal(test.negativeMarks, 0.25);
      assert.equal(test.questions.length, 100);
      for (const q of test.questions) {
        assert.ok(q.prompt.trim().length > 0);
        assert.ok(q.explanation.trim().length > 0);
        assert.equal(q.options.length, 4);
        assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
        for (const asset of q.media ?? []) {
          const assetFile = path.join(process.cwd(), "private-data", asset.storageKey);
          assert.equal(fs.existsSync(assetFile), true, `Missing image asset ${asset.storageKey}`);
        }
      }
    }
  });
});

describe("staged Paper 2 Mixed JSON data integrity", () => {
  it("validates staged Paper 2 mixed tests if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "paper2-mixed", "tests.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      tests: Array<{
        slug: string;
        durationMins: number;
        totalMarks: number;
        negativeMarks: number;
        questions: Array<{
          position: number;
          prompt: string;
          explanation: string;
          marks: number;
          options: Array<{ label: string; text: string; isCorrect: boolean }>;
        }>;
      }>;
    };

    assert.equal(parsed.tests.length, 20);
    for (const test of parsed.tests) {
      assert.ok(test.slug.startsWith("paper-2-mixed-"));
      assert.equal(test.durationMins, 120);
      assert.equal(test.totalMarks, 300);
      assert.equal(test.negativeMarks, 0.25);
      assert.equal(test.questions.length, 100);
      for (const q of test.questions) {
        assert.ok(q.prompt.trim().length > 0);
        assert.ok(q.explanation.trim().length > 0);
        assert.equal(q.marks, 3);
        assert.equal(q.options.length, 4);
        assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
      }
    }
  });
});

describe("staged Reasoning JSON data integrity", () => {
  it("validates staged Reasoning chapters 1-11 and visual PNG assets if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "reasoning-ousssc", "questions.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      chapters: Array<{ chapterNo: number; chapter: string; total: number }>;
      questions: Array<{
        id: string;
        chapterNo: number;
        position: number;
        prompt: string;
        explanation: string;
        options: Array<{ label: string; text: string; isCorrect: boolean }>;
        media?: Array<{ storageKey: string }>;
      }>;
    };

    assert.equal(parsed.chapters.length, 11);
    assert.equal(parsed.questions.length, 3500);
    for (const q of parsed.questions) {
      assert.ok(q.prompt.trim().length > 0);
      assert.ok(q.explanation.trim().length > 0);
      assert.equal(q.options.length, 4);
      assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
      for (const asset of q.media ?? []) {
        const assetFile = path.join(process.cwd(), "private-data", asset.storageKey);
        assert.equal(fs.existsSync(assetFile), true, `Missing image asset ${asset.storageKey}`);
      }
    }
  });
});

describe("staged Physics JSON data integrity", () => {
  it("validates staged Physics chapters 1-10 if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "physics-comm", "questions.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      chapters: Array<{ chapterNo: number; chapter: string; total: number }>;
      questions: Array<{
        id: string;
        chapterNo: number;
        position: number;
        prompt: string;
        explanation: string;
        options: Array<{ label: string; text: string; isCorrect: boolean }>;
      }>;
    };

    assert.deepEqual(
      parsed.chapters.map((c) => c.chapterNo),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    );
    assert.equal(parsed.questions.length, 3000);
    for (const q of parsed.questions) {
      assert.ok(q.prompt.trim().length > 0);
      assert.ok(q.explanation.trim().length > 0);
      assert.equal(q.options.length, 4);
      assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
      assert.equal(q.prompt.includes("\ufffd"), false);
      assert.equal(q.prompt.includes("\u0000"), false);
    }
  });
});

describe("staged Computer (Communication Constable) JSON data integrity", () => {
  it("validates staged CS Communication Constable chapters 1-12 if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "computer-comm", "questions.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      chapters: Array<{ chapterNo: number; chapter: string }>;
      questions: Array<{
        id: string;
        chapterNo: number;
        position: number;
        prompt: string;
        explanation: string;
        options: Array<{ label: string; text: string; isCorrect: boolean }>;
      }>;
    };

    assert.deepEqual(
      parsed.chapters.map((c) => c.chapterNo),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    );
    assert.equal(parsed.questions.length, 3600);
    for (const q of parsed.questions) {
      assert.ok(q.prompt.trim().length > 0);
      assert.ok(q.explanation.trim().length > 0);
      assert.equal(q.options.length, 4);
      assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
      assert.equal(q.prompt.includes("\ufffd"), false);
      assert.equal(q.prompt.includes("\u0000"), false);
    }
  });
});

describe("staged Odia JSON data integrity", () => {
  it("validates staged Odia chapters 1-15 and 17-22 if generated locally", () => {
    const filePath = path.join(process.cwd(), "private-data", "imports", "odia-ousssc", "questions.json");
    if (!fs.existsSync(filePath)) return;

    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
      chapters: Array<{ chapterNo: number; chapter: string }>;
      questions: Array<{
        id: string;
        chapterNo: number;
        position: number;
        prompt: string;
        answer: string;
        explanation: string;
        options: Array<{ label: string; text: string }>;
      }>;
    };

    assert.deepEqual(
      parsed.chapters.map((c) => c.chapterNo),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22],
    );
    assert.equal(parsed.questions.length, 6300);
    for (const q of parsed.questions) {
      assert.ok(q.prompt.trim().length > 0);
      assert.ok(q.explanation.trim().length > 0);
      assert.ok(q.options.length === 3 || q.options.length === 4);
      assert.ok(q.options.some((o) => o.label === q.answer));
      assert.equal(q.prompt.includes("\ufffd"), false);
      assert.equal(q.prompt.includes("\u0000"), false);
    }
  });
});

describe("payment UTR validation & UPI URI", () => {
  it("normalizes UTR strings and rejects invalid short references", () => {
    assert.equal(normalizeUtr(" 4321-9876 5432 "), "432198765432");
    assert.equal(isValidUtr(normalizeUtr("432198765432")), true);
    assert.equal(isValidUtr(normalizeUtr("hdfcr520261213123")), true);
    assert.equal(isValidUtr(normalizeUtr("12345")), false);
    assert.equal(isValidUtr(normalizeUtr("bad@utr#")), false);

    const uri = buildUpiUri(
      {
        upiId: "examodia@ybl",
        merchantName: "Exam Odia",
        priceInr: 99,
        regularPriceInr: 99,
        isOfferActive: false,
        offerEndsAt: "2027-01-03T00:00:00+05:30",
        planDays: 180,
        hasCustomQrImage: false,
        configured: true,
      },
      "6M Pack",
    );
    assert.ok(uri.startsWith("upi://pay?"));
    assert.ok(uri.includes("pa=examodia%40ybl"));
    assert.ok(uri.includes("am=99"));
    assert.ok(uri.includes("cu=INR"));

    // During 48-hour launch window (Jan 1 & Jan 2 until 12:00 AM midnight IST) -> ₹50
    const offerCfg = getPaymentConfig(Date.parse("2027-01-02T23:59:59+05:30"));
    assert.equal(offerCfg.upiId, "9040786464@axl");
    assert.equal(offerCfg.priceInr, 50);
    assert.equal(offerCfg.regularPriceInr, 99);
    assert.equal(offerCfg.isOfferActive, true);
    assert.equal(offerCfg.planDays, 180);
    assert.equal(offerCfg.hasCustomQrImage, true);

    // Exactly at Jan 2 midnight (2027-01-03 00:00:00 IST) -> auto switches to ₹99
    const afterOfferCfg = getPaymentConfig(Date.parse("2027-01-03T00:00:00+05:30"));
    assert.equal(afterOfferCfg.priceInr, 99);
    assert.equal(afterOfferCfg.regularPriceInr, 99);
    assert.equal(afterOfferCfg.isOfferActive, false);
  });
});

describe("mailer request base URL", () => {
  it("resolves forwarded custom domain origin cleanly", () => {
    const req = new Request("https://internal.vercel.app/api/auth/register", {
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "www.examodia.online",
      },
    });
    assert.equal(getRequestBaseUrl(req), "https://www.examodia.online");
  });
});

describe("APK update version detection", () => {
  it("prompts older Android APK versions and hides notice on browsers or current APK", () => {
    assert.equal(LATEST_APK_VERSION_NAME, "1.0.4");
    assert.equal(shouldPromptApkUpdate({ isNativeAndroid: false, installedVersionCode: 1 }), false);
    assert.equal(shouldPromptApkUpdate({ isNativeAndroid: true, installedVersionCode: 0 }), true);
    assert.equal(shouldPromptApkUpdate({ isNativeAndroid: true, installedVersionCode: 4 }), true);
    assert.equal(
      shouldPromptApkUpdate({ isNativeAndroid: true, installedVersionCode: LATEST_APK_VERSION_CODE }),
      false,
    );
  });
});
