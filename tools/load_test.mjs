#!/usr/bin/env node
/**
 * Concurrent HTTP load test for Exam Odia (web + API routes).
 * Usage:
 *   node tools/load_test.mjs --url http://127.0.0.1:3099 --concurrency 250 --waves 4
 *   node tools/load_test.mjs --spawn-local --concurrency 250 --waves 4
 */

import { spawn } from "node:child_process";

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
}

const spawnLocal = args.includes("--spawn-local");
const port = Number(getArg("--port", "3099"));
const baseUrl = (spawnLocal ? `http://127.0.0.1:${port}` : getArg("--url", "http://127.0.0.1:3099")).replace(/\/+$/, "");
const concurrency = Math.max(1, Number(getArg("--concurrency", "250")));
const waves = Math.max(1, Number(getArg("--waves", "3")));
const timeoutMs = Math.max(1000, Number(getArg("--timeoutMs", "15000")));

const DEFAULT_ENDPOINTS = [
  { path: "/", label: "Overview SSR" },
  { path: "/computer-comm", label: "CS Comm Constable Page" },
  { path: "/physics", label: "Physics Page" },
  { path: "/paper-2", label: "Paper 2 Page" },
  { path: "/api/health", label: "Health + DB Ping" },
  { path: "/api/paper-1/catalog", label: "Paper 1 Catalog" },
  { path: "/api/paper-2/catalog", label: "Paper 2 Catalog" },
  { path: "/api/physics/catalog", label: "Physics Catalog" },
  { path: "/api/computer-comm/catalog", label: "CS Comm Catalog" },
  { path: "/api/reasoning/questions?chapter=1", label: "Chapter Preview (5 Qs)" },
];

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

async function hit(endpoint) {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${endpoint.path}`, {
      headers: { "cache-control": "no-cache" },
      signal: controller.signal,
    });
    await res.arrayBuffer();
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      ms: performance.now() - started,
      label: endpoint.label,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : String(err),
      ms: performance.now() - started,
      label: endpoint.label,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function waitForReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
      if (res.status === 503) {
        const body = await res.json().catch(() => ({}));
        throw new Error(`Health returned 503: ${body.errorMessage ?? "database unavailable"}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Health returned 503")) throw err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

async function runSuite() {
  let child = null;
  if (spawnLocal) {
    child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], {
      env: { ...process.env, PRISMA_DRIVER: "pg" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stderr.on("data", () => {});
  }

  try {
    if (spawnLocal) {
      await waitForReady();
    }
    await runLoadTest();
  } finally {
    if (child && !child.killed) {
      child.kill("SIGKILL");
    }
  }
}

async function runLoadTest() {
  console.log(`Target: ${baseUrl} | Concurrency: ${concurrency} virtual users | Waves: ${waves}`);

  // Wave 0: single thundering-herd burst of all N users onto /api/paper-1/catalog simultaneously
  const herdStart = performance.now();
  const herdResults = await Promise.all(
    Array.from({ length: concurrency }, () => hit({ path: "/api/paper-1/catalog", label: "Thundering Herd" })),
  );
  const herdElapsed = performance.now() - herdStart;
  const herdOk = herdResults.filter((r) => r.ok).length;
  const herdLat = herdResults.map((r) => r.ms).sort((a, b) => a - b);
  console.log(
    `Cold Herd (${concurrency} simultaneous /api/paper-1/catalog): ${herdOk}/${concurrency} OK in ${herdElapsed.toFixed(0)}ms | p50=${percentile(herdLat, 50).toFixed(0)}ms p95=${percentile(herdLat, 95).toFixed(0)}ms max=${herdLat[herdLat.length - 1].toFixed(0)}ms`,
  );

  // Mixed waves: N concurrent virtual students hitting pages + DB APIs in parallel
  const allResults = [];
  const totalStart = performance.now();
  for (let w = 1; w <= waves; w++) {
    const waveStart = performance.now();
    const batch = await Promise.all(
      Array.from({ length: concurrency }, (_, i) => {
        const ep = DEFAULT_ENDPOINTS[(w * concurrency + i) % DEFAULT_ENDPOINTS.length];
        return hit(ep);
      }),
    );
    const waveMs = performance.now() - waveStart;
    const waveOk = batch.filter((r) => r.ok).length;
    allResults.push(...batch);
    console.log(`Wave ${w}/${waves} (${concurrency} concurrent): ${waveOk}/${concurrency} OK in ${waveMs.toFixed(0)}ms`);
  }
  const totalMs = performance.now() - totalStart;

  const sorted = allResults.map((r) => r.ms).sort((a, b) => a - b);
  const statuses = new Map();
  const errors = [];
  for (const r of allResults) {
    statuses.set(r.status, (statuses.get(r.status) ?? 0) + 1);
    if (!r.ok && errors.length < 5) {
      errors.push(`${r.label}: status=${r.status} ${r.error ?? ""}`.trim());
    }
  }

  const okCount = allResults.filter((r) => r.ok).length;
  const rps = (allResults.length / (totalMs / 1000)).toFixed(1);
  console.log("\nSummary (Mixed Waves):");
  console.log(`  Total requests: ${allResults.length} | Passed: ${okCount} | Failed: ${allResults.length - okCount}`);
  console.log(`  Throughput: ${rps} req/s`);
  console.log(
    `  Latency ms: min=${sorted[0].toFixed(1)} p50=${percentile(sorted, 50).toFixed(1)} p95=${percentile(sorted, 95).toFixed(1)} p99=${percentile(sorted, 99).toFixed(1)} max=${sorted[sorted.length - 1].toFixed(1)}`,
  );
  console.log("  Status codes:", Object.fromEntries(statuses.entries()));
  if (errors.length) {
    console.log("  Sample failures:", errors);
    process.exitCode = 1;
  }
  if (herdOk !== concurrency || okCount !== allResults.length) {
    process.exitCode = 1;
  }
}

runSuite().catch((err) => {
  console.error(err);
  process.exit(1);
});
