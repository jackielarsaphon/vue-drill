<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h1 class="page-title">TDL — Drill & Blast</h1>
        <p class="page-sub">Weekly LXML plan, patterns, drill logs, daily progress, and blast results. Auto-saves every 60s.</p>
      </div>
    </div>

    <div style="display: flex; align-items: center; justify-content: space-between; gap: 16px">
      <div class="stepper">
        <template v-for="(s, i) in steps" :key="s.n">
          <div
            class="step"
            :data-state="step === s.n ? 'active' : step > s.n ? 'done' : 'pending'"
            :data-disabled="!canGoToStep(s.n) ? 'true' : undefined"
            :style="{ cursor: canGoToStep(s.n) ? 'pointer' : 'not-allowed' }"
            @click="goToStep(s.n)"
          >
            <div class="step-num"><component v-if="step > s.n" :is="I.check" /><template v-else>{{ s.n }}</template></div>
            <div>
              <div class="step-label">{{ s.label }}</div>
              <div class="step-meta">{{ s.meta }}</div>
            </div>
          </div>
          <div v-if="i < steps.length - 1" class="step-sep" />
        </template>
      </div>
      <div style="display: flex; gap: 8px">
        <!-- Says what the database holds, like the plan step's own button: a week opened
             again with nothing changed is "Plan saved", not a prompt to save it again. -->
        <button type="button" class="btn" :disabled="patternsStore.saving || !planNeedsSave" @click="savePlan">
          <span class="ic"><component :is="I.save" /></span>
          {{ patternsStore.saving ? 'Saving…' : planNeedsSave || !weekPatterns.length ? 'Save plan' : 'Plan saved' }}
        </button>
      </div>
    </div>

    <p v-if="loadError" class="load-error" role="alert">
      <span>Week {{ week.week_id }} didn't load: {{ loadError }}</span>
      <button type="button" class="btn" data-size="sm" @click="loadWeek(week.week_id)">Retry</button>
    </p>
    <p v-if="saveError" class="load-error" role="alert">
      <span>Save failed: {{ saveError }}</span>
    </p>

    <StepWeek
      v-if="step === 1"
      key="step-week"
      :week="week"
      :can-delete-week="canDeleteWeek"
      @next="advanceTo(2)"
      @create-week="createWeek"
      @delete-week="deleteWeek"
    />
    <StepPatterns
      v-else-if="step === 2"
      key="step-patterns"
      :week="week"
      :locked="planLocked"
      :initial-pit="importedPit"
      @plan-saved="onPatternsSaved"
      @next="advanceTo(3)"
      @back="step = 1"
    />
    <template v-else-if="step === 3">
      <section class="entry-section">
        <button type="button" class="entry-section-head" :aria-expanded="open.drill" @click="open.drill = !open.drill">
          <span class="ic chev" :data-open="open.drill"><component :is="I.chevR" /></span>
          <span>Drill log</span>
        </button>
        <div v-show="open.drill" class="entry-section-body">
          <StepDrillLog key="step-drill" :week="week" @back="step = 2" @next="advanceTo(4)" />
        </div>
      </section>

      <section class="entry-section">
        <button type="button" class="entry-section-head" :aria-expanded="open.downtime" @click="open.downtime = !open.downtime">
          <span class="ic chev" :data-open="open.downtime"><component :is="I.chevR" /></span>
          <span>Down Time</span>
        </button>
        <div v-show="open.downtime" class="entry-section-body">
          <DownTimeView :week="week" />
        </div>
      </section>

      <section class="entry-section">
        <button type="button" class="entry-section-head" :aria-expanded="open.fuel" @click="open.fuel = !open.fuel">
          <span class="ic chev" :data-open="open.fuel"><component :is="I.chevR" /></span>
          <span>Fuel Data</span>
        </button>
        <div v-show="open.fuel" class="entry-section-body">
          <FuelDataView :week="week" />
        </div>
      </section>
    </template>

    <StepBlast v-else key="step-blast" :week="week" @back="step = 3" />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { useDrillLogStore } from '../stores/DrillLog.stores.ts';
