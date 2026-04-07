import { test } from '@playwright/test';
import { SauceDemoPage } from '../pages/SauceDemoPage';
import { MCPDemoPage } from '../pages/MCPDemoPage';

test.describe('MCP Demo', () => {
  let demoPage: SauceDemoPage;
  let mcpPage: MCPDemoPage;

  test.beforeEach(async ({ page }) => {
    demoPage = new SauceDemoPage(page);
    mcpPage = new MCPDemoPage(page);
    await demoPage.goto();
    await demoPage.login('standard_user', 'secret_sauce');
  });

  test('sort by price low to high, add first item and verify cart badge shows 1', async () => {
    await mcpPage.sortBy('lohi');
    await mcpPage.addFirstItemToCart();
    await mcpPage.assertCartBadge(1);
  });
});
