import { test } from '@playwright/test';
import { SauceDemoPage } from '../pages/SauceDemoPage';

test.describe('SauceDemo E2E', () => {
  let demoPage: SauceDemoPage;

  test.beforeEach(async ({ page }) => {
    demoPage = new SauceDemoPage(page);
    await demoPage.goto();
  });

  test('8-step checkout flow', async () => {
    // 1. Login
    await demoPage.login('standard_user', 'secret_sauce');

    // 2–3. Add 2 items
    await demoPage.addItemsToCart(2);

    // 4. Verify cart count
    await demoPage.assertCartCount(2);

    // 5. Open cart
    await demoPage.openCart();

    // 6–7. Checkout with customer data
    await demoPage.checkout('John', 'Doe', '110001');

    // 8. Finish and assert success
    await demoPage.finishOrder();
    await demoPage.assertOrderSuccess();
  });
});
