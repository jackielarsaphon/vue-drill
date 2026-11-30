import { createPinia, setActivePinia } from 'pinia';
import { useWeeksStore } from '../../src/stores/Weeks.stores.ts';
import * as supabase from './fakeSupabase';

const week = (week_id: number, week_start: string, week_end: string, status = 'draft') => ({
  week_id, week_start, week_end, status, plan_source: 'LXML', header_locked: true,
});

beforeEach(() => {
  setActivePinia(createPinia());
  supabase.reset({
    tdl_weeks: [week(49, '2026-11-28', '2026-12-04'), week(28, '2026-07-11', '2026-07-17'), week(48, '2026-11-21', '2026-11-27')],
  });
});

test('loads every week, oldest first', async () => {
  const store = useWeeksStore();
  await store.loadAll();
  expect(store.weeks.map((w) => w.week_id)).toEqual([28, 48, 49]);
});

test('confirming the plan stores the week as active, so every user sees it read-only', async () => {
  const store = useWeeksStore();
  await store.loadAll();
  const { error } = await store.update(49, { status: 'active' });

  expect(error).toBeNull();
  expect(store.weeks.find((w) => w.week_id === 49)?.status).toBe('active');
  expect(supabase.db.tdl_weeks.find((w) => w.week_id === 49)?.status).toBe('active');

  // Another user signing in reads it from the database.
  setActivePinia(createPinia());
  const other = useWeeksStore();
  await other.loadAll();
  expect(other.weeks.find((w) => w.week_id === 49)?.status).toBe('active');
});

test('a failed update is reported and changes nothing on screen', async () => {
  const store = useWeeksStore();
  await store.loadAll();
  supabase.fail((r) => r.table === 'tdl_weeks' && r.action === 'update');
  const { error } = await store.update(49, { status: 'active' });

  expect(error?.message).toBe('simulated outage');
  expect(store.weeks.find((w) => w.week_id === 49)?.status).toBe('draft');
});
