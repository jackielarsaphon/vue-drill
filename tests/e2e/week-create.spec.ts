import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// Demo data has one week: Week 16, 11/4/2026 → 17/4/2026. The next week runs 18/4 → 24/4.
const NEXT_DATES = '18/4/2026 → 24/4/2026';

// Data Entry jumps to the Drill log step once a week with saved patterns has loaded,
// so wait for that before choosing the "Week header" step.
async function openWeekHeader(page: Page) {
  await expect(page.locator('.entry-section').first()).toBeVisible();
  await page.locator('.stepper .step').first().click();
  await expect(page.getByRole('button', { name: 'Create next week' })).toBeVisible();
}

test.describe('Create next week', () => {
  test.beforeEach(async ({ page, signIn }) => {
    await signIn('admin');
    await openWeekHeader(page);
  });

  const weekLabel = (page: Page) => page.locator('.week-pick-id');
  const weekDates = (page: Page) => page.locator('.week-pick-dates');
  const confirmDialog = (page: Page) => page.getByRole('alertdialog', { name: 'สร้าง Week ถัดไปหรือไม่' });

  test('no week is created without a click', async ({ page }) => {
    await expect(weekLabel(page)).toHaveText('Week 16');
    // The › arrow only moves between existing weeks; it must not add one.
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
  });

  test('asks first, and Cancel creates nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'Create next week' }).click();

    const dialog = confirmDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(NEXT_DATES);
    await expect(dialog).toContainText('Pattern ที่ยังไม่ได้ระเบิดใน Week 16 จะถูกยกไป Week ใหม่');

    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
    await expect(dialog).toBeHidden();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
  });

  test('closing the popup with × creates nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'Close' }).click();
    await expect(confirmDialog(page)).toBeHidden();
    await expect(weekLabel(page)).toHaveText('Week 16');
  });

  test('creates the week after confirming', async ({ page }) => {
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();

    await expect(confirmDialog(page)).toBeHidden();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(weekDates(page)).toHaveText(NEXT_DATES);
    await expect(page.locator('.week-status')).toHaveText('draft');
  });

  test('cannot create a second week over the same dates', async ({ page }) => {
    // Create Week 17, then go back to Week 16 and try again.
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');

    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await openWeekHeader(page);
    await page.getByRole('button', { name: 'Create next week' }).click();

    const dialog = confirmDialog(page);
    await expect(dialog).toContainText('ช่วงวันที่นี้มี Week 17');
    await expect(dialog).toContainText('สร้างซ้ำไม่ได้');
    await expect(dialog.getByRole('button', { name: 'สร้าง Week' })).toBeDisabled();

    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17'); // still only one week after 16
  });

  test('a week with only carried patterns opens on the Drill log once its header is confirmed', async ({ page }) => {
    const activeStep = page.locator('.stepper .step[data-state="active"] .step-label');

    // A new week holds only the patterns carried from Week 16, and starts on its header.
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(activeStep).toHaveText('Week header');
    await expect(page.locator('.stepper .step').nth(1).locator('.step-meta')).not.toHaveText(/^0 patterns/);

    // This click often lands while the new week is still loading; the page must still
    // stay on Blast patterns rather than jump to the Drill log when the load finishes.
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await expect(activeStep).toHaveText('Blast patterns');
    await page.waitForTimeout(500); // longer than the demo load (80 ms)
    await expect(activeStep).toHaveText('Blast patterns');

    // Opening the week again goes straight to the Drill log, with Blast open too.
    // Leave Week 16 on its header step, so "Drill log" below can only come from Week 17 loading.
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await openWeekHeader(page);
    await expect(activeStep).toHaveText('Week header');
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(activeStep).toHaveText('Drill log');
    await expect(page.locator('.stepper .step').nth(3)).not.toHaveAttribute('data-disabled');
  });

  test('a plan saved once is not saved again: the button just goes to the Drill log', async ({ page }) => {
    const activeStep = page.locator('.stepper .step[data-state="active"] .step-label');
    const nextButton = page.getByRole('button', { name: /go to drill log$/i });

    // Week 17's patterns are carried from Week 16 and already in the database.
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await expect(activeStep).toHaveText('Blast patterns');
    await expect(nextButton).toHaveText('Go to drill log');

    // An edit has to be saved, once.
    const holes = page.locator('.edit-cell.holes-cell').first();
    const edited = String(Number(await holes.inputValue()) + 1);
    await holes.fill(edited);
    await holes.press('Tab');
    await expect(nextButton).toHaveText('Save plan & go to drill log');
    await nextButton.click();
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    await expect(nextButton).toHaveText('Go to drill log');

    // Still nothing to save after opening the week again.
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await openWeekHeader(page);
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    await expect(holes).toHaveValue(edited); // the edit was really saved
    await expect(nextButton).toHaveText('Go to drill log');
    await nextButton.click();
    await expect(activeStep).toHaveText('Drill log');
  });

  test('once Go to drill log is pressed, the plan stays read-only, also when the week opens again', async ({ page }) => {
    const activeStep = page.locator('.stepper .step[data-state="active"] .step-label');
    const holes = page.locator('.edit-cell.holes-cell').first();
    const readOnlyNote = page.getByText('Weekly blast plan is saved.');

    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await expect(activeStep).toHaveText('Blast patterns');
    // Not confirmed yet: the carried patterns can still be corrected.
    await expect(holes).toBeEnabled();
    await expect(readOnlyNote).toBeHidden();

    await page.getByRole('button', { name: 'Go to drill log' }).click();
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    await expect(holes).toBeDisabled();
    await expect(readOnlyNote).toBeVisible();

    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await openWeekHeader(page);
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    await expect(holes).toBeDisabled();
    await expect(readOnlyNote).toBeVisible();
    // Week 17 (April 2026) is past, so it isn't labelled "current".
    await expect(page.locator('.week-status')).toHaveText('active');
  });

  test("Recent entries cover the open week, and earlier weeks' entries show read-only when the dates go back", async ({ page }) => {
    // Drilled 12 times in Week 16 and carried to Week 17 unfinished.
    const PID = 'NLU01_190RL_5M_104_PRO';
    const recentRows = page.locator('.recent-table-wrap tbody tr');
    const [from, to] = [page.locator('.recent-date-range input.mono').first(), page.locator('.recent-date-range input.mono').nth(1)];

    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await page.getByRole('button', { name: 'Go to drill log' }).click();
    await expect(page.locator('.stepper .step[data-state="active"] .step-label')).toHaveText('Drill log');

    await page.getByPlaceholder('Filter patterns...').fill(PID); // a filter opens every pit
    await page.locator('.log-list-item', { hasText: PID }).click();

    // The range is Week 17 itself, which has no entries of its own yet.
    await expect(from).toHaveValue('18/4/2026');
    await expect(to).toHaveValue('24/4/2026');
    await expect(recentRows).toHaveCount(0);

    // Back to Week 16's first entry: all 12 show, and the typed date stays
    // (it used to jump back to the week's first day).
    await from.fill('10/4/2026');
    await from.press('Enter');
    await expect(from).toHaveValue('10/4/2026');
    await expect(recentRows).toHaveCount(12);
    await expect(recentRows.getByRole('button')).toHaveCount(0); // edited from Week 16, not here
    await expect(recentRows.filter({ hasText: /Wk \d+/ })).toHaveCount(0); // no week label
  });

  test('a pattern added again with a carried pattern ID asks first, then saves without the duplicate', async ({ page }) => {
    const activeStep = page.locator('.stepper .step[data-state="active"] .step-label');
    const dialog = page.getByRole('alertdialog', { name: 'ข้อมูลซ้ำ — ยืนยันจะบันทึกไหม' });
    const saveButton = page.getByRole('button', { name: 'Save plan & go to drill log' });
    const patternIds = () => page.locator('.pattern-input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));

    // Week 17 with its plan confirmed: the carried rows are read-only, as on site.
    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await page.getByRole('button', { name: 'Go to drill log' }).click();
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    await expect(activeStep).toHaveText('Blast patterns');

    const carriedId = await page.locator('.pattern-input').first().inputValue();
    await page.getByRole('button', { name: 'Add pattern', exact: true }).click();
    const added = page.locator('.pattern-input:enabled');
    await added.fill(carriedId);
    await added.press('Tab');
    expect((await patternIds()).filter((id) => id === carriedId)).toHaveLength(2);
    await expect(page.getByText(`Pattern ID ซ้ำในสัปดาห์นี้: ${carriedId}`)).toBeVisible();

    // Cancel keeps both rows and stays on the plan.
    await saveButton.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(carriedId);
    await expect(dialog.locator('tr.dup-drop')).toHaveCount(1);
    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
    await expect(dialog).toBeHidden();
    await expect(activeStep).toHaveText('Blast patterns');

    // Confirm drops the added row, keeps the carried one, and moves on.
    await saveButton.click();
    await dialog.getByRole('button', { name: 'ยืนยันบันทึก' }).click();
    await expect(activeStep).toHaveText('Drill log');
    await page.locator('.stepper .step').nth(1).click();
    expect((await patternIds()).filter((id) => id === carriedId)).toHaveLength(1);
    await expect(page.locator('.pattern-input:enabled')).toHaveCount(0);
  });

  test('the Save plan button at the top says Plan saved when there is nothing to save', async ({ page }) => {
    const activeStep = page.locator('.stepper .step[data-state="active"] .step-label');
    const topButton = page.getByRole('button', { name: /^(save plan|plan saved|saving…)$/i });

    await page.getByRole('button', { name: 'Create next week' }).click();
    await confirmDialog(page).getByRole('button', { name: 'สร้าง Week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await page.getByRole('button', { name: 'Continue to patterns →' }).click();
    await expect(activeStep).toHaveText('Blast patterns');
    // The carried patterns are already in the database.
    await expect(topButton).toHaveText('Plan saved');
    await expect(topButton).toBeDisabled();

    const holes = page.locator('.edit-cell.holes-cell').first();
    await holes.fill(String(Number(await holes.inputValue()) + 1));
    await holes.press('Tab');
    await expect(topButton).toHaveText('Save plan');
    await topButton.click();
    await expect(topButton).toHaveText('Plan saved');

    // Opening the week again doesn't ask for it to be saved again.
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(weekLabel(page)).toHaveText('Week 16');
    await openWeekHeader(page);
    await page.getByRole('button', { name: 'Next week', exact: true }).click();
    await expect(weekLabel(page)).toHaveText('Week 17');
    await expect(activeStep).toHaveText('Drill log');
    await expect(topButton).toHaveText('Plan saved');
    await expect(topButton).toBeDisabled();
  });
});
