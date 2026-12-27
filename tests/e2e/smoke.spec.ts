import { test, expect, openFromSidebar } from './fixtures';

// Every sidebar page an admin can open: label, URL path, and something only that page shows.
const ADMIN_PAGES = [
  { label: 'Data Entry', path: 'data-entry', shows: '.stepper' },
  { label: 'Plan Daily', path: 'plan-daily', shows: '.page-title:text-is("Plan Daily")' },
  { label: 'Dashboards', path: 'dashboards', shows: '.page-title:text-is("Daily Plan vs Actual")' },
  { label: 'Setting', path: 'setting', shows: '.page-title:text-is("Setting")' },
];

// Tabs of the Setting page (they used to be menu items): label, old path, the tab's own title.
const SETTING_TABS = [
  { tab: 'Rigs', oldPath: 'rigs', title: 'Drill Rigs' },
  { tab: 'Operators', oldPath: 'operators', title: 'Operators' },
  { tab: 'Reason Codes', oldPath: 'reason-codes', title: 'Reference Codes' },
];

// Dashboard tabs: button label, page title, and how many echarts canvases it draws (0 = SVG/table only).
const DASHBOARD_TABS = [
  { tab: 'Daily Plan', title: 'Daily Plan vs Actual', canvases: 3 },
  { tab: 'Blast', title: 'Blast Volume Plan vs Actual', canvases: 1 },
  { tab: 'Fuel', title: 'Fuel Dashboard', canvases: 2 },
  { tab: 'DT Report', title: 'Down Time Report', canvases: 0 },
];

test.describe('admin', () => {
  test('lands on Data Entry for the latest week', async ({ page, signIn }) => {
    await signIn('admin');
    await expect(page).toHaveURL(/\/data-entry$/);
    await expect(page.locator('.stepper .step')).toHaveCount(4);
    await expect(page.locator('.week-pick-id')).toHaveText('Week 16');
  });

  test('sees only the admin menu', async ({ page, signIn }) => {
    await signIn('admin');
    await expect(page.locator('.sb-link > span:first-child')).toHaveText(ADMIN_PAGES.map((p) => p.label), {
      useInnerText: true,
    });
  });

  for (const p of ADMIN_PAGES) {
    test(`opens ${p.label}`, async ({ page, signIn }) => {
      await signIn('admin');
      await openFromSidebar(page, p.label);
      await expect(page).toHaveURL(new RegExp(`/${p.path}$`));
      await expect(page.locator(p.shows).first()).toBeVisible();
    });
  }

  test('Setting holds Rigs, Operators and Reason Codes as tabs', async ({ page, signIn }) => {
    await signIn('admin');
    await openFromSidebar(page, 'Setting');
    await expect(page.locator('.seg button')).toHaveText(SETTING_TABS.map((t) => t.tab));
    // Rigs first.
    await expect(page.locator('.page-title').nth(1)).toHaveText('Drill Rigs');
    for (const t of SETTING_TABS) {
      await page.locator('.seg button', { hasText: t.tab }).click();
      await expect(page.locator('.page-title').nth(1)).toHaveText(t.title);
      await expect(page.locator('.seg button[data-active="true"]')).toHaveText(t.tab);
    }
  });

  for (const t of SETTING_TABS) {
    test(`the old ${t.oldPath} link opens Setting on ${t.tab}`, async ({ page, signIn }) => {
      await signIn('admin');
      // Within the app, as from a bookmark (a fresh load lands on Data Entry after sign-in).
      await page.evaluate((p) => history.pushState({}, '', p), `/vue-drill/${t.oldPath}`);
      await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')));
      await expect(page).toHaveURL(new RegExp(`/setting\\?tab=${t.oldPath}$`));
      await expect(page.locator('.page-title').nth(1)).toHaveText(t.title);
    });
  }
});

test.describe('manager', () => {
  test('lands on the Daily Plan dashboard and has no admin pages', async ({ page, signIn }) => {
    await signIn('manager');
    await expect(page).toHaveURL(/\/dashboards$/);
    await expect(page.locator('.page-title')).toHaveText('Daily Plan vs Actual');
    for (const adminOnly of ['Data Entry', 'Plan Daily', 'Setting', 'Rigs', 'Operators', 'Reason Codes']) {
      await expect(page.locator('.sb-link').filter({ has: page.getByText(adminOnly, { exact: true }) })).toHaveCount(0);
    }
  });

  for (const t of DASHBOARD_TABS) {
    test(`dashboard tab ${t.tab} renders`, async ({ page, signIn }) => {
      await signIn('manager');
      await page.locator('.seg button', { hasText: new RegExp(`^${t.tab}$`) }).click();
      await expect(page.locator('.page-title').first()).toHaveText(t.title);
      if (t.canvases > 0) {
        await expect
          .poll(() => page.locator('.main canvas').evaluateAll((cs) => cs.filter((c) => (c as HTMLCanvasElement).width > 0).length))
          .toBeGreaterThanOrEqual(t.canvases);
      }
    });
  }

  test('DT Report tab shows its title once', async ({ page, signIn }) => {
    // Known bug, found 30/11/2026: the tab embeds DownTimeReportPage.vue, which has its own
    // page head, so "Down Time Report / สรุปข้อมูลเวลาหยุดทำงาน" appears twice. Remove once fixed.
    test.fail();
    await signIn('manager');
    await page.locator('.seg button', { hasText: /^DT Report$/ }).click();
    await expect(page.getByRole('heading', { name: 'Down Time Report' })).toHaveCount(1);
  });
});