import { usePatternsStore } from '../stores/Patterns.stores.ts';
import { useRigsStore } from '../stores/Rigs.stores.ts';
import { useWeeksStore } from '../stores/Weeks.stores.ts';
import { I } from '../components/format.js';
import StepWeek from '../components/steps/StepWeek.vue';
import StepPatterns from '../components/steps/StepPatterns.vue';
import StepDrillLog from '../components/steps/StepDrillLog.vue';
import StepBlast from '../components/steps/StepBlast.vue';
import FuelDataView from './FuelDataPage.vue';
import DownTimeView from './DownTimePage.vue';

const props = defineProps({
  week: { type: Object, required: true },
  canDeleteWeek: { type: Boolean, default: false },
});

const emit = defineEmits(['create-week', 'delete-week']);

const patternsStore = usePatternsStore();
const drillLogStore = useDrillLogStore();
const rigsStore = useRigsStore();
const weeksStore = useWeeksStore();

const step = ref(1);
const unlockedUpTo = ref(1);
// Collapsible sections on the Drill log step — open just the one you want to fill.
const open = reactive({ drill: true, fuel: false, downtime: false });
const importedPit = ref('');
const patternsSaved = ref(false);
// The week's patterns are read-only once its plan is imported, or once "Go to drill log"
// has been pressed on the plan step (the week then leaves draft, so this holds next time too).
const planLocked = computed(() => patternsSaved.value || (props.week?.status ?? 'draft') !== 'draft');
const saveError = ref('');
// Rows added or edited here and not written yet.
const planNeedsSave = computed(
  () => patternsStore.hasUnsavedChanges || patternsStore.patterns.some((p) => p._unsaved),
);

function canGoToStep(n) {
  return n <= unlockedUpTo.value;
}

function goToStep(n) {
  if (canGoToStep(n)) step.value = n;
}

function advanceTo(n) {
  unlockedUpTo.value = Math.max(unlockedUpTo.value, n);
  step.value = n;
}

// Same rule as when a week loads with saved patterns: every step, Blast
// included, is open — not only after pressing Next on the Drill log.
// Pressing the plan step's button once also confirms the plan for good: the week leaves
// draft, so its patterns stay read-only when it is opened again.
async function onPatternsSaved() {
  patternsSaved.value = true;
  unlockedUpTo.value = Math.max(unlockedUpTo.value, 4);
  if ((props.week?.status ?? 'draft') !== 'draft') return;
  const { error } = await weeksStore.update(props.week.week_id, { status: 'active' });
  if (error) saveError.value = `the plan is read-only now, but not yet the next time it opens (${error.message})`;
}

// Shown instead of a silently empty week ("0 patterns - 0 pits") when its data didn't load.
const loadError = ref('');
let loadToken = 0;

// Load data whenever the week changes
watch(() => props.week?.week_id, (weekId) => loadWeek(weekId), { immediate: true });

async function loadWeek(weekId) {
  if (!weekId) return;
  const token = ++loadToken;
  const stepAtOpen = step.value;
  loadError.value = '';
  await Promise.all([
    patternsStore.loadByWeek(weekId),
    drillLogStore.loadByWeek(weekId),
    rigsStore.loadAll(),
  ]);
  // A newer load started meanwhile (another week, or Retry again); that one sets the steps.
  // The stores drop a superseded reply, so this one may have returned before any data came.
  if (token !== loadToken || Number(props.week?.week_id) !== Number(weekId)) return;
  loadError.value = patternsStore.error || drillLogStore.error || '';
  // Leave the steps alone: with nothing loaded they would all read as an empty week.
  if (loadError.value) return;
  saveError.value = '';
  const weekRows = patternsStore.patterns.filter((p) => Number(p.week_id) === Number(weekId));
  const hasNonCarryPatterns = weekRows.some((p) => Number(p.pit_priority) !== 0);
  patternsSaved.value = hasNonCarryPatterns;
  // The user moved on while this loaded (e.g. pressed "Continue to patterns"): keep them there.
  if (step.value !== stepAtOpen) return;
  const isHeaderLocked = Boolean(props.week?.header_locked);
  // Open on the Drill log once the week has patterns to drill: its own saved plan,
  // or, after the header is confirmed, the patterns carried from last week, so
  // drilling can be logged before this week's plan is imported.
  if (hasNonCarryPatterns || (isHeaderLocked && weekRows.length > 0)) {
    unlockedUpTo.value = 4;
    step.value = 3;
  } else if (isHeaderLocked) {
    unlockedUpTo.value = 2;
    step.value = 2;
  } else {
    unlockedUpTo.value = 1;
    step.value = 1;
  }
}

