import type { CDPSession, Page } from '@playwright/test';
import { test, expect, openFromSidebar } from './fixtures';

// Switching pages must give memory back. Chromium only: reads the browser's own
// counters over the DevTools protocol, after forcing garbage collection.

async function counters(page: Page, cdp: CDPSession) {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const { nodes } = await cdp.send('Memory.getDOMCounters');
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'window' });
  const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId! });
  const onScreen = await page.evaluate(() => document.getElementsByTagName('*').length);
  return { nodes, onScreen, windowPointerup: listeners.filter((l) => l.type === 'pointerup').length };
}

async function roundTrip(page: Page) {
  await openFromSidebar(page, 'Dashboards');
  await expect(page.locator('.page-title')).toHaveText('Daily Plan vs Actual');
  await openFromSidebar(page, 'Plan Daily');
  await expect(page.locator('.page-title')).toHaveText('Plan Daily');
  await openFromSidebar(page, 'Data Entry');
  await expect(page.locator('.entry-section').first()).toBeVisible(); // Drill log step, with the Down Time form
}

test.describe('memory', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'uses Chromium DevTools counters');

  test('leaving Data Entry releases its window listeners and page elements', async ({ page, signIn }) => {
    // Known bug, found 30/11/2026: src/components/TimePickerClock.vue adds a window "pointerup"
    // listener for every clock and never removes it. The listener keeps the whole Data Entry
    // page alive after you leave it (~1,700 elements per visit). Remove this line once fixed.
    test.fail();

    await signIn('admin');
    await expect(page.locator('.entry-section').first()).toBeVisible();
    const cdp = await page.context().newCDPSession(page);

    await roundTrip(page); // first visit to each page warms caches
    const before = await counters(page, cdp);
    for (let i = 0; i < 5; i++) await roundTrip(page);
    const after = await counters(page, cdp);

    expect(after.onScreen, 'same page on screen as before').toBe(before.onScreen);
    expect(after.windowPointerup, 'window "pointerup" listeners').toBe(before.windowPointerup);
    // Allow small noise; the bug adds thousands of elements over five round trips.
    expect(after.nodes, 'DOM nodes kept in memory').toBeLessThanOrEqual(before.nodes * 1.05);
  });
});
