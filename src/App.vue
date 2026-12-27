<template>
  <LoginView
    v-if="!loggedIn"
    v-model:username="loginName"
    v-model:password="loginPassword"
    :error="loginError"
    :palette="t.palette"
    :density="t.density"
    @login="login"
  />

  <div v-else class="app" :data-palette="t.palette" :data-density="t.density">
    <SidebarNav
      :nav="visibleNav"
      :view="view"
      :is-open="sidebarOpen"
      @change-view="view = $event"
      @close="sidebarOpen = false"
    />
    <div v-if="sidebarOpen" class="sidebar-backdrop" @click="sidebarOpen = false" />

    <main class="main">
      <AppTopbar
        :title="viewTitle(view)"
        :current-user="currentUser"
        :user-initial="userInitial"
        :role="role"
        @logout="logout"
        @menu="sidebarOpen = true"
      />

      <WeekBar
        v-if="week && !pickingWeek"
        :week="week"
        :fmt-date="fmtDate"
        :show-bell="role === 'admin'"
        @prev="weekIdx = Math.max(0, weekIdx - 1)"
        @next="weekIdx = Math.min(weeks.length - 1, weekIdx + 1)"
      />

      <div class="scroll">
        <div v-if="weeksStore.loading || pickingWeek" style="padding: 32px; text-align: center; color: var(--ink-3); font-size: 13px">Loading weeks…</div>
        <template v-else-if="week">
          <DataEntryView
            v-if="view === 'data-entry'"
            :week="week"
            :can-delete-week="weeks.length > 1"
            @create-week="createWeekFromHeader"
            @delete-week="deleteWeekFromHeader"
          />
          <DailyPlanView v-if="view === 'plan-daily'" :week="week" />
          <FuelDataView v-if="view === 'fuel-data'" :week="week" />
          <DownTimeView v-if="view === 'down-time'" :week="week" />
          <DownTimeReportView v-if="view === 'dt-report'" :week="week" />
          <ReasonCodeView v-if="view === 'reason-codes'" />
          <DashboardsView v-if="view === 'dashboards'" v-model:which="dashWhich" :week="week" />
        </template>
        <div v-else-if="role === 'admin'" class="empty-state">
          <h2>No weekly plan yet</h2>
          <p>Create the first week before adding blast patterns and drill logs.</p>
          <button type="button" class="btn" data-variant="primary" @click="createFirstWeek">
            Create first week
          </button>
        </div>
        <UserAccessView
          v-if="view === 'user-access'"
          :current-username="signedUsername"
          :current-user-id="signedUserId"
          :session-role="signedRole"
          @self-role-changed="onSelfRoleChanged"
        />
        <RigView v-if="view === 'rigs'" />
        <OperatorView v-if="view === 'operators'" />
      </div>
    </main>

    <TweaksPanel title="Tweaks">
      <TweakSection label="Visual">
        <TweakRadio
          label="Palette"
          :value="t.palette"
          :options="[
            { value: 'warm', label: 'Warm' },
            { value: 'graphite', label: 'Graphite' },
            { value: 'ink', label: 'Ink' },
            { value: 'slate', label: 'Slate' },
          ]"
          @update:value="setTweak('palette', $event)"
        />
        <TweakRadio
          label="Density"
          :value="t.density"
          :options="[
            { value: 'compact', label: 'Compact' },
            { value: 'default', label: 'Default' },
            { value: 'comfy', label: 'Comfy' },
          ]"
          @update:value="setTweak('density', $event)"
        />
      </TweakSection>
    </TweaksPanel>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { addDays, fmtDate } from './components/format.js';
import { authenticateDemo } from './components/demo.js';
import { getDemoOverrideRole, getSupabase, isSupabaseConfigured } from './lib/supabaseClient.js';
import { usePatternsStore } from './stores/Patterns.stores.ts';
import { useDrillLogStore } from './stores/DrillLog.stores.ts';
import { useWeeksStore } from './stores/Weeks.stores.ts';
import { useTweaks } from './components/tweaks/useTweaks.js';
import AppTopbar from './layout/AppTopbar.vue';
import LoginView from './layout/LoginView.vue';
import SidebarNav from './layout/SidebarNav.vue';
import WeekBar from './layout/WeekBar.vue';
import TweaksPanel from './components/tweaks/TweaksPanel.vue';
import TweakSection from './components/tweaks/TweakSection.vue';
import TweakRadio from './components/tweaks/TweakRadio.vue';
import DataEntryView from './pages/DataEntryPage.vue';
import DailyPlanView from './pages/DailyPlanPage.vue';
import DashboardsView from './pages/DashboardPage.vue';
import UserAccessView from './pages/UserAccessPage.vue';
import FuelDataView from './pages/FuelDataPage.vue';
import DownTimeView from './pages/DownTimePage.vue';
import DownTimeReportView from './pages/DownTimeReportPage.vue';
import ReasonCodeView from './pages/ReasonCodePage.vue';
import RigView from './pages/RigPage.vue';
import OperatorView from './pages/OperatorPage.vue';

