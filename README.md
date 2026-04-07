# Playwright SDET Framework — v2

AI-augmented end-to-end test automation framework built with Playwright and TypeScript.
Uses the Page Object Model pattern, enhanced with two AI-driven features powered by
Amazon Q, Playwright MCP, and the GitHub MCP server.

---

## What's New in v2

| Feature | What it does |
|---|---|
| **AI Test Generation** | Point Amazon Q at any URL or paste a user story — it navigates the live page, reads the ARIA tree, and generates a typed POM class, data file with negative cases, and a spec file that matches existing project conventions |
| **Self-Healing Locators** | When a test fails because a selector broke, the healing loop reads the failure, navigates to the live page, tries fallback selectors from the registry, rewrites the POM, and opens a GitHub PR with the fix — automatically |

---

## Project Structure

```
playwright-sdet-test-main/
│
├── .amazonq/
│   ├── mcp.json                              # MCP server config (Playwright + GitHub)
│   └── rules/                                # Auto-loaded Amazon Q instructions
│       ├── SKILL.md                          # Full Playwright CLI command reference
│       ├── playwright.md                     # Project-specific agent config
│       ├── test-generation-protocol.md       # AI generation rules (Feature 1)
│       ├── self-healing-protocol.md          # AI healing rules (Feature 2)
│       └── references/                       # Advanced task references
│           ├── request-mocking.md
│           ├── running-code.md
│           ├── session-management.md
│           ├── storage-state.md
│           ├── test-generation.md
│           ├── tracing.md
│           └── video-recording.md
│
├── .github/
│   └── workflows/
│       └── playwright.yml                    # Two-job CI: test + heal
│
├── healing-log/                              # Dated markdown audit trail of every heal run
│   └── README.md
│
├── locator-registry/
│   └── registry.json                         # Every POM locator with primary + fallbacks
│
├── pages/                                    # Page Object Model classes
│   ├── SauceDemoPage.ts
│   ├── InventoryPage.ts
│   ├── MCPDemoPage.ts
│   └── XFarmRegistrationPage.ts
│
├── scripts/
│   └── heal.ts                               # Self-healing entry point script
│
├── tests/
│   ├── data/                                 # Typed test data files
│   │   ├── types.ts                          # Base TestData interface + NegativeCaseMap
│   │   └── xfarmRegistrationData.ts          # xFarm happy-path + negative cases
│   ├── fixtures/
│   │   └── index.ts                          # Typed Playwright fixtures for all POMs
│   ├── sauceDemo.spec.ts
│   ├── inventory.spec.ts
│   ├── mcpTest.spec.ts
│   └── xfarmRegistration.spec.ts
│
├── playwright.config.ts                      # Trace always-on, video on failure, dual reporter
├── package.json
└── tsconfig.json
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Install Playwright browsers
npx playwright install

# Run all tests
npm test

# Run with visible browser
npx playwright test --headed

# Open Playwright UI mode
npx playwright test --ui

# View the HTML report after a run
npx playwright show-report
```

---

## All Scripts

| Script | Command | What it does |
|---|---|---|
| Run all tests | `npm test` | Runs full suite headless |
| Run CI pipeline | `npm run ci` | Lint + test (used by GitHub Actions) |
| Run last failed | `npm run test:last-failed` | Re-runs only the tests that failed in the previous run |
| Heal broken locators | `npm run heal` | Reads `.last-run.json`, tries fallbacks, rewrites POMs, writes log |
| Test then heal | `npm run test:heal` | Runs tests — if any fail, immediately runs the heal script |

---

## Feature 1 — AI Test Generation

### How it works

Every file under `.amazonq/rules/` is automatically loaded as context into every
Amazon Q chat session. The `test-generation-protocol.md` rule tells Amazon Q exactly
how to generate tests for any new page without you explaining the conventions each time.

### Trigger phrases

Say any of these in the Amazon Q chat:

```
"generate tests for https://example.com/checkout"
"point AI at https://app.example.com/login"
"create POM for the password reset page"
"write spec from this user story: As a user I want to..."
"add negative cases for the registration page"
```

### What gets generated

For every new page, Amazon Q produces exactly 3 files:

