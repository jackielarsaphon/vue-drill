<template>
  <Card title="Week header" sub="One row per LXML weekly plan.">
    <div class="form-grid" style="max-width: 880px">
      <Field label="Week ID" :hint="`Suggested next: ${nextWeekId}`">
        <input
          class="mono"
          type="number"
          min="1"
          :value="week.week_id"
          :disabled="headerLocked"
          @change="updateWeekId($event.target.value)"
        />
      </Field>
      <Field label="Week start">
        <input type="date" :value="dateInput(week.week_start)" :disabled="headerLocked" @input="updateWeekDate('week_start', $event.target.value)" />
      </Field>
      <Field label="Week end">
        <input type="date" :value="dateInput(week.week_end)" :disabled="headerLocked" @input="updateWeekDate('week_end', $event.target.value)" />
      </Field>
      <Field label="Plan source">
        <select :value="week.plan_source || 'LXML'" :disabled="headerLocked" @change="updatePlanSource($event.target.value)">
          <option>LXML</option>
          <option>TDL Internal</option>
          <option>Carryover only</option>
        </select>
      </Field>
    </div>
    <p
      v-if="flash"
      class="mono"
      style="margin: 12px 0 0; padding: 8px 12px; font-size: 12px; color: var(--ink); background: var(--accent-soft); border-radius: var(--radius)"
    >
      {{ flash }}
    </p>
    <div class="hr" />
    <div class="foot-hint">
      <span>Required: week ID, dates. Saved as <span class="kbd">draft</span> until you advance.</span>
      <div class="week-actions">
        <button type="button" class="btn" @click="openCreateConfirm">Create next week</button>
        <button type="button" class="btn" data-variant="ghost" :disabled="!canDeleteWeek" @click="deleteWeek">Delete week</button>
        <!-- Wait for the week's patterns: edits made before they load would be replaced. -->
        <button type="button" class="btn" data-variant="primary" :disabled="saving || patternsStore.loading" @click="continueToPatterns">
          {{ saving ? 'Saving…' : patternsStore.loading ? 'Loading…' : 'Continue to patterns →' }}
        </button>
      </div>
    </div>

    <!-- A week is only ever created from here, after the user confirms. -->
    <div v-if="confirmOpen" class="modal-backdrop" @click.self="cancelCreate">
      <div class="modal-panel" role="alertdialog" aria-modal="true" aria-labelledby="week-create-title">
        <div class="modal-head">
          <h2 id="week-create-title">สร้าง Week ถัดไปหรือไม่</h2>
          <button type="button" class="btn" data-variant="ghost" data-size="sm" aria-label="Close" @click="cancelCreate">
            <component :is="I.x" />
          </button>
        </div>
        <p class="modal-text">
          Week ใหม่: <strong class="mono">{{ fmtDate(nextStart) }} → {{ fmtDate(nextEnd) }}</strong>
        </p>
        <p v-if="overlappingWeek" class="modal-warn">
          ช่วงวันที่นี้มี Week {{ overlappingWeek.week_id }}
          ({{ fmtDate(overlappingWeek.week_start) }} → {{ fmtDate(overlappingWeek.week_end) }}) อยู่แล้ว — สร้างซ้ำไม่ได้
        </p>
        <p v-else class="modal-note">Pattern ที่ยังไม่ได้ระเบิดใน Week {{ week.week_id }} จะถูกยกไป Week ใหม่</p>
        <div class="modal-actions">
          <button type="button" class="btn" @click="cancelCreate">ยกเลิก</button>
          <button type="button" class="btn" data-variant="primary" :disabled="!!overlappingWeek" @click="confirmCreate">
            สร้าง Week
          </button>
        </div>
      </div>
    </div>
  </Card>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useWeeksStore } from '../../stores/Weeks.stores.ts';
import { usePatternsStore } from '../../stores/Patterns.stores.ts';
import { I, addDays, fmtDate } from '../format.js';
import Card from '../Card.vue';
import Field from '../Field.vue';

const emit = defineEmits(['next', 'create-week', 'delete-week']);

