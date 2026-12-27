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

test('keeps weeks in date order when the Week ID starts again', async () => {
  supabase.reset({
    tdl_weeks: [
      week(1, '2026-12-26', '2027-01-01'),
      week(52, '2026-12-19', '2026-12-25'),
      week(28, '2026-07-11', '2026-07-17'),
    ],
  });
  const store = useWeeksStore();
  await store.loadAll();
  expect(store.weeks.map((w) => w.week_id)).toEqual([28, 52, 1]);

  // A week created between two others goes between them.
  await store.create({ week_start: '2026-07-18', week_end: '2026-07-24' });
  expect(store.weeks.map((w) => String(w.week_start))).toEqual(['2026-07-11', '2026-07-18', '2026-12-19', '2026-12-26']);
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

describe('changing a Week ID (Week header)', () => {
  // Week 49 was created as Week 63; its 28/11 fuel and downtime entries kept "63" when it was renumbered.
  beforeEach(() => {
    supabase.reset({
      tdl_weeks: [week(63, '2026-11-28', '2026-12-04'), week(48, '2026-11-21', '2026-11-27')],
      tdl_fuel_log: [
        { id: 1, week_id: 63, work_date: '2026-11-28', rig_id: 'HE-005', fuel_litres: 400 },
        { id: 2, week_id: 48, work_date: '2026-11-27', rig_id: 'HE-005', fuel_litres: 380 },
      ],
      tdl_downtime: [
        { id: 7, week_id: 63, work_date: '2026-11-28' },
        { id: 8, week_id: 63, work_date: '2026-11-28' },
        { id: 9, week_id: 48, work_date: '2026-11-27' },
      ],
    });
  });
  const weekIds = (table: string) => supabase.db[table].map((r) => [r.id, r.week_id]);

  test("moves the week's fuel and downtime rows to the new number, and only those", async () => {
    const store = useWeeksStore();
    await store.loadAll();
    const { error } = await store.update(63, { week_id: 49 });

    expect(error).toBeNull();
    expect(store.weeks.map((w) => w.week_id)).toEqual([48, 49]);
    expect(weekIds('tdl_fuel_log')).toEqual([[1, 49], [2, 48]]);
    expect(weekIds('tdl_downtime')).toEqual([[7, 49], [8, 49], [9, 48]]);
  });

  test('other changes to a week leave fuel and downtime alone', async () => {
    const store = useWeeksStore();
    await store.loadAll();
    await store.update(63, { status: 'active' });
    expect(supabase.requests.filter((r) => r.table !== 'tdl_weeks')).toEqual([]);
  });

  test('says so when the rows could not be moved', async () => {
    const store = useWeeksStore();
    await store.loadAll();
    supabase.fail((r) => r.table === 'tdl_downtime' && r.action === 'update');
    const { error } = await store.update(63, { week_id: 49 });

    expect(error?.message).toBe('Week 63 is now Week 49, but its tdl_downtime rows still say 63: simulated outage');
    // The week itself was renumbered, so the screen shows the new number.
    expect(store.weeks.map((w) => w.week_id)).toEqual([48, 49]);
  });
});

test('a failed update is reported and changes nothing on screen', async () => {
  const store = useWeeksStore();
  await store.loadAll();
  supabase.fail((r) => r.table === 'tdl_weeks' && r.action === 'update');
  const { error } = await store.update(49, { status: 'active' });

  expect(error?.message).toBe('simulated outage');
  expect(store.weeks.find((w) => w.week_id === 49)?.status).toBe('draft');
});
