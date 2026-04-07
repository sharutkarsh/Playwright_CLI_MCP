/**
 * scripts/heal.ts — Self-Healing Locator Entry Point
 *
 * This script is the programmatic entry point for the self-healing loop.
 * It is called by `npm run heal` locally and by the CI heal job after
 * a failed test run.
 *
 * What it does:
 *   1. Reads test-results/.last-run.json to find failed tests
 *   2. Parses each failure to extract the broken POM + locator name
 *   3. Looks up fallback selectors from locator-registry/registry.json
 *   4. Navigates to the broken page and tries each fallback against the live DOM
 *   5. Rewrites the POM file with the working locator + a healing comment
 *   6. Updates registry.json with the new primary + healing history entry
 *   7. Writes a dated entry to healing-log/healing-YYYY-MM-DD.md
 *   8. Outputs a JSON payload for the CI heal job to use when opening a GitHub PR
 *
 * Run locally:   npx ts-node scripts/heal.ts
 * Run after CI:  npm run test:heal
 */

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Shape of a single locator entry in registry.json */
interface RegistryEntry {
  primary: string;
  fallbacks: string[];
  healingHistory: HealingHistoryEntry[];
}

/** One healing event recorded in the registry and the log */
interface HealingHistoryEntry {
  date: string;
  broken: string;
  fixed: string;
  reason: string;
}

/** Shape of the full registry.json file */
interface Registry {
  [pageClass: string]: {
    _file?: string;
    _url?: string;
    [locatorName: string]: RegistryEntry | string | undefined;
  };
}

/** Shape of a single entry in Playwright's .last-run.json */
interface LastRunEntry {
  testId: string;
  title: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut';
  file: string;
  line: number;
}

/** Result produced by the heal attempt for one broken locator */
interface HealResult {
  pageClass: string;
  locatorName: string;
  brokenSelector: string;
  healedSelector: string | null;
  status: 'healed' | 'failed' | 'skipped';
  reason: string;
}

// ---------------------------------------------------------------------------
// Path constants — all relative to project root
// ---------------------------------------------------------------------------

const ROOT = path.resolve(process.cwd());
const LAST_RUN_PATH = path.join(ROOT, 'test-results', '.last-run.json');
const REGISTRY_PATH = path.join(ROOT, 'locator-registry', 'registry.json');
const HEALING_LOG_DIR = path.join(ROOT, 'healing-log');
const PAGES_DIR = path.join(ROOT, 'pages');

// ---------------------------------------------------------------------------
// Step 1 — Read last failed test run
// ---------------------------------------------------------------------------

/**
 * Reads test-results/.last-run.json and returns only the failed entries.
 * Returns an empty array if the file does not exist (no previous run).
 */
function readFailedTests(): LastRunEntry[] {
  if (!fs.existsSync(LAST_RUN_PATH)) {
    console.log('[heal] No .last-run.json found — nothing to heal.');
    return [];
  }

  const raw = JSON.parse(fs.readFileSync(LAST_RUN_PATH, 'utf-8'));

  // Playwright's .last-run.json shape: { "failed": [...], "passed": [...] }
  const failed: LastRunEntry[] = raw.failed ?? [];
  console.log(`[heal] Found ${failed.length} failed test(s).`);
  return failed;
}

// ---------------------------------------------------------------------------
// Step 2 — Parse failure to identify broken POM + locator
// ---------------------------------------------------------------------------

/**
 * Reads the error-context.md file from the failed test's result directory
 * and extracts the locator expression that timed out.
 *
 * Returns null if the error context cannot be parsed — the test may have
 * failed for a non-locator reason (assertion failure, network error, etc.)
 * and should not be healed by this script.
 */
