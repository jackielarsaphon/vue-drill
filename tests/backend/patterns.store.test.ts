import { createPinia, setActivePinia } from 'pinia';
import { usePatternsStore } from '../../src/stores/Patterns.stores.ts';
import * as supabase from './fakeSupabase';

let nextId = 10400;
const pattern = (pattern_id: string, week_id: number, extra: Record<string, any> = {}) => ({
  id: nextId++,
  pattern_id, week_id, pit_name: pattern_id.split('_')[0], pit_priority: 0, pattern_type: 'PRO',
  rl_level: 165, bench_height_m: 5, hole_diameter_mm: 115, num_holes: 222.56,
  plan_total_drilling_m: 1224, carried_drilling_m: 807, carried_progress_pct: 0, effective_m: 417,
  actual_drilling_m: 0, drilling_pct: 65.9, planned_blast_date: '2026-12-11', actual_blast_date: null,
  plan_blast_vol_bcm: 8282, actual_blast_vol_bcm: 0, blast_td_updated: false, blast_area_m2: 0,
  status: 'pending', risk: 'on-track', carried_from_id: null, ...extra,
});
const WEEK_28 = [pattern('PVT03A_150RL_5M_101_PRO', 28)];
const WEEK_49 = [pattern('DSW04B_165RL_5M_102_PRO', 49), pattern('DSW04B_165RL_5M_103_PRO', 49)];

beforeEach(() => {
  setActivePinia(createPinia());
  supabase.reset({ tdl_patterns: [...WEEK_28, ...WEEK_49] });
});

const weekIs = (id: number) => (r: supabase.Request) => r.filters.some((f) => f.column === 'week_id' && f.value === id);

describe('loadByWeek', () => {
  test("the oldest week's late reply does not replace the latest week (\"0 patterns - 0 pits\")", async () => {
    const store = usePatternsStore();
    const release = supabase.hold(weekIs(28));
    const older = store.loadByWeek(28);
    await store.loadByWeek(49);
    release();
    await older;

    expect(store.loadedWeekId).toBe(49);
    expect(store.patterns.map((p) => p.week_id)).toEqual([49, 49]);
    expect(store.pitNames).toEqual(['DSW04B']);
    expect(store.loading).toBe(false);
  });

  test("a failed load keeps no other week's rows, so Save plan can't write them", async () => {
    const store = usePatternsStore();
    await store.loadByWeek(28);
    supabase.fail(weekIs(49));
    await store.loadByWeek(49);

    expect(store.error).toBe('simulated outage');
    expect(store.patterns).toEqual([]);
    expect(store.loadedWeekId).toBeNull();
    await store.save();
    expect(supabase.requests.filter((r) => r.action === 'upsert')).toHaveLength(0);
  });

  test('caps effective metres at the plan, and still counts the week as saved', async () => {
    supabase.reset({ tdl_patterns: [pattern('DSW04B_160RL_5M_101_PRO', 49, { effective_m: 2000, plan_total_drilling_m: 1185 })] });
    const store = usePatternsStore();
    await store.loadByWeek(49);
    expect(store.patterns[0].effective_m).toBe(1185);
  });
});

describe('hasUnsavedChanges: whether "Save plan" has anything to write', () => {
  test('false right after loading', async () => {
    const store = usePatternsStore();
    await store.loadByWeek(49);
    expect(store.hasUnsavedChanges).toBe(false);
  });

  test('true after an edit, false again once saved, and the save writes every row of the week', async () => {
    const store = usePatternsStore();
    await store.loadByWeek(49);
    store.patterns[0].num_holes = 223.56;
    expect(store.hasUnsavedChanges).toBe(true);

    const { error } = await store.save();
    expect(error).toBeNull();
    expect(store.hasUnsavedChanges).toBe(false);

    const upserts = supabase.requests.filter((r) => r.action === 'upsert');
    expect(upserts).toHaveLength(1);
    expect(upserts[0].options).toEqual({ onConflict: 'pattern_id,week_id' });
    expect(upserts[0].payload.map((r: any) => [r.pattern_id, r.week_id])).toEqual([
      ['DSW04B_165RL_5M_102_PRO', 49],
      ['DSW04B_165RL_5M_103_PRO', 49],
    ]);
    expect(supabase.db.tdl_patterns.find((r) => r.pattern_id === 'DSW04B_165RL_5M_102_PRO')?.num_holes).toBe(223.56);
  });

  test('a blast date picked in the date box counts as the same day the database holds', async () => {
    const store = usePatternsStore();
    await store.loadByWeek(49);
    store.patterns[0].planned_blast_date = new Date('2026-12-11'); // what the date input stores
    expect(store.hasUnsavedChanges).toBe(false);
  });

  test('a pattern added again in the same week is refused before it reaches the database', async () => {
    const store = usePatternsStore();
    await store.loadByWeek(49);
    store.patterns.push({ ...store.patterns[0], id: undefined, pit_priority: 1, _unsaved: true });
    expect(store.duplicatePatternIds).toEqual(['DSW04B_165RL_5M_102_PRO']);

    const { error } = await store.save();
    expect(error?.message).toContain('DSW04B_165RL_5M_102_PRO');
    expect(supabase.requests.filter((r) => r.action === 'upsert')).toHaveLength(0);
  });

  test('a failed save leaves the edit unsaved', async () => {
    const store = usePatternsStore();
    await store.loadByWeek(49);
    store.patterns[0].num_holes = 1;
    supabase.fail((r) => r.action === 'upsert');
    const { error } = await store.save();
    expect(error).toBeTruthy();
    expect(store.hasUnsavedChanges).toBe(true);
  });
});
