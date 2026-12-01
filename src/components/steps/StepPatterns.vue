<template>
  <div class="source-pdf-panel">
    <label>Source plan file</label>
    <input
      ref="pdfInput"
      type="file"
      accept="application/pdf,.pdf"
      style="display: none"
      @change="importPdf"
    />
    <input
      ref="excelInput"
      type="file"
      accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
      style="display: none"
      @change="importExcel"
    />
    <div class="filter-sel source-pdf-control">
      <span class="mono source-pdf-name">{{ sourcePdfName }}</span>
      <div style="display: flex; gap: 8px">
        <button type="button" class="btn" data-size="sm" :disabled="isImporting" @click="pdfInput?.click()">
          {{ isImporting ? 'Reading...' : 'PDF' }}
        </button>
        <button type="button" class="btn" data-size="sm" :disabled="isImporting" @click="excelInput?.click()">
          Excel
        </button>
      </div>
    </div>
    <div class="field-hint">{{ sourceStatus }}</div>
  </div>

  <div v-if="importPreview" class="import-preview-panel">
    <div class="import-preview-head">
      <div>
        <span class="import-preview-title">ตรวจสอบข้อมูลก่อนนำเข้า — {{ previewFileName }}</span>
        <span class="import-preview-sub">
          พบ {{ importPreview.length }} pattern (เฉพาะ Thai Drill)
          <template v-if="importSkippedSections > 0">
            — <span style="color:var(--ink-3)">ข้าม {{ importSkippedSections }} หน้า/sheet ที่ไม่ใช่ Thai Drill</span>
          </template>
          <template v-if="importUnparsedIds.length">
            — <span style="color:var(--red,#c00);font-weight:600">⚠️ {{ importUnparsedIds.length }} pattern ไม่ครบข้อมูล: {{ importUnparsedIds.join(', ') }}</span>
          </template>
          <template v-if="importOcrCount">
            — <span class="import-ocr-note">{{ importOcrCount }} pattern อ่านจากรูปภาพ (OCR) — แถวสีเหลือง เทียบตัวเลขกับไฟล์ก่อน</span>
          </template>
          — ตรวจสอบทุกคอลัมน์ก่อนกด Confirm
        </span>
      </div>
      <div style="display:flex;gap:8px">
        <button type="button" class="btn" data-variant="ghost" data-size="sm" @click="discardImport">Discard</button>
        <button type="button" class="btn" data-variant="primary" data-size="sm" @click="confirmImport">Confirm import</button>
      </div>
    </div>
    <div class="import-preview-scroll">
      <table class="tbl import-preview-tbl">
        <thead>
          <tr>
            <th class="c">#</th>
            <th>Pattern ID</th>
            <th class="r">Holes</th>
            <th class="r">Plan m</th>
            <th class="r">Carried m</th>
            <th class="r">Remain m</th>
            <th class="r">Vol bcm</th>
            <th class="r">Blast area m²</th>
            <th>Blast date</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="group in importPreviewGroups" :key="group.pit">
            <tr class="import-pit-row">
              <td colspan="9">
                <span class="mono" style="font-weight:700">{{ group.pit }}</span>
                <span class="dim" style="margin-left:8px;font-size:11px">{{ group.rows.length }} patterns</span>
              </td>
            </tr>
            <tr v-for="(r, i) in group.rows" :key="r.pattern_id" :class="[r._warn ? 'import-row-warn' : '', isLockedSaved(r) ? 'import-row-saved' : '']">
              <td class="c mono dim">{{ i + 1 }}</td>
              <td class="mono" style="font-size:11px;white-space:nowrap">
                {{ r.pattern_id }}
                <span v-if="isLockedSaved(r)" class="import-saved-tag">บันทึกแล้ว · ไม่เปลี่ยน</span>
              </td>
              <td class="num r" :class="!r.num_holes ? 'cell-zero' : ''">{{ r.num_holes }}</td>
              <td class="num r" :class="!r.plan_total_drilling_m ? 'cell-zero' : ''">{{ fnum(r.plan_total_drilling_m, 1) }}</td>
              <td class="num r dim">{{ fnum(r.carried_drilling_m, 1) }}</td>
              <td class="num r">{{ fnum(r.effective_m, 1) }}</td>
              <td class="num r" :class="!r.plan_blast_vol_bcm ? 'cell-zero' : ''">{{ r.plan_blast_vol_bcm?.toLocaleString('en-US') }}</td>
              <td class="num r dim">{{ r.blast_area_m2?.toLocaleString('en-US') }}</td>
              <td class="mono" style="font-size:11px;white-space:nowrap">—</td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>

  <Card
    :pad="false"
    title="Blast patterns"
    sub="Switch pits to enter LXML page-by-page. Pattern names validate against LXML regex."
  >
    <template #action>
      <div style="display: flex; gap: 8px">
        <button type="button" class="btn" data-size="sm" data-variant="primary" @click="addPattern">
          <span class="ic"><component :is="I.plus" /></span>Add pattern
        </button>
      </div>
    </template>

    <p
      v-if="locked"
      class="mono"
      style="margin: 0 0 8px; padding: 8px 12px; font-size: 12px; color: var(--ink); background: var(--accent-soft); border-radius: var(--radius)"
    >
      Weekly blast plan is saved. ข้อมูล pattern ที่มีอยู่เป็น read-only — ยังสามารถเพิ่มบ่อใหม่และ pattern ใหม่ได้
    </p>

    <div style="display: flex; gap: 8px; align-items: center; padding: 0 0 10px">
      <div class="filter-sel" style="width: 260px">
        <span class="filter-sel-key">New pit</span>
        <input
          v-model="newPitName"
          class="mono"
          placeholder="e.g. NLU04"
          style="border: 0; background: transparent; flex: 1; min-width: 0; font-size: 12px"
          @keyup.enter="addPit"
        />
      </div>
      <button type="button" class="btn" data-size="sm" @click="addPit">
        <span class="ic"><component :is="I.plus" /></span>Add pit
      </button>
      <button type="button" class="btn" data-size="sm" data-variant="ghost" :disabled="(locked && !isPitAllUnsaved) || !pit" @click="deletePit">
        <span class="ic"><component :is="I.x" /></span>Delete current pit
      </button>
    </div>

    <p
      v-if="flash"
      class="mono"
      style="margin: 0 0 8px; padding: 8px 12px; font-size: 12px; color: var(--ink); background: var(--accent-soft); border-radius: var(--radius)"
    >
      {{ flash }}
    </p>

    <div class="pit-tabs" style="border-top: 0">
      <button
        v-for="p in pitNames"
        :key="p"
        type="button"
        class="pit-tab"
        :data-active="p === pit ? 'true' : undefined"
        @click="pit = p"
      >
        {{ p }} <span class="count">{{ (byPit[p] || []).length }}</span>
      </button>
    </div>

    <div v-if="!pitNames.length" style="padding: 18px 16px; color: var(--ink-3); font-size: 12px">
      No pits in the system. Add a new pit above to start entering blast patterns.
    </div>

    <div v-else style="padding: 4px 0 0">
      <table class="tbl">
        <thead>
          <tr>
            <th style="width: 30px" class="c">#</th>
            <th>Pattern ID</th>
            <th class="c">Type</th>
            <th class="c">RL</th>
            <th class="r">Bench</th>
            <th class="c">Holes</th>
            <th class="r">Plan m</th>
            <th class="r">Remain</th>
            <th class="r">Vol bcm</th>
            <th class="c">Blast date</th>
            <th style="width: 40px" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.pattern_id">
            <td class="c"><span class="mono dim">{{ p.pit_priority }}</span></td>
            <td>
              <input
                class="mono pattern-input"
                :value="p.pattern_id"
                :disabled="locked && !p._unsaved"
                :style="{ borderBottomColor: valid(p) && !isDuplicate(p) ? 'transparent' : 'var(--red)' }"
                :title="isDuplicate(p) ? 'Pattern ID นี้มีอยู่แล้วในสัปดาห์นี้' : undefined"
                @change="updatePatternId(p, $event.target.value)"
              />
            </td>
            <td class="c">
              <input class="mono edit-cell type-cell" :disabled="locked && !p._unsaved" :value="p.pattern_type" @change="updatePatternType(p, $event.target.value)" />
            </td>
            <td class="num c">
              <input class="mono edit-cell rl-cell" type="number" :disabled="locked && !p._unsaved" :value="p.rl_level" @change="updateNumber(p, 'rl_level', $event.target.value, 0, true)" />
            </td>
            <td class="num r">
              <input class="mono edit-cell r" type="number" step="0.1" :disabled="locked && !p._unsaved" :value="p.bench_height_m" @change="updateBench(p, $event.target.value)" />
            </td>
            <td class="num c">
              <input class="mono edit-cell holes-cell" type="number" step="0.01" :disabled="locked && !p._unsaved" :value="p.num_holes" @change="updateNumber(p, 'num_holes', $event.target.value, 0)" />
            </td>
            <td class="num r plan-m-col">
              <input class="mono edit-cell plan-m-cell r" :disabled="locked && !p._unsaved" :value="commaNumber(p.plan_total_drilling_m)" @change="updateMetres(p, 'plan_total_drilling_m', $event.target.value)" />
            </td>
            <td class="num r">{{ fnum(remainingMetres(p)) }}</td>
            <td class="num r">
              <input class="mono edit-cell r" :disabled="locked && !p._unsaved" :value="commaNumber(p.plan_blast_vol_bcm)" @change="updateNumber(p, 'plan_blast_vol_bcm', $event.target.value, 0)" />
            </td>
            <td class="c">
              <input
                class="mono edit-cell date-cell"
                type="date"
                :disabled="locked && !p._unsaved"
                :value="dateInput(p.planned_blast_date)"
                @change="updateBlastDate(p, $event.target.value)"
              />
            </td>
            <td class="c">
              <button type="button" class="btn" data-variant="ghost" data-size="sm" :disabled="locked && !p._unsaved" @click="deletePattern(p)">
                <span class="ic"><component :is="I.x" /></span>
              </button>
            </td>
          </tr>
          <tr style="background: var(--surface-2)">
            <td class="c"><span class="dim">+</span></td>
            <td colspan="10" style="color: var(--ink-3)">
              <button type="button" class="btn" data-variant="ghost" data-size="sm" @click="addPattern">
                <span class="ic"><component :is="I.plus" /></span>Add pattern to
                <span class="mono" style="margin-left: 4px">{{ pit }}</span>
              </button>
              <span style="margin-left: 12px; font-size: 11px">
                Format: <span class="mono">PIT_RL_BENCH_SEQ_TYPE</span>
                · หลายชั้น: <span class="mono">5M_&amp;_10M</span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div style="padding: 16px; display: flex; justify-content: space-between; border-top: 1px solid var(--line)">
      <button type="button" class="btn" @click="emit('back')"><span class="ic"><component :is="I.chevL" /></span>Back</button>
      <div style="display: flex; gap: 14px; align-items: center">
        <!-- Next to the button: the card-top flash is out of view when scrolled down here. -->
        <span v-if="footerError" class="save-error" role="alert">{{ footerError }}</span>
        <span class="foot-hint" style="padding: 0; gap: 8px">
          <span>Effective plan = <span class="mono">plan - carried</span></span>
          <span class="kbd">Tab</span><span>to edit fields</span>
        </span>
        <button type="button" class="btn" data-variant="primary" :disabled="saving" @click="saveAndNext">
          {{ saving ? 'Saving…' : needsSave ? 'Save plan & go to drill log' : 'Go to drill log' }}
        </button>
      </div>
    </div>
  </Card>

  <div v-if="duplicateConfirm" class="modal-backdrop" @click.self="cancelDuplicateSave">
    <div class="modal-panel dup-panel" role="alertdialog" aria-modal="true" aria-labelledby="dup-save-title">
      <div class="modal-head">
        <h2 id="dup-save-title">ข้อมูลซ้ำ — ยืนยันจะบันทึกไหม</h2>
        <button type="button" class="btn" data-variant="ghost" data-size="sm" :disabled="saving" @click="cancelDuplicateSave">
          <component :is="I.x" />
        </button>
      </div>
      <p class="modal-text">
        พบ Pattern ID ซ้ำในสัปดาห์นี้ {{ duplicateConfirm.length }} รายการ
        ระบบเก็บได้ 1 แถวต่อ pattern ต่อสัปดาห์ — เลือกค่าที่จะบันทึก
      </p>
      <div class="dup-scroll">
        <table class="tbl dup-tbl">
          <thead>
            <tr>
              <th>Pattern ID</th>
              <th class="c">#</th>
              <th class="r">Holes</th>
              <th class="r">Plan m</th>
              <th class="r">Vol bcm</th>
              <th class="c">Blast date</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <template v-for="g in duplicateConfirm" :key="g.pattern_id">
              <tr v-for="(r, i) in [g.keep, ...g.drop]" :key="i" :class="i ? 'dup-new' : ''">
                <td class="mono">{{ i ? '' : g.pattern_id }}</td>
                <td class="c mono dim">{{ r.pit_priority }}</td>
                <td class="num r">{{ fnum(Number(r.num_holes), 2) }}</td>
                <td class="num r">{{ fnum(Number(r.plan_total_drilling_m), 1) }}</td>
                <td class="num r">{{ fnum(Number(r.plan_blast_vol_bcm)) }}</td>
                <td class="c mono">{{ isRealDate(r.planned_blast_date) ? fmtShortDate(r.planned_blast_date) : '—' }}</td>
                <td>
                  <span v-if="i" class="dup-tag" data-kind="new">ค่าใหม่</span>
                  <span v-else class="dup-tag">แถวเดิม</span>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <ul class="modal-note dup-choices">
        <li>
          <strong>บันทึกค่าใหม่</strong> — ค่าใหม่ (#, Holes, Plan m, Vol bcm, Blast date ถ้าใส่) แทนที่แถวเดิมในฐานข้อมูล
          ความคืบหน้าการเจาะและผลระเบิดของแถวเดิมยังอยู่
        </li>
        <li><strong>ใช้แถวเดิม</strong> — ไม่บันทึกแถวที่เพิ่มใหม่</li>
      </ul>
      <div class="modal-actions">
        <button type="button" class="btn" :disabled="saving" @click="cancelDuplicateSave">ยกเลิก</button>
        <button type="button" class="btn" :disabled="saving" @click="confirmDuplicateSave('keep')">ใช้แถวเดิม</button>
        <button type="button" class="btn" data-variant="primary" :disabled="saving" @click="confirmDuplicateSave('replace')">
          {{ saving ? 'กำลังบันทึก…' : 'บันทึกค่าใหม่' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onUnmounted, watch } from 'vue';
import { storeToRefs } from 'pinia';
import { fmtDisplayDate, fnum, I } from '../format.js';
import Card from '../Card.vue';
import { PATTERN_RE, PATTERN_TYPES, extractPlanRowsFromPdf, extractPlanRowsFromExcel } from '../planImport.js';
import { canonicalPatternId, parsePatternId } from '../patternId.js';
import { usePatternsStore } from '../../stores/Patterns.stores.ts';
import { useDrillLogStore } from '../../stores/DrillLog.stores.ts';

const TODAY = new Date();

const props = defineProps({
  initialPit: {
    type: String,
    default: '',
  },
  week: {
    type: Object,
    required: true,
  },
  locked: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['next', 'back', 'plan-saved']);

const patternsStore = usePatternsStore();
const { patterns } = storeToRefs(patternsStore);

const drillLogStore = useDrillLogStore();
const { drillLog } = storeToRefs(drillLogStore);

const listRevision = ref(0);
const pit = ref('');
const flash = ref('');
const saving = ref(false);
const isImporting = ref(false);
const pdfInput = ref(null);
const excelInput = ref(null);
const sourcePdfName = ref('');
const sourceStatus = ref('');
const newPitName = ref('');
const importPreview = ref(null);
const previewFileName = ref('');
const importUnparsedIds = ref([]);
const importSkippedSections = ref(0);

const saveError = ref('');
const { duplicatePatternIds: duplicateIds } = storeToRefs(patternsStore);
const footerError = computed(() =>
  duplicateIds.value.length
    ? `Pattern ID ซ้ำในสัปดาห์นี้: ${duplicateIds.value.join(', ')}`
    : saveError.value,
);
// Open while the save waits for the user to confirm dropping duplicate rows:
// [{ pattern_id, keep, drop: [row, ...] }]
const duplicateConfirm = ref(null);

function isDuplicate(p) {
  return duplicateIds.value.includes(p.pattern_id)
    && patterns.value.filter((r) => r.pattern_id === p.pattern_id && Number(r.week_id) === Number(p.week_id)).length > 1;
}

const hasUnsavedNew = computed(() => patterns.value.some((p) => p._unsaved));
// A plan saved once (and not changed since) isn't saved again: the button just moves on.
const needsSave = computed(() => hasUnsavedNew.value || patternsStore.hasUnsavedChanges);
const isPitAllUnsaved = computed(() => {
  const pitRows = byPit.value[pit.value] || [];
  return pitRows.length > 0 && pitRows.every((r) => r._unsaved);
});

const importOcrCount = computed(() => (importPreview.value || []).filter((r) => r._ocr).length);

const importPreviewGroups = computed(() => {
  if (!importPreview.value) return [];
  const groups = new Map();
  for (const r of importPreview.value) {
    if (!groups.has(r.pit_name)) groups.set(r.pit_name, []);
    groups.get(r.pit_name).push(r);
  }
  return [...groups.entries()].map(([pit, rows]) => ({ pit, rows }));
});
const byPit = computed(() => {
  listRevision.value;
  const out = {};
  for (const p of patterns.value.filter((row) => Number(row.week_id) === Number(props.week.week_id))) {
    if (!out[p.pit_name]) out[p.pit_name] = [];
    out[p.pit_name].push(p);
  }
  for (const key of Object.keys(out)) out[key].sort(patternPrioritySort);
  return out;
});

// Pit tabs come from this week only. The store can still hold rows from another
// week (e.g. the week a carryover was just read from), and those must never show
// up here — deleting such a tab would take the other week's rows with it.
// Built off `patterns` rather than `byPit` on purpose: `byPit` reads listRevision,
// and the watcher below bumps listRevision, which would loop forever.
const pitNames = computed(() =>
  [...new Set(
    patterns.value
      .filter((row) => Number(row.week_id) === Number(props.week.week_id))
      .map((row) => row.pit_name),
  )].sort(),
);

const rows = computed(() => byPit.value[pit.value] || []);

// Set initial pit once patterns load or when initialPit prop changes
watch(
  [pitNames, () => props.initialPit],
  ([names, initPit]) => {
    if (!names?.length) return;
    if (initPit && names.includes(initPit)) {
      pit.value = initPit;
    } else if (!pit.value || !names.includes(pit.value)) {
      pit.value = names[0];
    }
    listRevision.value += 1;
  },
  { immediate: true },
);

watch(
  () => props.week?.week_id,
  async (weekId) => {
    const id = Number(weekId);
    if (weekId != null && !Number.isNaN(id)) {
      // Data Entry already loads the week. Loading it again each time this step opens
      // replaced the rows a moment later, wiping whatever had been typed meanwhile.
      if (Number(patternsStore.loadedWeekId) !== id) await patternsStore.loadByWeek(id);
      if (Number(drillLogStore.loadedWeekId) !== id) await drillLogStore.loadByWeek(id);
    }
  },
  { immediate: true },
);

function valid(p) {
  return PATTERN_RE.test(p.pattern_id);
}

function patternPrioritySort(a, b) {
  const aCarry = Number(a.pit_priority) === 0 ? 0 : 1;
  const bCarry = Number(b.pit_priority) === 0 ? 0 : 1;
  if (aCarry !== bCarry) return aCarry - bCarry;
  const priorityDiff = Number(a.pit_priority || 0) - Number(b.pit_priority || 0);
  if (priorityDiff) return priorityDiff;
  return a.pattern_id.localeCompare(b.pattern_id);
}

function nextSeqFromIds() {
  let max = 100;
  for (const p of patterns.value) {
    const m = p.pattern_id.match(/_[0-9.]+M_([0-9]+)_/);
    if (m) max = Math.max(max, +m[1]);
  }
  return max + 1;
}

function nextPitPriority(pitName) {
  // This week's rows only — another week's priorities say nothing about this one.
  const list = byPit.value[pitName] || [];
  if (!list.length) return 1;
  return Math.max(...list.map((p) => p.pit_priority)) + 1;
}

function riskForNew(plannedBlastDate, drillingPct) {
  // new Date(null) is 1970-01-01, which would read as long overdue.
  if (!plannedBlastDate) return 'on-track';
  const d = plannedBlastDate instanceof Date ? plannedBlastDate : new Date(plannedBlastDate);
  if (!d || isNaN(d.getTime())) return 'on-track';
  const daysToBlast = Math.round((d.getTime() - TODAY.getTime()) / 86400000);
  if (daysToBlast < 0 && drillingPct < 100) return 'delayed';
  if (daysToBlast <= 2) return 'at-risk';
  return 'on-track';
}

function normalizePitName(value) {
  return String(value || '').trim().toUpperCase().replace(/\s+/g, '');
}

function syncPatternId(p) {
  const parts = parsePatternId(p.pattern_id);
  const seq = parts?.seq || nextSeqFromIds();
  // A multi-bench ID ("5M_&_10M") keeps its bench list while the bench field
  // is still one of those heights.
  const bench = parts && parts.benches.length > 1 && parts.benches.includes(Number(p.bench_height_m))
    ? parts.bench_label
    : `${p.bench_height_m}M`;
  p.pattern_id = `${p.pit_name}_${p.rl_level}RL_${bench}_${seq}_${p.pattern_type}`;
}

function recalcPattern(p) {
  const plan = Number(p.plan_total_drilling_m || 0);
  const carried = Math.max(0, Number(p.carried_drilling_m || 0));
  p.effective_m = +(Math.max(0, plan - carried)).toFixed(1);
  p.drilling_pct = p.effective_m > 0 ? +((p.actual_drilling_m / p.effective_m) * 100).toFixed(1) : 0;
  p.risk = riskForNew(p.planned_blast_date, p.drilling_pct);
}

function touch() {
  listRevision.value += 1;
}

function dateInput(date) {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isRealDate(value) {
  if (!value) return false;
  const d = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(d.getTime()) && d.getFullYear() > 1970;
}

function fmtShortDate(value) {
  return fmtDisplayDate(value);
}

function updateNumber(p, field, value, fallback = 0, updateId = false) {
  if (props.locked && !p._unsaved) return;
  const parsed = Number(String(value || '').replace(/,/g, ''));
  p[field] = Number.isFinite(parsed) ? parsed : fallback;
  if (updateId) syncPatternId(p);
  recalcPattern(p);
  touch();
}

function commaNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toLocaleString('en-US') : '';
}

function drilledMetres(p) {
  return drillLog.value
    .filter(e => e.pattern_id === p.pattern_id)
    .reduce((s, e) => s + Number(e.total_drilling_m || 0) + Number(e.redrill_m || 0), 0);
}

function remainingMetres(p) {
  return +Math.max(0, Number(p.effective_m || 0) - drilledMetres(p)).toFixed(1);
}

function updateMetres(p, field, value) {
  if (props.locked && !p._unsaved) return;
  const parsed = Number(String(value || '').replace(/,/g, ''));
  p[field] = Number.isFinite(parsed) ? Math.max(0, +parsed.toFixed(1)) : 0;
  recalcPattern(p);
  touch();
}

function updateBench(p, value) {
  if (props.locked && !p._unsaved) return;
  const parsed = Number(value);
  p.bench_height_m = Number.isFinite(parsed) ? parsed : 0;
  syncPatternId(p);
  recalcPattern(p);
  touch();
}

function updatePatternType(p, value) {
  if (props.locked && !p._unsaved) return;
  const nextType = String(value || '').trim().toUpperCase().replace(/\s+/g, '_');
  if (!nextType) return;
  p.pattern_type = nextType;
  syncPatternId(p);
  touch();
}

function updatePatternId(p, value) {
  if (props.locked && !p._unsaved) return;
  const nextId = canonicalPatternId(value);
  const parts = parsePatternId(nextId);
  p.pattern_id = nextId;

  if (parts) {
    p.pit_name = parts.pit_name;
    p.rl_level = parts.rl_level;
    p.bench_height_m = parts.bench_height_m;
    p.pattern_type = parts.pattern_type;
    pit.value = parts.pit_name;
  }

  recalcPattern(p);
  touch();
}

function updateDate(p, value) {
  if (props.locked && !p._unsaved) return;
  const nextDate = new Date(value);
  if (Number.isNaN(nextDate.getTime())) return;
  p.planned_blast_date = nextDate;
  recalcPattern(p);
  touch();
}

function updateBlastDate(p, value) {
  if (props.locked && !p._unsaved) return;
  if (!value) {
    p.planned_blast_date = null;
    recalcPattern(p);
    touch();
    return;
  }
  const nextDate = new Date(value);
  if (Number.isNaN(nextDate.getTime())) return;
  p.planned_blast_date = nextDate;
  recalcPattern(p);
  touch();
}


async function importPdf(event) {
  const [file] = event.target.files || [];
  event.target.value = '';
  if (!file) return;

  isImporting.value = true;
  // A page whose table is a picture is read with OCR, which takes seconds — say so.
  let showedStatus = false;
  try {
    const result = await extractPlanRowsFromPdf(file, patterns.value, props.week, {
      onStatus: (text) => {
        showedStatus = true;
        sourceStatus.value = text;
      },
    });
    if (!result.rows.length) {
      flash.value = 'ไม่พบข้อมูล pattern ในไฟล์ PDF นี้';
      clearFlash(6000);
      return;
    }
    importPreview.value = result.rows;
    importUnparsedIds.value = result.unparsedPatternIds ?? [];
    importSkippedSections.value = result.skippedPages ?? 0;
    previewFileName.value = file.name;
  } catch (error) {
    console.error(error);
    flash.value = 'Could not read table data from this PDF.';
    clearFlash(6000);
  } finally {
    isImporting.value = false;
    if (showedStatus) sourceStatus.value = '';
  }
}

async function importExcel(event) {
  const [file] = event.target.files || [];
  event.target.value = '';
  if (!file) return;

  isImporting.value = true;
  try {
    const result = await extractPlanRowsFromExcel(file, patterns.value, props.week);
    if (!result.rows.length) {
      flash.value = 'ไม่พบข้อมูล pattern ในไฟล์ Excel นี้';
      clearFlash(6000);
      return;
    }
    importPreview.value = result.rows;
    importUnparsedIds.value = result.unparsedPatternIds ?? [];
    importSkippedSections.value = result.skippedSheets ?? 0;
    previewFileName.value = file.name;
  } catch (error) {
    console.error(error);
    flash.value = 'Could not read table data from this Excel file.';
    clearFlash(6000);
  } finally {
    isImporting.value = false;
  }
}

function confirmImport() {
  if (!importPreview.value) return;
  const summary = applyImportedRows(importPreview.value);
  sourcePdfName.value = previewFileName.value;
  const skipped = importUnparsedIds.value.length;
  const kept = summary.skippedSaved;
  sourceStatus.value = `Imported ${importPreview.value.length} rows. Added ${summary.added}, updated ${summary.updated}.${kept ? ` Kept ${kept} saved patterns unchanged.` : ''}${skipped ? ` (${skipped} patterns found but not parsed)` : ''}`;
  flash.value = `นำเข้าสำเร็จ: เพิ่ม ${summary.added}, อัปเดต ${summary.updated}, carried ${summary.carried}.${kept ? ` ข้าม ${kept} pattern ที่บันทึกแล้ว (read-only).` : ''}${skipped ? ` ⚠️ ${skipped} pattern ไม่ครบข้อมูล — เพิ่มมือ` : ''}${props.locked && summary.added ? ' — กด Save plan เพื่อบันทึก' : ''}`;
  importPreview.value = null;
  importUnparsedIds.value = [];
  importSkippedSections.value = 0;
  clearFlash(8000);
}

function discardImport() {
  importPreview.value = null;
  previewFileName.value = '';
  importUnparsedIds.value = [];
  importSkippedSections.value = 0;
}

function findPattern(row) {
  return patterns.value.find((p) => p.pattern_id === row.pattern_id && Number(p.week_id) === Number(row.week_id));
}

// Once the weekly plan is saved, saved patterns stay read-only (same as the
// table) — an import may only add new patterns or refresh unsaved ones.
function isLockedSaved(row) {
  if (!props.locked) return false;
  const existing = findPattern(row);
  return Boolean(existing && !existing._unsaved);
}

function applyImportedRows(importedRows) {
  let added = 0;
  let updated = 0;
  let carried = 0;
  let skippedSaved = 0;
  let firstAddedPit = '';

  for (const row of importedRows) {
    const existing = findPattern(row);
    if (isLockedSaved(row)) {
      skippedSaved += 1;
      continue;
    }
    if (existing) {
      // Keep blast-confirmed fields if the pattern has already been blasted
      const preserve = existing.blast_td_updated
        ? { blast_td_updated: existing.blast_td_updated, actual_blast_vol_bcm: existing.actual_blast_vol_bcm, status: existing.status }
        : {};
      Object.assign(existing, row, preserve);
      if (!firstAddedPit) firstAddedPit = row.pit_name;
      if (isCarryoverSignal(row)) carried += 1;
      updated += 1;
      continue;
    }
    if (props.locked) row._unsaved = true;
    patterns.value.push(row);
    if (!firstAddedPit) firstAddedPit = row.pit_name;
    if (isCarryoverSignal(row)) carried += 1;
    added += 1;
  }

  if (added + updated + carried > 0) pit.value = firstAddedPit || pit.value;
  touch();
  return { added, updated, carried, skippedSaved, skippedDuplicate: 0 };
}

function setImportStatus(importType, fileName, sourceReadText, foundPatternCount, summary) {
  sourcePdfName.value = fileName;
  sourceStatus.value = `${sourceReadText} and found ${foundPatternCount} pattern row${foundPatternCount === 1 ? '' : 's'}. Added ${summary.added}, updated ${summary.updated}, carried ${summary.carried}.`;
  flash.value = `${importType}: found ${foundPatternCount} pattern row${foundPatternCount === 1 ? '' : 's'}, added ${summary.added}, updated ${summary.updated}, carried ${summary.carried}${summary.skippedDuplicate ? `, skipped ${summary.skippedDuplicate} duplicate row${summary.skippedDuplicate === 1 ? '' : 's'}` : ''}.`;
}

function isCarryoverSignal(row) {
  return Number(row.pit_priority) === 0 || Number(row.effective_m || 0) <= 0 || Number(row.plan_total_drilling_m || 0) <= 0;
}

function buildPatternRow(pitName) {
  const seq = nextSeqFromIds();
  const rl = 190;
  const bench = 7.5;
  const type = 'TRI';
  const pattern_id = `${pitName}_${rl}RL_${bench}M_${seq}_${type}`;
  const num_holes = 80;
  const hole_diameter_mm = 115;
  const plan_total = +(num_holes * (bench + 1)).toFixed(1);

  return {
    pattern_id,
    week_id: props.week.week_id,
    pit_name: pitName,
    pit_priority: nextPitPriority(pitName),
    pattern_type: type,
    rl_level: rl,
    bench_height_m: bench,
    hole_diameter_mm,
    num_holes,
    plan_total_drilling_m: plan_total,
    carried_drilling_m: 0,
    effective_m: plan_total,
    actual_drilling_m: 0,
    drilling_pct: 0,
    planned_blast_date: null,
    plan_blast_vol_bcm: Math.round(num_holes * bench * 45),
    actual_blast_vol_bcm: 0,
    blast_td_updated: false,
    status: 'pending',
    // tdl_patterns_risk_check only allows on-track / at-risk / delayed; a
    // pattern without a blast date counts as on-track (see riskForNew).
    risk: riskForNew(null, 0),
    blast_area_m2: Math.round(num_holes * 45),
  };
}

function addPattern() {
  const pitName = pit.value || normalizePitName(newPitName.value);
  if (!pitName) {
    flash.value = 'Add a pit before adding a pattern.';
    clearFlash(4000);
    return;
  }
  pit.value = pitName;
  const row = buildPatternRow(pitName);
  if (props.locked) row._unsaved = true;
  patterns.value.push(row);
  touch();
  flash.value = `Added ${row.pattern_id} to ${pitName}`;
  clearFlash(4000);
}

function addPit() {
  const pitName = normalizePitName(newPitName.value);
  if (!pitName) {
    flash.value = 'Enter a pit name before adding.';
    clearFlash(4000);
    return;
  }
  pit.value = pitName;
  newPitName.value = '';
  addPattern();
}

async function deletePit() {
  if (props.locked && !isPitAllUnsaved.value) return;
  const pitName = pit.value;
  const index = pitNames.value.indexOf(pitName);
  if (index === -1) return;

  // Snapshot this week's rows only — dropping every row with a matching pit name
  // would delete the same pit out of the previous week too.
  const doomed = (byPit.value[pitName] || []).slice();
  for (const row of doomed) {
    const { error } = await removePatternRow(row);
    if (error) {
      flash.value = `Delete failed: ${error.message ?? error}`;
      clearFlash(6000);
      return;
    }
  }

  pit.value = pitNames.value.length ? pitNames.value[Math.min(index, pitNames.value.length - 1)] : '';
  touch();
  flash.value = `Deleted ${pitName} and its pattern rows.`;
  clearFlash(5000);
}

async function deletePattern(row) {
  if (props.locked && !row._unsaved) return;
  const patternId = row.pattern_id;

  const { error } = await removePatternRow(row);
  if (error) {
    flash.value = `Delete failed: ${error.message ?? error}`;
    clearFlash(6000);
    return;
  }

  touch();
  flash.value = `Deleted ${patternId}`;
  clearFlash(4000);
}

// A saved row has to go from the database as well — `save()` only upserts what is
// still in the list, so a row dropped in memory came straight back on next load.
async function removePatternRow(row) {
  if (row.id && !row._unsaved) return patternsStore.deleteById(row.id);
  const index = patterns.value.findIndex((p) => p === row);
  if (index >= 0) patterns.value.splice(index, 1);
  return { error: null };
}

// Rows sharing a (pattern_id, week_id) — the database holds only one of each.
// The row already in the database is the one kept (its id, drilling progress, blast
// results and carryover link stay); a row added on top of it either gives that row
// its plan values ('replace') or is dropped ('keep').
function duplicateGroups() {
  const groups = new Map();
  for (const p of patterns.value) {
    const key = `${p.pattern_id}|${Number(p.week_id)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      const keep = g.find((r) => r.id && !r._unsaved) || g[0];
      return { pattern_id: keep.pattern_id, keep, drop: g.filter((r) => r !== keep) };
    });
}

async function saveAndNext() {
  saveError.value = '';
  const groups = duplicateGroups();
  if (groups.length) {
    duplicateConfirm.value = groups;
    return;
  }
  await savePlanAndNext();
}

function cancelDuplicateSave() {
  if (!saving.value) duplicateConfirm.value = null;
}

// What the plan table enters for a pattern. Type, RL and bench are part of the
// pattern ID, so rows with the same ID already agree on them.
const PLAN_FIELDS = ['pit_priority', 'num_holes', 'plan_total_drilling_m', 'plan_blast_vol_bcm', 'planned_blast_date'];

async function confirmDuplicateSave(mode) {
  for (const g of duplicateConfirm.value || []) {
    if (mode === 'replace') {
      const incoming = g.drop[g.drop.length - 1]; // the row added last
      for (const field of PLAN_FIELDS) {
        // No blast date typed in the new row: keep the one already planned.
        if (field === 'planned_blast_date' && !isRealDate(incoming[field])) continue;
        g.keep[field] = incoming[field];
      }
      recalcPattern(g.keep);
    }
    // Only taken out of the list here: a dropped row is never one the database holds,
    // so nothing is deleted there.
    for (const row of g.drop) {
      const index = patterns.value.indexOf(row);
      if (index >= 0) patterns.value.splice(index, 1);
    }
  }
  touch();
  await savePlanAndNext();
  duplicateConfirm.value = null;
}

async function savePlanAndNext() {
  if (!needsSave.value) {
    emit('plan-saved');
    emit('next');
    return;
  }
  saving.value = true;
  flash.value = '';
  const { error: err } = await patternsStore.save();
  saving.value = false;
  if (err) {
    const detail = [err.message, err.details, err.hint, err.code].filter(Boolean).join(' | ');
    saveError.value = `Save failed: ${detail || String(err)}`;
    return;
  }
  emit('plan-saved');
  emit('next');
}

let flashTimer;
function clearFlash(delay) {
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    flash.value = '';
  }, delay);
}

onUnmounted(() => clearTimeout(flashTimer));
</script>

<style scoped>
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
.modal-panel.dup-panel { width: min(600px, 100%); }
.modal-head {
  display: flex; align-items: center;
  justify-content: space-between; gap: 12px;
  margin-bottom: 12px;
}
.modal-head h2 { margin: 0; font-size: 16px; }
.modal-text { margin: 0; font-size: 13px; color: var(--ink); }
.modal-note { margin: 10px 0 0; font-size: 12px; color: var(--ink-3); }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.dup-scroll { margin-top: 12px; max-height: 50vh; overflow: auto; border: 1px solid var(--line); border-radius: var(--radius); }
.dup-tbl { font-size: 12px; }
.dup-tbl tr.dup-new td { background: var(--surface-2); }
.dup-choices { padding-left: 18px; }
.dup-choices li + li { margin-top: 4px; }
.dup-tag {
  display: inline-block;
  white-space: nowrap;
  padding: 1px 6px;
  font-size: 11px;
  border-radius: var(--radius);
  background: var(--accent-soft);
  color: var(--ink);
}
.dup-tag[data-kind="new"] { background: var(--accent-soft); color: var(--accent, var(--ink)); font-weight: 600; }
.save-error {
  max-width: 520px;
  font-size: 12px;
  color: var(--red);
}
.pattern-input,
.edit-cell {
  height: 26px;
  padding: 0 8px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  color: var(--ink);
  font-size: 12px;
}

.source-pdf-panel {
  margin: 0 0 12px;
  max-width: 584px;
}

.source-pdf-panel label {
  display: block;
  margin: 0 0 8px;
  color: var(--ink-3);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2px;
  text-transform: uppercase;
}

.source-pdf-control {
  height: 44px;
  justify-content: space-between;
}

.source-pdf-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}

.import-preview-panel {
  margin: 0 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}

.import-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--accent-soft);
  border-bottom: 1px solid var(--line);
}

.import-preview-title {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.import-preview-sub {
  display: block;
  font-size: 11px;
  color: var(--ink-3);
  margin-top: 2px;
}

.import-preview-scroll {
  overflow-x: auto;
  max-height: 280px;
  overflow-y: auto;
}

.import-preview-tbl {
  min-width: 700px;
}

.import-pit-row td {
  background: var(--surface-2, #f4f4f5);
  padding: 5px 12px;
  font-size: 12px;
  border-top: 2px solid var(--line);
}

.import-preview-panel {
  margin: 0 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
}
.import-preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: var(--accent-soft);
  border-bottom: 1px solid var(--line);
}
.import-preview-title {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}
.import-preview-sub {
  display: block;
  font-size: 11px;
  color: var(--ink-3);
  margin-top: 2px;
}
.import-preview-scroll {
  overflow-x: auto;
  max-height: 320px;
  overflow-y: auto;
}
.import-preview-tbl {
  min-width: 860px;
}
.import-pit-row td {
  background: var(--surface-2, #f4f4f5);
  padding: 5px 12px;
  font-size: 12px;
  border-top: 2px solid var(--line);
}
.cell-zero { color: var(--red, #c00); font-weight: 600; }
.import-row-warn td { background: rgba(245, 158, 11, 0.12); }
.import-ocr-note { color: var(--amber, #b7791f); font-weight: 600; }
.import-row-saved td { color: var(--ink-3); }
.import-row-saved td.cell-zero { color: var(--ink-3); font-weight: 400; }
.import-saved-tag {
  margin-left: 6px;
  padding: 1px 6px;
  font-size: 10px;
  color: var(--ink-2);
  background: var(--surface-2, #f4f4f5);
  border: 1px solid var(--line);
  border-radius: 999px;
}
.cell-default { color: var(--ink-3); }

.pattern-input {
  width: 260px;
}

.edit-cell {
  width: 72px;
}

.plan-m-col {
  min-width: 104px;
}

.plan-m-cell {
  width: 96px;
}

.date-cell {
  width: 132px;
  text-align: center;
}

.type-cell {
  width: 88px;
  text-align: center;
}

.rl-cell {
  text-align: center;
}

/* Holes carries 2-decimal values (e.g. 340.64) — wider + centred so it isn't clipped */
.holes-cell {
  width: 92px;
  text-align: center;
}

.edit-cell.r {
  text-align: right;
}

/* Hide number-input spinners so decimals aren't clipped by the up/down arrows */
.edit-cell[type='number']::-webkit-inner-spin-button,
.edit-cell[type='number']::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.edit-cell[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
}

.pattern-input:focus,
.edit-cell:focus {
  outline: none;
  border-color: var(--accent);
  background: var(--surface);
}

.pattern-input:disabled,
.edit-cell:disabled {
  color: var(--ink-2);
  cursor: not-allowed;
  opacity: 0.72;
}

</style>