function extractBrokenLocator(testEntry: LastRunEntry): {
  pageClass: string;
  locatorName: string;
  brokenSelector: string;
} | null {
  // Derive the result directory name from the test file + title
  // Playwright slugifies the path: spaces→-, special chars removed
  const slug = testEntry.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 50);

  const resultDir = path.join(ROOT, 'test-results');
  const dirs = fs.existsSync(resultDir)
    ? fs.readdirSync(resultDir).filter(d => d.includes(slug))
    : [];

  if (dirs.length === 0) {
    console.warn(`[heal] No result directory found for: ${testEntry.title}`);
    return null;
  }

  const errorContextPath = path.join(resultDir, dirs[0], 'error-context.md');
  if (!fs.existsSync(errorContextPath)) {
    console.warn(`[heal] No error-context.md found in: ${dirs[0]}`);
    return null;
  }

  const errorText = fs.readFileSync(errorContextPath, 'utf-8');

  // Look for the locator() / getByRole() / getByPlaceholder() call in the stack
  // Playwright error format: "locator.click: Error: ... locator('...')"
  const locatorMatch = errorText.match(
    /locator\(['"`](.+?)['"`]\)|getByRole\(.+?\)|getByPlaceholder\(.+?\)|getByLabel\(.+?\)/
  );

  if (!locatorMatch) {
    console.warn(`[heal] Could not extract broken locator from error context.`);
    return null;
  }

  const brokenSelector = locatorMatch[0];

  // Find which POM class and locator name owns this selector by scanning registry
  const registry: Registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));

  for (const [pageClass, locators] of Object.entries(registry)) {
    if (pageClass.startsWith('_')) continue;
    for (const [locatorName, entry] of Object.entries(locators)) {
      if (locatorName.startsWith('_')) continue;
      const reg = entry as RegistryEntry;
      if (
        reg.primary?.includes(brokenSelector) ||
        reg.fallbacks?.some(f => f.includes(brokenSelector))
      ) {
        return { pageClass, locatorName, brokenSelector };
      }
    }
  }

  console.warn(`[heal] Broken selector not found in registry: ${brokenSelector}`);
  return null;
}

// ---------------------------------------------------------------------------
// Step 3 — Try fallback selectors against the live page
// ---------------------------------------------------------------------------

/**
 * Iterates through the fallback selectors for a broken locator and returns
 * the first one that successfully resolves to a visible element on the live page.
 *
 * Uses `npx playwright test --eval` style check via a temporary inline test.
 * Returns null if no fallback works — triggers escalation path.
 */
