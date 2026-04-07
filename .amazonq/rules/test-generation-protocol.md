# AI Test Generation Protocol

This rule file defines the exact process Amazon Q must follow when generating
Playwright test files for any new page or user story in this project.
It is automatically loaded as context for every chat and inline request.

---

## Trigger Phrases

Activate this protocol when the user says any of:
- "generate tests for [page/URL]"
- "point AI at [URL]"
- "create POM for [page]"
- "write spec from this user story / Jira ticket"
- "add negative cases for [page]"

---

## Step 1 — Live Page Inspection

Before writing any code, always navigate to the target page and take a snapshot:

```
browser_navigate  → target URL
browser_snapshot  → read full ARIA tree
```

From the snapshot extract:
- Every `textbox`, `combobox`, `checkbox`, `radio`, `button`, `link` with its ref and accessible name
- Required field markers (look for `*` in label text or `[required]` attribute)
- Validation hints (email, password, numeric patterns visible in label or placeholder)
- Current URL and page title for the goto() method
- Any cookie/consent banners that need dismissal before interaction

---

## Step 2 — POM Class Generation Rules

### File location
`pages/<PageName>Page.ts`

### Naming convention
- Class: `<PageName>Page`  (e.g. `CheckoutPage`, `LoginPage`)
- File:  `pages/<PageName>Page.ts`

### Exact class structure to follow — match SauceDemoPage.ts style precisely

```typescript
import { Page, Locator, expect } from '@playwright/test';
import { <PageName>Data } from '../tests/data/<pageName>Data';

export class <PageName>Page {
  // --- Locators (private readonly, one per interactive element) ---
  private readonly <locatorName>: Locator;

  // Constructor: receives Playwright Page, assigns all locators
  constructor(private readonly page: Page) {
    // Locator priority order (most resilient first):
    // 1. getByRole()       — semantic, survives DOM restructuring
    // 2. getByLabel()      — form fields with visible labels
    // 3. getByPlaceholder()— inputs with placeholder text
    // 4. getByText()       — buttons/links with visible text
    // 5. locator('[data-test="..."]') — stable test IDs if present
    // 6. locator('css')    — last resort only
  }

  // --- Public methods (one action per method, typed parameters) ---
}
```

### Locator selection rules
- ALWAYS prefer `getByRole` + `getByLabel` + `getByPlaceholder` over CSS
- NEVER use `nth()` unless the element has no other distinguishing attribute
- NEVER use XPath
- If `data-test` attribute exists on an element, use it as primary locator

### Required methods every POM must have
| Method | Purpose |
|--------|---------|
| `goto()` | Navigates to the page URL |
| `dismissCookieBanner()` | Clicks consent button if visible (always guard with isVisible check) |

---

## Step 3 — Data File Generation Rules

### File location
`tests/data/<pageName>Data.ts`

### Structure — always export both interface AND const

```typescript
import { TestData } from './types';

// Interface extends base TestData for type consistency across all data files
export interface <PageName>Data extends TestData {
  // one typed field per form input
}

// Happy-path test data (realistic values, not "test123")
export const <pageName>TestData: <PageName>Data = { ... };

// Negative / edge-case data — always generate alongside happy path
export const <pageName>NegativeCases: Record<string, Partial<<PageName>Data>> = {
  emptyRequired:   { ... },   // all required fields blank
  invalidEmail:    { ... },   // malformed email if email field exists
  passwordTooShort:{ ... },   // below min length if password field exists
  sqlInjection:    { ... },   // basic injection string in text fields
  xssPayload:      { ... },   // <script> tag in text fields
  boundaryMax:     { ... },   // max-length strings in all text fields
};
```

### Negative case inference rules
Infer negative cases from the snapshot:
- Field label contains `*`          → generate `emptyRequired` case
- Field label/placeholder has `email`→ generate `invalidEmail` case
- Field label has `password`         → generate `passwordTooShort` + `passwordMismatch`
- Field is a number input            → generate `negativeNumber` + `decimalBoundary`
- Field has visible max-length hint  → generate `boundaryMax` case

---

## Step 4 — Spec File Generation Rules

### File location
`tests/<pageName>.spec.ts`

### Structure — match sauceDemo.spec.ts style precisely

```typescript
import { test, expect } from '@playwright/test';
import { <PageName>Page } from '../pages/<PageName>Page';
import { <pageName>TestData, <pageName>NegativeCases } from './data/<pageName>Data';

test.describe('<Page display name>', () => {
  let page<Name>: <PageName>Page;

  // beforeEach: instantiate POM, navigate, dismiss any banners
  test.beforeEach(async ({ page }) => {
    page<Name> = new <PageName>Page(page);
    await page<Name>.goto();
    await page<Name>.dismissCookieBanner();
  });

  // Happy path test — always first
  test('should complete [main flow] successfully', async ({ page }) => { ... });

  // Negative tests — one per negative case in the data file
  test('should show error for empty required fields', async ({ page }) => { ... });
  test('should reject invalid email format', async ({ page }) => { ... });
  // ... one test per negative case
});
```

### Assertion rules
- Always assert URL after navigation (`expect(page).toHaveURL(...)`)
- Always assert visible success/error message text after form submission
- Use `toContainText` not `toHaveText` for partial message matching
- Never assert on CSS classes — assert on visible text or ARIA state

---

## Step 5 — Post-Generation Checklist

After generating all 3 files, verify:
- [ ] All imports resolve (no missing paths)
- [ ] Interface extends `TestData` from `tests/data/types.ts`
- [ ] Every locator in the POM has a corresponding entry in `locator-registry/registry.json`
- [ ] Negative cases cover every required field found in the snapshot
- [ ] Spec `beforeEach` calls both `goto()` and `dismissCookieBanner()`
- [ ] No hardcoded credentials — all test values live in the data file

---

## Jira / User Story Input Format

When the user provides a user story instead of a URL, extract:
- **Actor** → maps to test user role / data set
- **Action** → maps to POM method names
- **Outcome** → maps to assertion in the spec

Example:
> "As a farmer, I want to register with my email so that I can access the dashboard"
→ Actor: farmer → data file gets `role: 'farmer'`
→ Action: register with email → methods: `clickRegisterWithEmail()`, `fillRegistrationForm()`
→ Outcome: access dashboard → assertion: `expect(page).toHaveURL(/dashboard/)`
