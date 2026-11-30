import { createPinia, setActivePinia } from 'pinia';
import { useWeeksStore } from '../../src/stores/Weeks.stores.ts';
import { useDrillLogStore } from '../../src/stores/DrillLog.stores.ts';
import { useFuelLogStore } from '../../src/stores/FuelLog.stores.ts';
import { useDownTimeStore } from '../../src/stores/DownTime.stores.ts';
import { useDashboardStore } from '../../src/stores/Dashboard.stores.ts';
import * as supabase from './fakeSupabase';

// A week's drill log, fuel and downtime are the rows dated inside it, whatever week_id
// they were saved under (src/stores/weekDates.ts).
const WEEKS = [
  { week_id: 48, week_start: '2026-11-21', week_end: '2026-11-27', status: 'draft', plan_source: 'LXML', header_locked: true },
  { week_id: 49, week_start: '2026-11-28', week_end: '2026-12-04', status: 'active', plan_source: 'LXML', header_locked: true },
];
// 1: saved under Week 63 (renumbered to 49), dated in Week 49.
// 2: saved under Week 48 before Week 49 existed, dated in Week 49.
// 3: an ordinary Week 49 row.  4: saved under Week 49, dated in Week 48.
const row = (id: number, week_id: number, work_date: string, extra = {}) => ({ id, week_id, work_date, shift: 'day', rig_id: 'HE-005', ...extra });
const ROWS = [row(1, 63, '2026-11-28'), row(2, 48, '2026-11-28'), row(3, 49, '2026-11-29'), row(4, 49, '2026-11-27')];

beforeEach(async () => {
  setActivePinia(createPinia());
  supabase.reset({
    tdl_weeks: WEEKS,
    tdl_drill_log: ROWS.map((r) => ({ ...r, pattern_id: 'DSW04B_170RL_5M_103_PRO', total_drilling_m: 10, redrill_m: 0 })),
    tdl_fuel_log: ROWS.map((r) => ({ ...r, fuel_litres: 400 })),
    tdl_downtime: ROWS.map((r) => ({ ...r, sum_hr: 1 })),
    tdl_patterns: [],
  });
  await useWeeksStore().loadAll();
});

const lastRead = (table: string) => supabase.requests.filter((r) => r.table === table && r.action === 'select').at(-1)!;

describe.each([
  ['drill log', 'tdl_drill_log', async (id: number) => { const s = useDrillLogStore(); await s.loadByWeek(id); return s.drillLog; }],
  ['fuel log', 'tdl_fuel_log', async (id: number) => { const s = useFuelLogStore(); await s.loadByWeek(id); return s.fuelLog; }],
  ['downtime', 'tdl_downtime', async (id: number) => { const s = useDownTimeStore(); await s.loadByWeek(id); return s.entries; }],
  ['dashboard', 'tdl_drill_log', async (id: number) => { const s = useDashboardStore(); await s.loadByWeek(id, WEEKS.find((w) => w.week_id === id)); return s.drillLog; }],
])('%s', (_name, table, load) => {
  test('asks for the week by its dates, not its number', async () => {
    await load(49);
    expect(lastRead(table).filters).toEqual([
      { op: 'gte', column: 'work_date', value: '2026-11-28' },
      { op: 'lte', column: 'work_date', value: '2026-12-04' },
    ]);
  });

  test('shows every row dated in the week as that week, and keeps the number it was saved under', async () => {
    const rows = await load(49);
    expect(rows.map((r: any) => [r.id, r.week_id, r.saved_week_id]).sort()).toEqual([
      [1, 49, 63],
      [2, 49, 48],
      [3, 49, undefined],
    ]);
  });

  test("a row saved under the week but dated in the week before shows in that one", async () => {
    expect((await load(48)).map((r: any) => r.id)).toEqual([4]);
  });
});

test('a week the app does not know yet is still found by its number', async () => {
  const store = useDrillLogStore();
  await store.loadByWeek(63);
  expect(lastRead('tdl_drill_log').filters).toEqual([{ op: 'eq', column: 'week_id', value: 63 }]);
  expect(store.drillLog.map((r) => r.id)).toEqual([1]);
});

test("editing an entry saves it under the week its date is in", async () => {
  const store = useDrillLogStore();
  await store.loadByWeek(49);
  const entry = store.drillLog.find((e) => e.id === 2)!;
  await store.upsertEntry({ ...entry, total_drilling_m: 12 });

  expect(supabase.db.tdl_drill_log.find((r) => r.id === 2)).toMatchObject({ week_id: 49, total_drilling_m: 12 });
});