function findWorkingFallback(
  pageUrl: string,
  fallbacks: string[]
): string | null {
  for (const fallback of fallbacks) {
    try {
      console.log(`[heal] Trying fallback: ${fallback}`);

      // Write a minimal inline Playwright script to test the locator
      const script = `
        const { chromium } = require('@playwright/test');
        (async () => {
          const browser = await chromium.launch();
          const page = await browser.newPage();
          await page.goto('${pageUrl}');
          const el = await page.${fallback}.first();
          const visible = await el.isVisible().catch(() => false);
          await browser.close();
          process.exit(visible ? 0 : 1);
        })();
      `;

      const tmpScript = path.join(ROOT, '.heal-check.cjs');
      fs.writeFileSync(tmpScript, script);
      execSync(`node ${tmpScript}`, { stdio: 'pipe' });
      fs.unlinkSync(tmpScript);

      console.log(`[heal] ✅ Working fallback found: ${fallback}`);
      return fallback;
    } catch {
      // This fallback did not resolve — try the next one
      continue;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Step 4a — Rewrite the POM file with the healed locator
// ---------------------------------------------------------------------------

/**
 * Opens the POM TypeScript file, finds the line containing the broken selector,
 * replaces it with the healed selector, and prepends a healing comment.
 *
 * Only the single broken locator line is touched — no other code is modified.
 */
function rewritePomLocator(
  pageClass: string,
  locatorName: string,
  brokenSelector: string,
  healedSelector: string
): void {
  const registry: Registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
  const relativeFile = (registry[pageClass] as { _file?: string })._file;

  if (!relativeFile) {
    throw new Error(`[heal] No _file entry in registry for ${pageClass}`);
  }

  const pomPath = path.join(ROOT, relativeFile);
  const source = fs.readFileSync(pomPath, 'utf-8');
  const lines = source.split('\n');

  // Find the line that assigns this locator (matches the locator name + broken selector)
  const targetIndex = lines.findIndex(
    line => line.includes(`this.${locatorName}`) && line.includes(brokenSelector)
  );

  if (targetIndex === -1) {
    throw new Error(
      `[heal] Could not find locator line for ${locatorName} in ${relativeFile}`
    );
  }

  const today = new Date().toISOString().split('T')[0];
  const healComment = `    // Healed ${today}: '${brokenSelector}' broke — replaced with resilient selector`;
  const healedLine = lines[targetIndex].replace(brokenSelector, healedSelector);

  // Insert the comment above the healed line
  lines.splice(targetIndex, 1, healComment, healedLine);

  fs.writeFileSync(pomPath, lines.join('\n'), 'utf-8');
  console.log(`[heal] Rewrote ${relativeFile} — locator: ${locatorName}`);
}

// ---------------------------------------------------------------------------
// Step 4b — Update registry.json with new primary + history entry
// ---------------------------------------------------------------------------

/**
 * Promotes the healed selector to primary in the registry,
 * moves the broken selector to fallbacks (preserving it for future reference),
 * and appends a healingHistory entry with date + reason.
 */
function updateRegistry(
  pageClass: string,
  locatorName: string,
  brokenSelector: string,
  healedSelector: string
): void {
  const registry: Registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
  const entry = registry[pageClass][locatorName] as RegistryEntry;

  const historyEntry: HealingHistoryEntry = {
    date: new Date().toISOString().split('T')[0],
    broken: brokenSelector,
    fixed: healedSelector,
    reason: 'Auto-healed by heal.ts — primary selector stopped resolving on live page',
  };

  // Promote healed selector to primary; keep broken as a fallback for history
  entry.healingHistory.push(historyEntry);
  entry.primary = healedSelector;

  // Add broken to fallbacks only if not already present
  if (!entry.fallbacks.includes(brokenSelector)) {
    entry.fallbacks.push(brokenSelector);
  }

  fs.writeFileSync(REGISTRY_PATH, JSON.stringify(registry, null, 2), 'utf-8');
  console.log(`[heal] Updated registry for ${pageClass}.${locatorName}`);
}

// ---------------------------------------------------------------------------
// Step 5a — Write healing log entry
// ---------------------------------------------------------------------------

/**
 * Appends a markdown entry to healing-log/healing-YYYY-MM-DD.md.
 * Creates the file if it does not exist for today's date.
 * Each run appends — multiple heals in one day accumulate in the same file.
 */
function writeHealingLog(results: HealResult[]): void {
  const today = new Date().toISOString().split('T')[0];
  const logPath = path.join(HEALING_LOG_DIR, `healing-${today}.md`);
  const timestamp = new Date().toISOString().replace('T', ' ').split('.')[0];

  let content = `\n## Healing Run — ${timestamp}\n\n`;

  for (const result of results) {
    if (result.status === 'healed') {
      content += `**${result.pageClass}.${result.locatorName}** ✅\n\n`;
      content += `| | Selector |\n|---|---|\n`;
      content += `| Broken | \`${result.brokenSelector}\` |\n`;
      content += `| Healed | \`${result.healedSelector}\` |\n\n`;
    } else if (result.status === 'failed') {
      content += `**${result.pageClass}.${result.locatorName}** ❌ NEEDS_MANUAL_REVIEW\n\n`;
      content += `> ${result.reason}\n\n`;
    }
  }

  // Append to today's log (create if first entry today)
  const existing = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf-8') : `# Healing Log — ${today}\n`;
  fs.writeFileSync(logPath, existing + content, 'utf-8');
  console.log(`[heal] Log written to healing-log/healing-${today}.md`);
}

// ---------------------------------------------------------------------------
// Step 5b — Output PR payload for CI
// ---------------------------------------------------------------------------

/**
 * Writes a JSON file that the CI heal job reads to construct the GitHub PR.
 * Contains the branch name, PR title, and body with healing summary.
 * The CI workflow uses this to call the GitHub MCP server's create_pull_request.
 */
function writePrPayload(results: HealResult[]): void {
  const today = new Date().toISOString().split('T')[0];
  const healed = results.filter(r => r.status === 'healed');

  if (healed.length === 0) return;

  const branchName = `heal/${healed.map(r => r.locatorName).join('-')}-${today}`;

  const prBody = [
    '## Auto-Heal Summary',
    '',
    '| POM | Locator | Broken | Healed |',
    '|---|---|---|---|',
    ...healed.map(
      r => `| ${r.pageClass} | ${r.locatorName} | \`${r.brokenSelector}\` | \`${r.healedSelector}\` |`
    ),
    '',
    `Generated by \`scripts/heal.ts\` on ${today}`,
  ].join('\n');

  const payload = {
    branch: branchName,
    title: `[Auto-Heal] Fix broken locator(s): ${healed.map(r => r.locatorName).join(', ')}`,
    body: prBody,
    files: [
      ...healed.map(r => {
        const registry: Registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
        return (registry[r.pageClass] as { _file?: string })._file;
      }),
      'locator-registry/registry.json',
      `healing-log/healing-${today}.md`,
    ].filter(Boolean),
  };

  const payloadPath = path.join(ROOT, '.heal-pr-payload.json');
  fs.writeFileSync(payloadPath, JSON.stringify(payload, null, 2), 'utf-8');
  console.log(`[heal] PR payload written to .heal-pr-payload.json`);
}

// ---------------------------------------------------------------------------
// Main — orchestrates all steps
// ---------------------------------------------------------------------------

/**
 * Entry point. Runs the full healing loop for every failed test in the last run.
 * Exits with code 0 if all failures were healed or had no locator cause.
 * Exits with code 1 if any locator could not be healed (triggers CI escalation).
 */
async function main(): Promise<void> {
  console.log('[heal] Starting self-healing locator run...\n');

  const failedTests = readFailedTests();
  if (failedTests.length === 0) {
    process.exit(0);
  }

  const registry: Registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf-8'));
  const results: HealResult[] = [];

  for (const testEntry of failedTests) {
    console.log(`\n[heal] Processing: ${testEntry.title}`);

    // Step 2: identify broken locator
    const broken = extractBrokenLocator(testEntry);
    if (!broken) {
      console.log('[heal] Skipping — failure is not a locator issue.');
      continue;
    }

    const { pageClass, locatorName, brokenSelector } = broken;
    const pageUrl = (registry[pageClass] as { _url?: string })._url ?? '';
    const entry = registry[pageClass][locatorName] as RegistryEntry;

    // Step 3: find a working fallback
    const healedSelector = findWorkingFallback(pageUrl, entry.fallbacks);

    if (!healedSelector) {
      console.error(`[heal] ❌ No working fallback for ${pageClass}.${locatorName}`);
      results.push({
        pageClass,
        locatorName,
        brokenSelector,
        healedSelector: null,
        status: 'failed',
        reason: 'All fallback selectors failed on live page — manual review required',
      });
      continue;
    }

    // Step 4: rewrite POM + update registry
    rewritePomLocator(pageClass, locatorName, brokenSelector, healedSelector);
    updateRegistry(pageClass, locatorName, brokenSelector, healedSelector);

    results.push({
      pageClass,
      locatorName,
      brokenSelector,
      healedSelector,
      status: 'healed',
      reason: 'Healed via fallback selector from registry',
    });
  }

  // Step 5: write log + PR payload
  writeHealingLog(results);
  writePrPayload(results);

  const failedHeals = results.filter(r => r.status === 'failed');
  if (failedHeals.length > 0) {
    console.error(`\n[heal] ${failedHeals.length} locator(s) could not be healed — see healing log.`);
    process.exit(1);
  }

  console.log(`\n[heal] ✅ All locators healed successfully.`);
  process.exit(0);
}

main().catch(err => {
  console.error('[heal] Unexpected error:', err);
  process.exit(1);
});
