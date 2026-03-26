# Playwright SDET Framework

End-to-end test automation framework for [SauceDemo](https://www.saucedemo.com) built with Playwright and TypeScript using the Page Object Model pattern. Enhanced with AI-assisted automation via Amazon Q, Playwright CLI, and Playwright MCP server.

---

## Project Structure

```
├── pages/
│   ├── SauceDemoPage.ts       # Login, cart, checkout POM
│   └── InventoryPage.ts       # Inventory, sort, cart POM
├── tests/
│   ├── sauceDemo.spec.ts      # Full 8-step checkout flow
│   └── inventory.spec.ts      # Sort + add to cart flow
├── .amazonq/
│   ├── rules/                 # Amazon Q agent rules (auto-loaded)
│   │   ├── SKILL.md           # Playwright CLI full command reference
│   │   ├── playwright.md      # Project-specific agent config
│   │   ├── references/        # Advanced task references
│   │   │   ├── request-mocking.md
│   │   │   ├── running-code.md
│   │   │   ├── session-management.md
│   │   │   ├── storage-state.md
│   │   │   ├── test-generation.md
│   │   │   ├── tracing.md
│   │   │   └── video-recording.md
│   └── mcp.json               # MCP server config (Playwright + GitHub)
├── .github/
│   └── workflows/
│       └── playwright.yml     # CI/CD pipeline
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

---

## Getting Started

```bash
npm install
npx playwright install
npx playwright test
```

---

## Scripts

| Command | Description |
|---|---|
| `npx playwright test` | Run all tests headless |
| `npx playwright test --headed` | Run with visible browser |
| `npx playwright test --ui` | Open Playwright UI mode |
| `npx playwright test --debug` | Step through tests |
| `npx playwright show-report` | Open HTML test report |
| `npx playwright codegen https://www.saucedemo.com` | Record and generate test code |

---

## Browsers

Tests run across 4 browsers configured in `playwright.config.ts`:

- Chromium
- Firefox
- Edge
- WebKit (Safari)

---

## Page Object Model

### SauceDemoPage
Handles login, cart operations and checkout:
- `goto()` — navigate to baseURL
- `login(user, pass)` — fill credentials and assert inventory URL
- `addItemsToCart(count)` — add N items
- `assertCartCount(n)` — verify badge count
- `openCart()` — click cart and assert URL
- `checkout(first, last, zip)` — fill checkout form
- `finishOrder()` — click Finish
- `assertOrderSuccess()` — verify "Thank you" message

### InventoryPage
Handles inventory interactions:
- `sortBy(option)` — sort by `az | za | lohi | hilo`
- `addFirstItemToCart()` — add first item
- `assertCartBadge(n)` — verify badge
- `openCart()` — navigate to cart
- `assertFirstItemName(name)` — verify first item after sort
- `assertCartContains(name)` — verify item in cart

---

## AI-Assisted Automation

This framework is wired up with three layers of AI tooling:

### 1. Amazon Q (IDE Agent)
Amazon Q reads all files under `.amazonq/rules/` automatically on every chat session. This gives the agent full knowledge of:
- The Playwright CLI command reference (`SKILL.md`)
- Project-specific config — baseURL, test paths, how to run commands (`playwright.md`)
- Advanced references — mocking, tracing, video, storage, sessions, test generation

The agent can run Playwright CLI commands directly via `executeBash` — no MCP required.

### 2. Playwright CLI (`@playwright/cli`)

A token-efficient CLI tool designed for AI coding agents. Installed globally:

```bash
npm install -g @playwright/cli@latest
```

Key commands for agentic workflows:

```bash
playwright-cli open https://www.saucedemo.com --headed   # open browser
playwright-cli snapshot                                   # capture page state + element refs
playwright-cli fill e11 "standard_user"                  # fill by element ref
playwright-cli click e15                                  # click by element ref
playwright-cli screenshot --filename=login.png           # save screenshot
playwright-cli close                                      # close browser
```

Why CLI over MCP for coding agents (from [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli)):
> *CLI invocations are more token-efficient — they avoid loading large tool schemas and verbose accessibility trees into the model context, allowing agents to act through concise, purpose-built commands.*

### 3. Playwright MCP Server (`@playwright/mcp`)

MCP (Model Context Protocol) server for AI agents that need persistent browser state, live DOM inspection, and iterative reasoning. Configured in `.amazonq/mcp.json`:

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["@playwright/mcp@latest"]
    }
  }
}
```

When connected, the AI agent gets access to browser tools:
- `browser_navigate` — go to a URL
- `browser_snapshot` — capture live accessibility tree with element refs
- `browser_click` / `browser_fill_form` — interact using refs
- `browser_take_screenshot` — capture current state

When to use MCP vs CLI (from official Microsoft docs):

| | Playwright CLI | Playwright MCP |
|---|---|---|
| Best for | Coding agents, CI/CD, test generation | Exploratory automation, self-healing |
| Token cost | Low | High |
| State | Stateless commands | Persistent browser session |
| Use case | `npx playwright test`, codegen | Live AI browser control |

---

## CI/CD

GitHub Actions workflow runs on every push/PR to `main`:

```yaml
# .github/workflows/playwright.yml
- Install dependencies
- Install Playwright browsers
- Run tests across all browsers
- Upload HTML report as artifact (30 day retention)
```

---

## Configuration

`playwright.config.ts` key settings:

| Setting | Value |
|---|---|
| `baseURL` | `https://www.saucedemo.com` |
| `screenshot` | `on` (always capture) |
| `trace` | `on-first-retry` |
| `retries` | `2` on CI, `0` locally |
| `workers` | `1` |
