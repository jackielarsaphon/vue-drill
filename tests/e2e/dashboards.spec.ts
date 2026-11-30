import { test, expect, openFromSidebar } from './fixtures';

test.describe('Daily Plan dashboard', () => {
  test('Per-rig output draws again after a month with no drilling', async ({ page, signIn }) => {
    await signIn('admin');
    await openFromSidebar(page, 'Dashboards');
    await page.getByRole('button', { name: 'Daily Plan', exact: true }).click();

    const card = page.locator('.card', { hasText: 'Per-rig output' }).filter({ hasText: 'ทั้งเดือน' });
    const canvas = card.locator('.pdo-chart canvas');
    const [start, end] = [page.locator('input[type="date"]').nth(0), page.locator('input[type="date"]').nth(1)];

    // Demo data is drilled in April 2026 (Week 16).
    await expect(canvas).toHaveCount(1);

    // May has no drilling: the card says so.
    await end.fill('2026-05-10');
    await start.fill('2026-05-01');
    await expect(card.getByText('No rig output for this month.')).toBeVisible();

    // Back to April: the chart is drawn again, not left blank.
    await start.fill('2026-04-01');
    await end.fill('2026-04-17');
    await expect(card.getByText('No rig output for this month.')).toBeHidden();
    await expect(canvas).toHaveCount(1);
    const box = await canvas.boundingBox();
    expect(box?.width).toBeGreaterThan(100);
  });
});

// A percentage with no plan behind it shows a dash, not "#DIV/0!".
for (const tab of ['Daily Plan', 'Blast']) {
  test(`${tab} dashboard: no "#DIV/0!" when there is no plan`, async ({ page, signIn }) => {
    await signIn('admin');
    await openFromSidebar(page, 'Dashboards');
    await page.getByRole('button', { name: tab, exact: true }).click();
    const start = page.locator('input[type="date"]').nth(0);
    await expect(start).toBeVisible();
    // May 2026 has no demo plan, so every percentage has nothing to divide by.
    await page.locator('input[type="date"]').nth(1).fill('2026-05-10');
    await start.fill('2026-05-01');
    await expect(page.locator('table').first()).toBeVisible();
    await expect(page.getByText('#DIV/0!')).toHaveCount(0);
    await expect(page.locator('td', { hasText: /^—$/ }).first()).toBeVisible();
  });
}