**1. `pages/<PageName>Page.ts` — POM class**
- Private readonly locators for every interactive element
- Locators chosen using the priority ladder: `getByRole` → `getByLabel` → `getByPlaceholder` → `getByText` → `data-test` → CSS last resort
- `goto()` and `dismissCookieBanner()` on every class
- One typed method per user action

**2. `tests/data/<pageName>Data.ts` — typed data file**
- Interface that extends `TestData` from `tests/data/types.ts`
- Happy-path `const` with realistic values (not `test123`)
- `NegativeCases` record inferred from the snapshot — one entry per validation rule found (required fields, email format, password rules, boundary lengths)

**3. `tests/<pageName>.spec.ts` — spec file**
- `describe` → `beforeEach` (goto + dismissCookieBanner) → happy-path test → one test per negative case
- Imports from `tests/fixtures/index.ts` for typed page objects
- Assertions on URL, visible text, and ARIA state — never on CSS classes

### Jira / user story input

Amazon Q parses user stories into test structure automatically:

```
"As a farmer, I want to register with my email so that I can access the dashboard"

→ Actor:   farmer          → data file gets role: 'farmer'
→ Action:  register        → methods: clickRegisterWithEmail(), fillRegistrationForm()
→ Outcome: access dashboard → assertion: expect(page).toHaveURL(/dashboard/)
```

### Adding a new POM to the fixtures layer

After generating a new POM, register it in `tests/fixtures/index.ts` so specs
can receive it as a typed parameter:

```typescript
// 1. Import the new page class
import { CheckoutPage } from '../../pages/CheckoutPage';

// 2. Add to the Fixtures type
type Fixtures = {
  // ... existing fixtures
  checkoutPage: CheckoutPage;
};

// 3. Add the fixture implementation
export const test = base.extend<Fixtures>({
  // ... existing fixtures
  checkoutPage: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },
});
```

Then in your spec:

```typescript
import { test, expect } from '../fixtures';

test('checkout flow', async ({ checkoutPage }) => {
  await checkoutPage.goto();
  // ...
});
```

### Adding a new locator to the registry

After generating a new POM, add every locator to `locator-registry/registry.json`
so the healing script can find fallbacks if a selector breaks:

```json
"CheckoutPage": {
  "_file": "pages/CheckoutPage.ts",
  "_url": "https://example.com/checkout",
  "submitBtn": {
    "primary": "getByRole('button', { name: 'Place Order' })",
    "fallbacks": [
      "locator('[data-test=\"submit-order\"]')",
      "locator('button[type=\"submit\"]')"
    ],
    "healingHistory": []
  }
}
```

---

## Feature 2 — Self-Healing Locators

### How it works

When a test fails because a selector broke, the healing loop runs automatically
in CI (or manually locally) and attempts to fix the locator without human intervention.

```
Test fails
    ↓
heal.ts reads test-results/.last-run.json
    ↓
Extracts broken POM class + locator name from error-context.md
    ↓
Looks up fallback selectors in locator-registry/registry.json
    ↓
Navigates to the live page, tries each fallback in priority order
    ↓
Rewrites the POM file with the working selector + healing comment
    ↓
Updates registry.json (promotes healed selector to primary, keeps broken as fallback)
    ↓
Writes healing-log/healing-YYYY-MM-DD.md
    ↓
CI opens a GitHub PR on branch heal/<locator>-<date> with the fix
```

### Running the healer locally

```bash
# Run tests first so .last-run.json is populated
npm test

# Then run the healer
npm run heal

# Or do both in one command
npm run test:heal
```

### What the healer outputs

**`healing-log/healing-YYYY-MM-DD.md`** — human-readable audit entry:

```markdown
## Healing Run — 2024-01-15 14:32:01

**SauceDemoPage.loginBtn** ✅

| | Selector |
|---|---|
| Broken | `locator('.login-btn')` |
| Healed | `getByRole('button', { name: 'Login' })` |
```

**`locator-registry/registry.json`** — updated with new primary + history:

```json
"loginBtn": {
  "primary": "getByRole('button', { name: 'Login' })",
  "fallbacks": ["locator('.login-btn')"],
  "healingHistory": [
    {
      "date": "2024-01-15",
      "broken": "locator('.login-btn')",
      "fixed": "getByRole('button', { name: 'Login' })",
      "reason": "Auto-healed by heal.ts"
    }
  ]
}
```

**`.heal-pr-payload.json`** — consumed by CI to open the GitHub PR.

### Locator priority order

The healer always tries fallbacks in this order — most resilient first:

| Priority | Strategy | Survives |
|---|---|---|
| 1 | `getByRole('button', { name: '...' })` | DOM restructuring, CSS changes |
| 2 | `getByLabel('...')` | Layout changes |
| 3 | `getByPlaceholder('...')` | Class renames |
| 4 | `getByText('...')` | Attribute changes |
| 5 | `locator('[data-test="..."]')` | CSS changes |
| 6 | `locator('[data-testid="..."]')` | CSS changes |
| 7 | CSS selector | Last resort only |

### Escalation — when healing fails

If all 7 strategies fail for a locator:

1. The healer writes `NEEDS_MANUAL_REVIEW` to the healing log
2. CI opens a GitHub issue: `[Heal Failed] PageName.locatorName — manual review required`
3. The test stays failing — CI stays red — no broken fix is committed
4. The live snapshot YAML is attached to the issue so you can inspect the current DOM

### What the healer will NOT do

- Change method signatures or test logic — only the single broken locator line
- Open a PR if the healed test still fails after rewriting
- Use `waitForTimeout()` as a fix — that masks flakiness, not heals it
- Commit directly to `main` or `master` — always a heal branch + PR
- Remove entries from `healingHistory` — the audit trail is permanent

---

## CI/CD Pipeline

The GitHub Actions workflow has two jobs:

### Job 1: `test`

Runs on every push and PR to `main`/`master`.

```
Install deps → Install browsers → Run tests → Upload artifacts
```

Artifacts uploaded (always, even on failure):
- `playwright-report/` — HTML report (30 day retention)
- `test-results/` — traces, videos, screenshots, error-context.md, .last-run.json (7 day retention)

### Job 2: `heal`

Runs only when the `test` job fails due to test failures (not lint errors).

```
Download test-results → Run heal.ts → Create heal branch → Open PR
```

If healing itself fails:
- Opens a GitHub issue tagged `needs-manual-review`
- Uploads the healing log as a CI artifact

### Required GitHub secret

The heal job uses `GITHUB_TOKEN` (automatically provided by GitHub Actions) to
create branches and open PRs. No manual secret setup is needed for CI.

For local PR creation via `npm run heal`, set the token in your environment:

```bash
# Windows
set GITHUB_TOKEN=your_personal_access_token

# macOS / Linux
export GITHUB_TOKEN=your_personal_access_token
```

---

## Page Object Model

All POM classes follow the same structure — private readonly locators assigned
in the constructor, one public method per user action.

### SauceDemoPage — `pages/SauceDemoPage.ts`

Covers login, cart, and checkout on `https://www.saucedemo.com`.

| Method | What it does |
|---|---|
| `goto()` | Navigates to baseURL |
| `login(user, pass)` | Fills credentials, clicks Login, asserts inventory URL |
| `addItemsToCart(count)` | Adds N items to cart by index |
| `assertCartCount(n)` | Asserts the cart badge shows n |
| `openCart()` | Clicks cart link, asserts `/cart.html` URL |
| `checkout(first, last, zip)` | Fills checkout form and clicks Continue |
| `finishOrder()` | Clicks Finish |
| `assertOrderSuccess()` | Asserts "Thank you" message is visible |

### InventoryPage — `pages/InventoryPage.ts`

Covers product listing, sorting, and cart verification.

| Method | What it does |
|---|---|
| `sortBy(option)` | Selects sort option: `az \| za \| lohi \| hilo` |
| `addFirstItemToCart()` | Clicks Add to Cart on the first product |
| `assertCartBadge(n)` | Asserts cart badge count |
| `openCart()` | Navigates to cart |
| `assertFirstItemName(name)` | Asserts the first item name after sort |
| `assertCartContains(name)` | Asserts a named item is in the cart |

### MCPDemoPage — `pages/MCPDemoPage.ts`