const weeksStore = useWeeksStore();
const patternsStore = usePatternsStore();
const drillLogStore = useDrillLogStore();
const router = useRouter();
const route = useRoute();

interface WeekObj { week_id: number; week_start: Date | string; week_end: Date | string; status: string; plan_source: string; header_locked?: boolean; }

const NAV = [
  { id: 'data-entry', label: 'Data Entry', roles: ['admin'], tag: 'admin' },
  { id: 'plan-daily', label: 'Plan Daily', roles: ['admin'], tag: '' },
  { id: 'dashboards', label: 'Dashboards', roles: ['admin', 'manager'], tag: '' },
  { id: 'user-access', label: 'User Access', roles: ['manager'], tag: '' },
  { id: 'rigs', label: 'Rigs', roles: ['admin'], tag: '' },
  { id: 'operators', label: 'Operators', roles: ['admin'], tag: '' },
  { id: 'reason-codes', label: 'Reason Codes', roles: ['admin'], tag: '' },
];

const DEFAULTS = {
  palette: 'warm',
  density: 'default',
  role: 'admin',
};

const view = ref('user-access');
const sidebarOpen = ref(false);
const weekIdx = ref(0);
const dashWhich = ref('daily');
const loggedIn = ref(!isSupabaseConfigured());
const loginName = ref('');
const loginPassword = ref('');
const loginError = ref('');
const demoOverrideRole = getDemoOverrideRole();
const signedRole = ref(demoOverrideRole || 'manager');
const signedName = ref(demoOverrideRole === 'admin' ? 'Admin User' : 'Site Manager');
const signedUsername = ref(demoOverrideRole === 'admin' ? 'admin' : 'manager');
const signedUserId = ref('');
const [t, setTweak] = useTweaks(DEFAULTS);

const weeks = computed(() => weeksStore.weeks);
const week = computed(() => weeks.value[weekIdx.value] ?? null);
const role = computed(() => signedRole.value);
const currentUser = computed(() => signedName.value || (role.value === 'admin' ? 'Admin' : 'Manager'));
const userInitial = computed(() => currentUser.value.trim().charAt(0).toUpperCase() || 'U');
const visibleNav = computed(() => NAV.filter((n) => n.roles.includes(role.value)));

watch(
  role,
  () => {
    const firstVisible = visibleNav.value[0];
    if (!firstVisible) return;
    if (!visibleNav.value.find((n) => n.id === view.value)) view.value = firstVisible.id;
  },
  { immediate: true },
);

watch(view, (newView: string) => {
  if (route.path !== '/' + newView) router.push('/' + newView);
});

watch(() => route.path, (newPath: string) => {
  const newView = newPath.slice(1);
  if (newView && newView !== view.value && NAV.find((n) => n.id === newView)) view.value = newView;
});

const SESSION_KEY = 'tdl-demo-session';

onMounted(async () => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      applyProfile(JSON.parse(raw));
      await loadWeeksAndPickLatest();
      return;
    }
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
  }
});

async function login() {
  loginError.value = '';
  const sb = getSupabase();

  if (isSupabaseConfigured() && sb) {
    const username = loginName.value.trim().toLowerCase();
    if (!username) {
      loginError.value = 'Please enter user name.';
      return;
    }
    const { data: prof, error: pErr } = await sb
      .from('tdl_profiles')
      .select('id, username, display_name, role, password')
      .eq('username', username)
      .maybeSingle();
    if (pErr || !prof) {
      loginError.value = 'Username or password is incorrect.';
      return;
    }
    if (!loginPassword.value || prof.password !== loginPassword.value) {
      loginError.value = 'Username or password is incorrect.';
      return;
    }
    loginPassword.value = '';
    const appUser = {
      username: (prof.username || username).toLowerCase(),
      display_name: prof.display_name || '',
      role: prof.role,
      userId: prof.id,
    };
    applyProfile(appUser);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(appUser));
    await loadWeeksAndPickLatest();
    return;
  }

  const user = authenticateDemo(loginName.value, loginPassword.value);
  if (!user) {
    loginError.value = 'Invalid user name or password.';
    return;
  }
  loginPassword.value = '';
  applyProfile({ ...user, userId: '' });
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  await loadWeeksAndPickLatest();
}

