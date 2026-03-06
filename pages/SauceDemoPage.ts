import { Page, Locator, expect, test, TestInfo } from '@playwright/test';

export class SauceDemoPage {
    readonly page: Page;
    readonly testInfo: TestInfo;

    readonly usernameInput: Locator;
    readonly passwordInput: Locator;
    readonly loginButton: Locator;
    readonly addToCartButtons: Locator;
    readonly cartLink: Locator;
    readonly cartBadge: Locator;
    readonly checkoutButton: Locator;
    readonly firstNameInput: Locator;
    readonly lastNameInput: Locator;
    readonly postalCodeInput: Locator;
    readonly continueButton: Locator;
    readonly finishButton: Locator;
    readonly successHeader: Locator;

    constructor(page: Page) {
        this.page = page;
        this.testInfo = test.info();

        this.usernameInput = page.getByPlaceholder('Username');
        this.passwordInput = page.getByPlaceholder('Password');
        this.loginButton = page.getByRole('button', { name: 'Login' });

        this.addToCartButtons = page.locator('button[data-test*="add-to-cart"]');
        this.cartLink = page.locator('.shopping_cart_link');
        this.cartBadge = this.cartLink.locator('.shopping_cart_badge');

        this.checkoutButton = page.getByRole('button', { name: 'Checkout' });
        this.firstNameInput = page.getByPlaceholder('First Name');
        this.lastNameInput = page.getByPlaceholder('Last Name');
        this.postalCodeInput = page.getByPlaceholder('Zip/Postal Code');
        this.continueButton = page.getByRole('button', { name: 'Continue' });
        this.finishButton = page.getByRole('button', { name: 'Finish' });
        this.successHeader = page.locator('[data-test="complete-header"]');
    }

    private async takeScreenshot(name: string) {
        await this.testInfo.attach('02-login', {
            body: await this.page.screenshot({
                path: `screens/${name}.png`,
                fullPage: true,
            }),
            contentType: 'image/png',
        });
    }

    async goto() {
        await test.step('Navigate to SauceDemo homepage', async () => {
            await this.page.goto('/'); // uses baseURL from config
            await this.takeScreenshot('screens/01-goto.png');
        });
    }

    async login(username: string, password: string) {
        await test.step('Login with valid user', async () => {
            await this.usernameInput.fill(username);
            await this.passwordInput.fill(password);
            await this.loginButton.click();
            const presentURL= this.page.url();
            await expect(presentURL.toString()).toContain('inventory');
            await this.takeScreenshot('screens/02-login.png');
        });
    }

    async addItemsToCart(count: number) {
        await test.step(`Add ${count} items to cart`, async () => {
            for (let i = 0; i < count; i++) {
                await this.addToCartButtons.nth(i).click();
                await this.takeScreenshot(`screens/03-add-item-${i + 1}.png`);
            }
        });
    }

    async openCart() {
        await test.step('Open cart page', async () => {
            await this.cartLink.click();
            await expect(this.page).toHaveURL('/cart.html');
            await this.takeScreenshot('screens/04-open-cart.png');
        });
    }

    async assertCartCount(expectedCount: number) {
        await test.step('Assert cart item count', async () => {
            await expect(this.cartBadge).toHaveText(String(expectedCount));
            await this.takeScreenshot('screens/05-assert-cart-count.png');
        });
    }

    async checkout(firstName: string, lastName: string, postalCode: string) {
        await test.step('Checkout with customer details', async () => {
            await this.checkoutButton.click();
            await this.firstNameInput.fill(firstName);
            await this.lastNameInput.fill(lastName);
            await this.postalCodeInput.fill(postalCode);
            await this.continueButton.click();
            await this.takeScreenshot('screens/06-checkout.png');
        });
    }

    async finishOrder() {
        await test.step('Finish order', async () => {
            await this.finishButton.click();
            await this.takeScreenshot('screens/07-finish-order.png');
        });
    }

    async assertOrderSuccess() {
        await test.step('Verify order success', async () => {
            await expect(this.successHeader).toContainText('Thank you');
            await this.takeScreenshot('screens/08-order-success.png');
        });
    }
}
