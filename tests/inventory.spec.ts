import { test } from '@playwright/test';
import { SauceDemoPage } from '../pages/SauceDemoPage';
import { InventoryPage } from '../pages/InventoryPage';

test.describe('Inventory', () => {
  let demoPage: SauceDemoPage;
  let inventoryPage: InventoryPage;

  test.beforeEach(async ({ page }) => {
    demoPage = new SauceDemoPage(page);
    inventoryPage = new InventoryPage(page);
    await demoPage.goto();
    await demoPage.login('standard_user', 'secret_sauce');
  });

  test('sort by price low to high, add first item and verify cart', async () => {
    await inventoryPage.sortBy('lohi');
    await inventoryPage.assertFirstItemName('Sauce Labs Onesie');
    await inventoryPage.addFirstItemToCart();
    await inventoryPage.assertCartBadge(1);
    await inventoryPage.openCart();
    await inventoryPage.assertCartContains('Sauce Labs Onesie');
  });
});