async function logout() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(WEEK_KEY);
  loggedIn.value = false;
  loginPassword.value = '';
  loginError.value = '';
  signedUserId.value = '';
}

function applyProfile(user: { username: string; display_name: string; role: string; userId?: string }) {
  signedRole.value = user.role;
  signedName.value = user.display_name;
  signedUsername.value = user.username;
  signedUserId.value = user.userId ?? '';
  view.value = user.role === 'admin' ? 'data-entry' : 'dashboards';
  loggedIn.value = true;
}

function onSelfRoleChanged(newRole: string) {
  signedRole.value = newRole;
  if (!visibleNav.value.find((n) => n.id === view.value)) {
    view.value = visibleNav.value[0]?.id ?? 'dashboards';
  }
}

// The pages wait for this. Weeks arrive oldest first and the screen redraws before the
// latest week is picked, so the pages used to open the oldest week for a moment and
// load its data alongside the latest week's.
const pickingWeek = ref(false);
async function loadWeeksAndPickLatest() {
  pickingWeek.value = true;
  try {
    await weeksStore.loadAll();
    selectLatestWeek();
  } finally {
    pickingWeek.value = false;
  }
}

// The week a tab shows stays the one picked in the week bar, also after a page refresh.
// It is kept by start date, which a changed Week ID leaves alone.
const WEEK_KEY = 'tdl-selected-week';
const startIso = (w: WeekObj) => (w.week_start instanceof Date ? toIso(w.week_start) : String(w.week_start).slice(0, 10));
const endIso = (w: WeekObj) => (w.week_end instanceof Date ? toIso(w.week_end) : String(w.week_end).slice(0, 10));
watch(week, (w) => {
  if (!w || pickingWeek.value) return;
  try { sessionStorage.setItem(WEEK_KEY, startIso(w)); } catch { /* storage blocked: just don't remember */ }
});

// Opens the week picked last in this tab, else this week, else the latest one. It used to
// open the highest Week ID, so Week 52 won over the Week 1 that followed it.
function selectLatestWeek() {
  if (!weeks.value.length) return;
  let saved = '';
  try { saved = sessionStorage.getItem(WEEK_KEY) ?? ''; } catch { /* storage blocked */ }
  const today = toIso(new Date());
  let idx = saved ? weeks.value.findIndex((w) => startIso(w) === saved) : -1;
  if (idx < 0) idx = weeks.value.findIndex((w) => startIso(w) <= today && today <= endIso(w));
  if (idx < 0) idx = weeks.value.length - 1; // weeks are in date order
  weekIdx.value = idx;
}

async function createWeekFromHeader(event: { week?: WeekObj } | null) {
  const sourceWeek = event?.week || weeks.value[weekIdx.value];
  if (!sourceWeek) return;

  const week_start = toIso(addDays(new Date(sourceWeek.week_end), 1));
  const week_end   = toIso(addDays(new Date(week_start), 6));

  // Never add a second week over dates another week already covers — open that one instead.
  const isoOf = (d: Date | string) => (d instanceof Date ? toIso(d) : String(d).slice(0, 10));
  const existingIdx = weeks.value.findIndex(
    (w) => isoOf(w.week_start) <= week_end && isoOf(w.week_end) >= week_start,
  );
  if (existingIdx !== -1) {
    weekIdx.value = existingIdx;
    return;
  }

  const { data: created } = await weeksStore.create({
    week_start,
    week_end,
    status:        'draft' as const,
    plan_source:   String(sourceWeek.plan_source || 'LXML'),
    header_locked: false,
  });

  if (created) {
    await carryPatternsToWeek(sourceWeek.week_id, created.week_id, week_end);
    weekIdx.value = weeks.value.findIndex((w) => w.week_id === created.week_id);
  }
}

