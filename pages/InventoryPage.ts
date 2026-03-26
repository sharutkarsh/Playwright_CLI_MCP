import { Page, Locator, expect } from '@playwright/test';

export class InventoryPage {
  private readonly sortDropdown: Locator;
  private readonly addToCartButtons: Locator;
  private readonly cartBadge: Locator;
  private readonly cartLink: Locator;
  private readonly itemNames: Locator;
  private readonly cartItemNames: Locator;

  constructor(private readonly page: Page) {
    this.sortDropdown = page.locator('[data-test="product-sort-container"]');
    this.addToCartButtons = page.locator('button[data-test*="add-to-cart"]');
    this.cartLink = page.locator('.shopping_cart_link');
    this.cartBadge = this.cartLink.locator('.shopping_cart_badge');
    this.itemNames = page.locator('.inventory_item_name');
    this.cartItemNames = page.locator('.cart_item .inventory_item_name');
  }

  async sortBy(option: 'az' | 'za' | 'lohi' | 'hilo') {
    await this.sortDropdown.selectOption(option);
  }

  async addFirstItemToCart() {
    await this.addToCartButtons.first().click();
  }

  async openCart() {
    await this.cartLink.click();
    await expect(this.page).toHaveURL('/cart.html');
  }

  async assertCartBadge(expected: number) {
    await expect(this.cartBadge).toHaveText(String(expected));
  }

  async assertFirstItemName(expected: string) {
    await expect(this.itemNames.first()).toHaveText(expected);
  }

  async assertCartContains(itemName: string) {
    await expect(this.cartItemNames.first()).toHaveText(itemName);
  }
}
