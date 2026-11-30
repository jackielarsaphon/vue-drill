import { test as base, expect, type Page } from '@playwright/test';

export type Role = 'admin' | 'manager';

const USERS: Record<Role, { username: string; display_name: string; role: Role }> = {
  admin: { username: 'admin', display_name: 'Admin User', role: 'admin' },
  manager: { username: 'manager', display_name: 'Site Manager', role: 'manager' },
};

type Fixtures = {
  /** JS errors seen in the page. Every test fails if this is not empty at the end. */
  browserErrors: string[];
  /** Opens the app signed in as `role` (demo data, no real login). */
  signIn: (role: Role) => Promise<void>;
};

export const test = base.extend<Fixtures>({
  browserErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });

      // Safety net: the suite runs on demo data and must never reach the real database.
      await page.route(/\.supabase\.(co|in)\//, (route) => {
        errors.push(`blocked Supabase request: ${route.request().url()}`);
        return route.abort();
      });
      // Web fonts are not under test; answer locally so runs work offline and stay fast.
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
        route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
      );

      await use(errors);
      expect(errors, 'errors in the browser during the test').toEqual([]);
    },
    { auto: true },
  ],

  signIn: async ({ page }, use) => {
    await use(async (role) => {
      // The app restores a signed-in user from this session entry on load.
      await page.addInitScript((user) => {
        sessionStorage.setItem('tdl-demo-session', JSON.stringify(user));
      }, USERS[role]);
      await page.goto('./');
      await expect(page.locator('.sb-link').first()).toBeVisible();
    });
  },
});

export { expect };

/** Clicks an item in the left sidebar by its label. */
export async function openFromSidebar(page: Page, label: string) {
  await page.locator('.sb-link').filter({ has: page.getByText(label, { exact: true }) }).click();
}