async function carryPatternsToWeek(fromWeekId: number, toWeekId: number, blastDate: string) {
  // The carry reads the source week, so make sure that is what the stores hold —
  // creating a week from another view can leave a different week loaded.
  if (Number(patternsStore.loadedWeekId) !== Number(fromWeekId)) {
    await patternsStore.loadByWeek(fromWeekId);
  }
  if (Number(drillLogStore.loadedWeekId) !== Number(fromWeekId)) {
    await drillLogStore.loadByWeek(fromWeekId);
  }

  // Metres drilled live in the drill log — `actual_drilling_m` on the pattern row
  // is never written back, so read progress the way the dashboards do.
  const drilledByPattern = new Map<string, number>();
  for (const e of drillLogStore.drillLog) {
    if (Number(e.week_id) !== Number(fromWeekId)) continue;
    const m = Number(e.total_drilling_m || 0) + Number(e.redrill_m || 0);
    drilledByPattern.set(e.pattern_id, (drilledByPattern.get(e.pattern_id) ?? 0) + m);
  }

  const open = patternsStore.patterns
    .filter((p) => Number(p.week_id) === Number(fromWeekId))
    // Anything not blasted yet has to follow into the new week — including patterns
    // already drilled to 100% that are still waiting for their blast.
    .filter((p) => !patternBlasted(p) || carryPlan(p, drilledByPattern).remaining > 0);

  if (!open.length) return;

  const carries = open.map((src) => {
    const { planM, doneM, remaining } = carryPlan(src, drilledByPattern);
    const { carried_progress_pct: _cp, id: _id, created_at: _ca, updated_at: _ua, ...rest } = src as any;
    void _cp; void _id; void _ca; void _ua;
    return {
      ...rest,
      week_id:             toWeekId,
      pit_priority:        0,
      carried_drilling_m:  doneM,
      effective_m:         remaining,
      actual_drilling_m:   0,
      drilling_pct:        planM > 0 ? +Math.min(100, (doneM / planM) * 100).toFixed(1) : 0,
      planned_blast_date:  blastDate,
      actual_blast_date:   null,
      actual_blast_vol_bcm: 0,
      blast_td_updated:    false,
      status:              'pending' as const,
      risk:                'on-track' as const,
    };
  });
  await patternsStore.upsertMany(carries);
}

// Total plan vs. metres already drilled (previous weeks + this week's log).
function carryPlan(pattern: AppPattern, drilledByPattern: Map<string, number>) {
  const planM   = Number(pattern.plan_total_drilling_m || pattern.effective_m || 0);
  const drilled = drilledByPattern.get(pattern.pattern_id) ?? Number(pattern.actual_drilling_m || 0);
  const doneM   = +Math.min(planM, Number(pattern.carried_drilling_m || 0) + drilled).toFixed(1);
  return { planM, doneM, remaining: +Math.max(0, planM - doneM).toFixed(1) };
}

interface AppPattern { week_id: number; pattern_id: string; status: string; actual_blast_vol_bcm: number; [key: string]: unknown; }

function patternDone(pattern: AppPattern) {
  const status = String(pattern.status || '').toLowerCase();
  return status === 'done' || status === 'complete' || status === 'blasting' || Number(pattern.actual_blast_vol_bcm || 0) > 1;
}

// Blasted *successfully* — i.e. the TD blast volume is recorded. `blasting` only
// means the blast is queued, so those patterns still count as unfinished.
function patternBlasted(pattern: AppPattern) {
  const blastRecorded = Boolean(pattern.blast_td_updated) || Number(pattern.actual_blast_vol_bcm || 0) > 1;
  if (String(pattern.status || '').toLowerCase() === 'blasting') return blastRecorded;
  return blastRecorded || patternDone(pattern);
}

async function deleteWeekFromHeader(event: { week?: WeekObj } | null) {
  if (weeks.value.length <= 1) return;
  const target = event?.week || weeks.value[weekIdx.value];
  const targetIndex = weeks.value.findIndex((w) => w.week_id === target.week_id);
  if (targetIndex === -1) return;
  await weeksStore.destroy(target.week_id);
  weekIdx.value = Math.max(0, Math.min(targetIndex - 1, weeks.value.length - 1));
}

async function createFirstWeek() {
  const { week_start, week_end } = currentWeekBounds();
  const { data: created } = await weeksStore.create({
    week_start,
    week_end,
    status:        'draft' as const,
    plan_source:   'LXML',
    header_locked: false,
  });

  if (created) {
    weekIdx.value = weeks.value.findIndex((w) => w.week_id === created.week_id);
    view.value = 'data-entry';
  }
}

function currentWeekBounds() {
  const today = new Date();
  const day = today.getDay();
  const daysSinceSaturday = (day + 1) % 7;
  const start = addDays(today, -daysSinceSaturday);
  const end = addDays(start, 6);
  return {
    week_start: toIso(start),
    week_end: toIso(end),
  };
}

function toIso(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function viewTitle(v: string) {
  if (v === 'data-entry') return 'Data Entry';
  if (v === 'plan-daily') return 'Plan Daily';
  if (v === 'user-access') return 'User Access';
  return 'Dashboards';
}
</script>

<style scoped>
.empty-state {
  max-width: 520px;
  margin: 56px auto;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  text-align: center;
}

.empty-state h2 {
  margin: 0;
  font-size: 18px;
}

.empty-state p {
  margin: 8px 0 18px;
  color: var(--ink-3);
  font-size: 13px;
}
</style>