const weekPatterns = computed(() =>
  patternsStore.patterns.filter((p) => Number(p.week_id) === Number(props.week?.week_id)),
);
const pitCount = computed(() => new Set(weekPatterns.value.map((p) => p.pit_name)).size);
const blastVolume = computed(() => weekPatterns.value.reduce((sum, p) => sum + Number(p.plan_blast_vol_bcm || 0), 0));
const planMetres = computed(() => weekPatterns.value.reduce((sum, p) => sum + Number(p.effective_m || 0), 0));
const actualMetres = computed(() => weekPatterns.value.reduce((sum, p) => sum + Number(p.actual_drilling_m || 0), 0));
const progressPct = computed(() => (planMetres.value > 0 ? (actualMetres.value / planMetres.value) * 100 : 0));

const steps = computed(() => [
  { n: 1, label: 'Week header', meta: `Week ${props.week.week_id} - ${props.week.status}` },
  { n: 2, label: 'Blast patterns', meta: `${weekPatterns.value.length} patterns - ${pitCount.value} pits` },
  { n: 3, label: 'Drill log', meta: 'Drilling, fuel & downtime' },
  { n: 4, label: 'Blast', meta: `${Math.round(blastVolume.value).toLocaleString('en-US')} bcm` },
]);

async function savePlan() {
  if (!planNeedsSave.value) return;
  saveError.value = '';
  const { error } = await patternsStore.save();
  if (error) saveError.value = [error.message, error.details, error.hint].filter(Boolean).join(' | ') || String(error);
}

function createWeek(event) {
  emit('create-week', event);
  step.value = 1;
  unlockedUpTo.value = 1;
}

function deleteWeek(event) {
  emit('delete-week', event);
  step.value = 1;
  unlockedUpTo.value = 1;
}
</script>

<style scoped>
/* Fuel/Down Time render inside this page's `.page` padding+max-width, so strip
   their own outer box styles to avoid doubled inset. */
.page :deep(.fuel-page),
.page :deep(.dt-page) {
  padding: 0;
  max-width: none;
  margin: 0;
}
/* Collapsible sections for the drill-log / fuel / downtime blocks so users can
   open just the one they want to fill in. */
.entry-section {
  margin-top: 16px;
}
.entry-section-head {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  cursor: pointer;
  text-align: left;
}
.entry-section-head:hover {
  background: var(--surface-2);
}
.entry-section-head .chev {
  display: inline-flex;
  color: var(--ink-3);
  transition: transform 0.15s ease;
}
.entry-section-head .chev[data-open="true"] {
  transform: rotate(90deg);
}
.entry-section-body {
  margin-top: 14px;
}
/* The collapse bar is the section header now — hide each embedded page's own
   title block to avoid a duplicated heading. */
.entry-section-body :deep(.fuel-page > .page-head),
.entry-section-body :deep(.dt-page > .page-head) {
  display: none;
}
.step[data-disabled] {
  opacity: 0.4;
}
.load-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 16px 0 0;
  padding: 8px 12px;
  font-size: 12px;
  color: var(--red);
  background: var(--surface-2);
  border: 1px solid var(--red);
  border-radius: var(--radius);
}
</style>
