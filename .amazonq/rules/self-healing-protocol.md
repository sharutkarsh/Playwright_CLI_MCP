# Self-Healing Locator Protocol

This rule file defines the exact process Amazon Q must follow when a Playwright
test fails due to a broken or stale locator. It is automatically loaded as
context for every chat and inline request.

---

## Trigger Conditions

Activate this protocol when:
- A test fails with: `locator.click: Error: ... not found`
- A test fails with: `locator.fill: Timeout ... waiting for locator`
- A test fails with: `strict mode violation` (multiple elements matched)
- The user says: "heal this test", "fix broken locator", "selector broke"
- CI calls `npm run heal` after a failed test run

---

## The Healing Loop (5 Steps)

```
STEP 1: Read failure          → identify broken POM + locator name
STEP 2: Navigate + snapshot   → get live ARIA tree of the broken page
STEP 3: Match element         → find the intended element in the snapshot
STEP 4: Rewrite + verify      → update POM file, re-run the failing test
STEP 5: Commit                → update registry.json, write healing log, open PR
```

---

## Step 1 — Read the Failure

Read `test-results/.last-run.json` to find the failed test file and test name.
Read the `error-context.md` in the failed test's result directory.

Extract:
- Which spec file failed
- Which POM class and method was executing when it failed
- The exact locator expression that timed out (shown in the error stack)
- The page URL at the time of failure

---

## Step 2 — Navigate and Snapshot

Navigate to the page URL identified in Step 1.
If the page requires authentication, load `auth.json` storage state first.

```
browser_navigate → page URL from failure
browser_snapshot → capture full live ARIA tree
```

Save the snapshot for reference during matching.

---

## Step 3 — Match the Intended Element

Use the broken locator's **semantic intent** (its variable name in the POM)
to find the correct element in the live snapshot.

### Locator priority order — always try in this sequence:

| Priority | Strategy | Example |
|----------|-----------|---------|
| 1 | `getByRole` + accessible name | `getByRole('button', { name: 'Login' })` |
| 2 | `getByLabel` | `getByLabel('Email address')` |
| 3 | `getByPlaceholder` | `getByPlaceholder('Enter your email')` |
| 4 | `getByText` (exact) | `getByText('Sign in')` |
| 5 | `locator('[data-test="..."]')` | `locator('[data-test="login-btn"]')` |
| 6 | `locator('[data-testid="..."]')` | `locator('[data-testid="submit"]')` |
| 7 | CSS selector | `locator('.login-form button[type="submit"]')` — last resort |

### Matching rules
- NEVER use positional selectors like `nth(0)` unless the element is genuinely
  part of a list with no other distinguishing attribute
- NEVER use XPath
- If multiple elements match a candidate locator, add more specificity
  (scope to a parent container) rather than using `nth()`
- Prefer the highest-priority strategy that uniquely identifies the element

---

## Step 4 — Rewrite and Verify

### 4a. Update the POM file

Open the POM file identified in Step 1.
Replace ONLY the broken locator line — do not touch any other code.

Before:
```typescript
this.loginBtn = page.locator('.login-btn');  // broken — class was renamed
```

After:
```typescript
// Healed 2024-01-15: class .login-btn removed in deploy v2.3.1
// New locator uses semantic role — resilient to future CSS changes
this.loginBtn = page.getByRole('button', { name: 'Login' });
```

Always add a healing comment above the updated line with:
- Date of healing
- Reason the old locator broke (if determinable from the snapshot diff)
- Why the new locator was chosen

### 4b. Update locator-registry/registry.json

Add the old (broken) selector as a fallback entry so future healing
attempts have history to learn from:

```json
{
  "SauceDemoPage": {
    "loginBtn": {
      "primary": "getByRole('button', { name: 'Login' })",
      "fallbacks": [
        "locator('.login-btn')"
      ],
      "healingHistory": [
        {
          "date": "2024-01-15",
          "broken": "locator('.login-btn')",
          "fixed": "getByRole('button', { name: 'Login' })",
          "reason": "CSS class renamed in v2.3.1 deploy"
        }
      ]
    }
  }
}
```

### 4c. Re-run the failing test to confirm the fix

```bash
npx playwright test <spec-file> --grep "<test name>"
```

If the test passes → proceed to Step 5.
If the test still fails → repeat Step 3 with the next priority strategy.
If all 7 strategies fail → escalate: write a `NEEDS_MANUAL_REVIEW` entry
in the healing log and stop — do not open a PR with a broken fix.

---

## Step 5 — Commit and Open PR

### 5a. Write the healing log entry

Append to `healing-log/healing-YYYY-MM-DD.md`:

```markdown
## Healing Run — YYYY-MM-DD HH:MM

**Test:** `<spec file> > <test name>`
**POM:** `pages/<PageName>Page.ts`
**Locator:** `<locatorName>`

| | Selector |
|---|---|
| Broken | `locator('.old-class')` |
| Healed | `getByRole('button', { name: 'Login' })` |

**Reason:** <reason if determinable>
**Verified:** Test passed after fix ✅
```

### 5b. Commit via GitHub MCP server

Using the `@modelcontextprotocol/server-github` MCP server:

1. Create branch: `heal/<locator-name>-<YYYY-MM-DD>`
2. Commit changed files:
   - `pages/<PageName>Page.ts`
   - `locator-registry/registry.json`
   - `healing-log/healing-YYYY-MM-DD.md`
3. Open PR with title: `[Auto-Heal] Fix broken locator: <PageName>.<locatorName>`
4. PR body must include:
   - Which test was failing
   - Old vs new locator
   - Screenshot or snapshot excerpt showing the matched element
   - Link to the CI run that triggered the heal

---

## What NOT to Do

- Do NOT change any method signatures or test logic — only the locator line
- Do NOT open a PR if the healed test still fails
- Do NOT use `page.waitForTimeout()` as a healing strategy — that masks flakiness
- Do NOT commit directly to `main` or `master` — always use a heal branch + PR
- Do NOT remove fallback entries from `registry.json` — history must be preserved

---

## Escalation Path

If healing fails after exhausting all 7 locator strategies:

1. Write `NEEDS_MANUAL_REVIEW` to `healing-log/healing-YYYY-MM-DD.md`
2. Open a GitHub issue (via GitHub MCP) titled:
   `[Heal Failed] <PageName>.<locatorName> — manual review required`
3. Attach the live snapshot YAML so a human can inspect the current DOM
4. Do NOT mark the test as skipped or pending — leave it failing so CI stays red