const props = defineProps({
  week: { type: Object, required: true },
  canDeleteWeek: { type: Boolean, default: false },
});

const weeksStore = useWeeksStore();
const patternsStore = usePatternsStore();
const flash = ref('');
const saving = ref(false);
const headerLocked = computed(() => Boolean(props.week.header_locked));
// One more than the latest week's number. Weeks are in date order and Week IDs may start
// again (Week 52, then Week 1), so this is not the highest number plus one.
const nextWeekId = computed(() => {
  const latest = weeksStore.weeks[weeksStore.weeks.length - 1];
  return latest ? Number(latest.week_id) + 1 : 1;
});

async function updateWeekId(value) {
  const newId = parseInt(value);
  if (isNaN(newId) || newId <= 0 || newId === props.week.week_id) return;
  const { error } = await weeksStore.update(props.week.week_id, { week_id: newId });
  if (error) flash.value = `Save failed: ${error.message}`;
}

async function updateWeekDate(field, value) {
  if (headerLocked.value) return;
  const next = parseDateInput(value);
  if (Number.isNaN(next.getTime())) return;
  const { error } = await weeksStore.update(props.week.week_id, { [field]: dateInput(next) });
  if (error) flash.value = `Save failed: ${error.message}`;
}

async function updatePlanSource(value) {
  if (headerLocked.value) return;
  const { error } = await weeksStore.update(props.week.week_id, { plan_source: value || 'LXML' });
  if (error) flash.value = `Save failed: ${error.message}`;
}

async function continueToPatterns() {
  saving.value = true;
  flash.value = '';
  const { error } = await weeksStore.update(props.week.week_id, { header_locked: true });
  saving.value = false;
  if (error) {
    flash.value = `Save failed: ${error.message}`;
    return;
  }
  emit('next');
}

// Same dates App.vue gives the new week: the day after this week ends, for 7 days.
const confirmOpen = ref(false);
const nextStart = computed(() => dateInput(addDays(parseDateInput(dateInput(props.week.week_end)), 1)));
const nextEnd = computed(() => dateInput(addDays(parseDateInput(nextStart.value), 6)));
const overlappingWeek = computed(
  () =>
    weeksStore.weeks.find(
      (w) => dateInput(w.week_start) <= nextEnd.value && dateInput(w.week_end) >= nextStart.value,
    ) ?? null,
);

function openCreateConfirm() {
  flash.value = '';
  confirmOpen.value = true;
}

function cancelCreate() {
  confirmOpen.value = false;
}

function confirmCreate() {
  if (overlappingWeek.value) return;
  confirmOpen.value = false;
  emit('create-week', { week: props.week });
  flash.value = 'Created next week.';
}

function deleteWeek() {
  if (!props.canDeleteWeek) {
    flash.value = 'Cannot delete the only week.';
    return;
  }
  emit('delete-week', { week: props.week });
}

function parseDateInput(value) {
  const match = String(value || '').match(/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/);
  if (!match) return new Date(value);
  return new Date(+match[1], +match[2] - 1, +match[3]);
}

function dateInput(d) {
  if (!(d instanceof Date)) return String(d || '');
  if (Number.isNaN(d.getTime())) return '';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}
</script>

<style scoped>
.week-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.modal-backdrop {
  position: fixed; inset: 0; z-index: 50;
  display: grid; place-items: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.35);
}
.modal-panel {
  width: min(400px, 100%);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--shadow);
  padding: 18px;
}
.modal-head {
  display: flex; align-items: center;
  justify-content: space-between; gap: 12px;
  margin-bottom: 12px;
}
.modal-head h2 { margin: 0; font-size: 16px; }
.modal-text { margin: 0; font-size: 13px; color: var(--ink); }
.modal-warn {
  margin: 10px 0 0;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--red);
  background: var(--surface-2);
  border: 1px solid var(--red);
  border-radius: var(--radius);
}
.modal-note { margin: 10px 0 0; font-size: 12px; color: var(--ink-3); }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
</style>
