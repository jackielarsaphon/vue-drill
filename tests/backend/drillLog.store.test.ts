import { createPinia, setActivePinia } from 'pinia';
import { useDrillLogStore } from '../../src/stores/DrillLog.stores.ts';
import * as supabase from './fakeSupabase';

// The case from Week 49: a pattern carried since Week 44, drilled only in Week 44.
const PID = 'DSW04B_170RL_5M_103_PRO';
const entry = (id: number, week_id: number, work_date: string, total_drilling_m: number, pattern_id = PID) => ({
  id, pattern_id, week_id, work_date, shift: 'night', rig_id: 'HE-005', total_drilling_m, redrill_m: 0,
});
const LOG = [
  entry(4914, 44, '2026-10-25', 83.5),
  entry(4938, 44, '2026-10-28', 111.8),
  entry(4950, 44, '2026-10-30', 45),
  entry(5100, 48, '2026-11-26', 60, 'DSW04B_165RL_5M_101_PRO'),
  entry(5200, 49, '2026-11-29', 30, 'DSW04B_165RL_5M_101_PRO'),
];

const reads = () => supabase.requests.filter((r) => r.table === 'tdl_drill_log' && r.action === 'select');

beforeEach(() => {
  setActivePinia(createPinia());
  supabase.reset({ tdl_drill_log: LOG });
});

describe('loadPatternHistory: the Recent entries table of the Drill log', () => {
  test("returns the pattern's entries from every week, newest first", async () => {
    const store = useDrillLogStore();
    await store.loadPatternHistory(PID);

    expect(store.patternHistory.map((e) => [e.week_id, e.work_date])).toEqual([
      [44, '2026-10-30'],
      [44, '2026-10-28'],
      [44, '2026-10-25'],
    ]);
    // Asked by pattern, not by week: the week's own log never held these.
    expect(reads()).toHaveLength(1);
    expect(reads()[0].filters).toEqual([{ op: 'eq', column: 'pattern_id', value: PID }]);
    expect(store.historyError).toBe('');
  });

  test("the week's own log still holds only that week", async () => {
    const store = useDrillLogStore();
    await store.loadByWeek(49);
    expect(store.drillLog.map((e) => e.id)).toEqual([5200]);
  });

  test('a late reply for the previously selected pattern is dropped', async () => {
    const store = useDrillLogStore();
    const release = supabase.hold((r) => r.filters.some((f) => f.value === PID));
    const first = store.loadPatternHistory(PID);
    await store.loadPatternHistory('DSW04B_165RL_5M_101_PRO');
    release();
    await first;

    expect(store.historyPatternId).toBe('DSW04B_165RL_5M_101_PRO');
    expect(store.patternHistory.map((e) => e.id)).toEqual([5200, 5100]);
  });

  test("a failure is reported on its own, not as the week's load failing", async () => {
    const store = useDrillLogStore();
    supabase.fail((r) => r.table === 'tdl_drill_log');
    await store.loadPatternHistory(PID);

    expect(store.patternHistory).toEqual([]);
    expect(store.historyError).toBe('simulated outage');
    expect(store.error).toBe(''); // Data Entry reads this one as "Week didn't load"
  });

  test('no pattern selected: nothing is asked', async () => {
    const store = useDrillLogStore();
    await store.loadPatternHistory('');
    expect(store.patternHistory).toEqual([]);
    expect(reads()).toHaveLength(0);
  });
});

describe('loadByWeek', () => {
  test("an older week's late reply does not replace the open week's log", async () => {
    const store = useDrillLogStore();
    const release = supabase.hold((r) => r.filters.some((f) => f.column === 'week_id' && f.value === 48));
    const older = store.loadByWeek(48);
    await store.loadByWeek(49);
    release();
    await older;

    expect(store.loadedWeekId).toBe(49);
    expect(store.drillLog.map((e) => e.week_id)).toEqual([49]);
    expect(store.loading).toBe(false);
  });

  test('a failed load leaves nothing from the previous week and is tried again next time', async () => {
    const store = useDrillLogStore();
    await store.loadByWeek(48);
    supabase.fail((r) => r.filters.some((f) => f.column === 'week_id' && f.value === 49));
    await store.loadByWeek(49);

    expect(store.error).toBe('simulated outage');
    expect(store.drillLog).toEqual([]);
    expect(store.loadedWeekId).toBeNull();
  });
});