Covers sort and cart badge interactions (MCP demo flow).

| Method | What it does |
|---|---|
| `sortBy(option)` | Selects sort option |
| `addFirstItemToCart()` | Adds first item |
| `assertCartBadge(n)` | Asserts badge count |
| `openCart()` | Navigates to cart |

### XFarmRegistrationPage — `pages/XFarmRegistrationPage.ts`

Covers the full registration flow on `https://app.xfarm.ag`.

| Method | What it does |
|---|---|
| `goto()` | Navigates to the login page |
| `dismissCookieBanner()` | Accepts cookies if the banner is visible |
| `clickRegisterWithEmail()` | Clicks the Register with your email button |
| `fillRegistrationForm(data)` | Fills all form fields from a `RegistrationData` object |
| `selectNationality(country)` | Selects a country from the Nationality combobox |
| `acceptTermsAndConditions()` | Checks both required consent checkboxes |
| `submitRegistration()` | Clicks the Register button |
| `isRegistrationSuccessful()` | Returns true if URL no longer contains `/signUp` |

---

## Test Data

All data files live in `tests/data/` and follow the same pattern.

### Base types — `tests/data/types.ts`

```typescript
// Every data interface extends this
export interface TestData {
  role?: string;      // user persona (e.g. 'farmer', 'admin')
  scenario?: string;  // human-readable scenario description
}

// Type for negative case maps — used alongside every happy-path data object
export type NegativeCaseMap<T extends TestData> = Record<string, Partial<T>>;
```

### Adding a new data file

```typescript
// tests/data/checkoutData.ts
import { TestData, NegativeCaseMap } from './types';

export interface CheckoutData extends TestData {
  firstName: string;
  lastName: string;
  postalCode: string;
}

export const checkoutTestData: CheckoutData = {
  firstName: 'John',
  lastName: 'Doe',
  postalCode: '110001',
};

export const checkoutNegativeCases: NegativeCaseMap<CheckoutData> = {
  emptyRequired:  { firstName: '', lastName: '', postalCode: '' },
  missingZip:     { firstName: 'John', lastName: 'Doe', postalCode: '' },
  invalidZip:     { firstName: 'John', lastName: 'Doe', postalCode: 'ABCDE' },
};
```

---

## Configuration

`playwright.config.ts` key settings:

| Setting | Value | Why |
|---|---|---|
| `baseURL` | `https://www.saucedemo.com` | Used by SauceDemo POMs calling `goto('/')` |
| `screenshot` | `on` | Visual evidence for every test, used in healing log |
| `trace` | `on` | Full trace for every run — healing script reads action log + DOM snapshots |
| `video` | `retain-on-failure` | Visual replay of broken runs without bloating CI artifacts |
| `retries` | `2` on CI, `0` local | Confirms definitive failure before heal job triggers |
| `workers` | `1` on CI, `4` local | Sequential CI logs for clean error-context parsing |
| `reporter` | `html` + `github` on CI | HTML for local review, GitHub annotations on PRs |

---

## AI Tooling Stack

```
Amazon Q (AI reasoning)
    ↕ reads .amazonq/rules/ on every session
    ↕ MCP protocol
@playwright/mcp     ←→  browser_navigate, browser_snapshot, browser_click, browser_fill_form
@modelcontextprotocol/server-github  ←→  create_branch, create_pull_request, create_issue
    ↕
Playwright Test Runner  ←→  TypeScript + POM + fixtures + CI
```

### When to use MCP vs Playwright CLI

| | Playwright MCP (`browser_*` tools) | Playwright CLI (`npx playwright`) |
|---|---|---|
| Best for | Live AI browser control, generation, healing | Running tests, codegen, reports |
| Token cost | Higher (full ARIA tree per snapshot) | Lower |
| State | Persistent browser session | Stateless |
| Use case | `browser_snapshot` → generate POM | `npx playwright test` |

---

## Browsers

Tests run across 4 browsers configured in `playwright.config.ts`:

| Browser | Device profile |
|---|---|
| Chromium | Desktop Chrome |
| Firefox | Desktop Firefox |
| Edge | Desktop Edge |
| WebKit | Desktop Safari |
