import { test as base } from '@playwright/test';
import { SauceDemoPage } from '../../pages/SauceDemoPage';
import { InventoryPage } from '../../pages/InventoryPage';
import { MCPDemoPage } from '../../pages/MCPDemoPage';
import { XFarmRegistrationPage } from '../../pages/XFarmRegistrationPage';

/**
 * Typed fixture map — one property per POM class.
 *
 * Specs that use these fixtures receive fully-instantiated page objects
 * as typed parameters instead of calling `new PageClass(page)` in every
 * beforeEach. This keeps specs clean and makes the AI generation protocol's
 * output consistent — generated specs always import from this fixture file.
 *
 * Usage in a spec:
 *   import { test } from '../fixtures';
 *   test('my test', async ({ sauceDemoPage }) => { ... });
 */
type Fixtures = {
  /** SauceDemo login + checkout page object */
  sauceDemoPage: SauceDemoPage;

  /** SauceDemo inventory / product listing page object */
  inventoryPage: InventoryPage;

  /** MCP demo page object (sort + cart interactions) */
  mcpDemoPage: MCPDemoPage;

  /** xFarm registration flow page object */
  xFarmRegistrationPage: XFarmRegistrationPage;
};

/**
 * Extended test function with all project page objects pre-wired as fixtures.
 *
 * Each fixture is scoped to 'test' (default) — a fresh instance is created
 * per test, matching Playwright's page isolation model.
 */
export const test = base.extend<Fixtures>({
  /**
   * Provides a SauceDemoPage instance bound to the current test's page.
   * The fixture does NOT call goto() — navigation is the spec's responsibility
   * so tests can control their own starting state.
   */
  sauceDemoPage: async ({ page }, use) => {
    await use(new SauceDemoPage(page));
  },

  /**
   * Provides an InventoryPage instance bound to the current test's page.
   * Requires the test to be already logged in (use sauceDemoPage.login() first
   * or load auth state via storageState in playwright.config.ts).
   */
  inventoryPage: async ({ page }, use) => {
    await use(new InventoryPage(page));
  },

  /**
   * Provides an MCPDemoPage instance bound to the current test's page.
   * Same auth requirement as inventoryPage.
   */
  mcpDemoPage: async ({ page }, use) => {
    await use(new MCPDemoPage(page));
  },

  /**
   * Provides an XFarmRegistrationPage instance bound to the current test's page.
   * The fixture does NOT call goto() or dismissCookieBanner() — the spec's
   * beforeEach is responsible for setup so tests can start from different states.
   */
  xFarmRegistrationPage: async ({ page }, use) => {
    await use(new XFarmRegistrationPage(page));
  },
});

/**
 * Re-export expect so specs only need one import line:
 *   import { test, expect } from '../fixtures';
 */
export { expect } from '@playwright/test';
