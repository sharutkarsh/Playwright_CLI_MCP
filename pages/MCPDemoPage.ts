import { Page, Locator, expect } from '@playwright/test';

export class MCPDemoPage {
  private readonly sortDropdown: Locator;
  private readonly addToCartButtons: Locator;
  private readonly cartBadge: Locator;
  private readonly cartLink: Locator;

  constructor(private readonly page: Page) {
    this.sortDropdown = page.locator('[data-test="product-sort-container"]');
    this.addToCartButtons = page.locator('button[data-test*="add-to-cart"]');
    this.cartLink = page.locator('.shopping_cart_link');
    this.cartBadge = this.cartLink.locator('.shopping_cart_badge');
  }

  async sortBy(option: 'az' | 'za' | 'lohi' | 'hilo') {
    await this.sortDropdown.selectOption(option);
  }

  async addFirstItemToCart() {
    await this.addToCartButtons.first().click();
  }

  async assertCartBadge(expected: number) {
    await expect(this.cartBadge).toHaveText(String(expected));
  }

  async openCart() {
    await this.cartLink.click();
    await expect(this.page).toHaveURL('/cart.html');
  }
}
