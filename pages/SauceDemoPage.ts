import { Page, Locator, expect } from '@playwright/test';

export class SauceDemoPage {
  private readonly username: Locator;
  private readonly password: Locator;
  private readonly loginBtn: Locator;
  private readonly addToCartBtns: Locator;
  private readonly cartLink: Locator;
  private readonly cartBadge: Locator;
  private readonly checkoutBtn: Locator;
  private readonly firstName: Locator;
  private readonly lastName: Locator;
  private readonly postalCode: Locator;
  private readonly continueBtn: Locator;
  private readonly finishBtn: Locator;
  private readonly successHeader: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByPlaceholder('Username');
    this.password = page.getByPlaceholder('Password');
    this.loginBtn = page.getByRole('button', { name: 'Login' });
    this.addToCartBtns = page.locator('button[data-test*="add-to-cart"]');
    this.cartLink = page.locator('.shopping_cart_link');
    this.cartBadge = this.cartLink.locator('.shopping_cart_badge');
    this.checkoutBtn = page.getByRole('button', { name: 'Checkout' });
    this.firstName = page.getByPlaceholder('First Name');
    this.lastName = page.getByPlaceholder('Last Name');
    this.postalCode = page.getByPlaceholder('Zip/Postal Code');
    this.continueBtn = page.getByRole('button', { name: 'Continue' });
    this.finishBtn = page.getByRole('button', { name: 'Finish' });
    this.successHeader = page.locator('[data-test="complete-header"]');
  }

  async goto() {
    await this.page.goto('/');
  }

  async login(user: string, pass: string) {
    await this.username.fill(user);
    await this.password.fill(pass);
    await this.loginBtn.click();
    await expect(this.page).toHaveURL(/inventory/);
  }

  async addItemsToCart(count: number) {
    for (let i = 0; i < count; i++) {
      await this.addToCartBtns.nth(i).click();
    }
  }

  async assertCartCount(expected: number) {
    await expect(this.cartBadge).toHaveText(String(expected));
  }

  async openCart() {
    await this.cartLink.click();
    await expect(this.page).toHaveURL('/cart.html');
  }

  async checkout(first: string, last: string, zip: string) {
    await this.checkoutBtn.click();
    await this.firstName.fill(first);
    await this.lastName.fill(last);
    await this.postalCode.fill(zip);
    await this.continueBtn.click();
  }

  async finishOrder() {
    await this.finishBtn.click();
  }

  async assertOrderSuccess() {
    await expect(this.successHeader).toContainText('Thank you');
  }
}
