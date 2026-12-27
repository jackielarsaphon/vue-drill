import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getSupabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { WEEKS } from '../components/data.js'

export interface Week {
  week_id: number
  week_start: string | Date
  week_end: string | Date
  status: 'draft' | 'active' | 'locked' | 'archived'
  plan_source: string
  header_locked: boolean
}

type WeekPayload = Omit<Week, 'week_id'>

// Tables holding a week_id with no foreign key to tdl_weeks: the database won't carry a
// changed Week ID over to them, so the app does.
const WEEK_ID_TABLES_WITHOUT_CASCADE = ['tdl_fuel_log', 'tdl_downtime'] as const

function configuredClient() {
  const sb = getSupabase()
  if (!sb) throw new Error('Supabase not configured')
  return sb
}

function startDay(w: { week_start: string | Date }): string {
  const d = w.week_start
  if (d instanceof Date) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return String(d ?? '').slice(0, 10)
}

// Weeks are kept in date order, not Week ID order: Week IDs can start again (Week 52
// is followed by Week 1), and ‹ › and "the latest week" go by the calendar.
function inDateOrder(list: Week[]): Week[] {
  return list.sort((a, b) => startDay(a).localeCompare(startDay(b)))
}

function mapRow(w: any): Week {
  return {
    week_id:       w.week_id,
    week_start:    w.week_start,
    week_end:      w.week_end,
    status:        w.status ?? 'draft',
    plan_source:   w.plan_source ?? 'LXML',
    header_locked: w.header_locked ?? false,
  }
}

export const useWeeksStore = defineStore('weeks', () => {
  const weeks = ref<Week[]>([])
  const loading = ref(false)
  const error = ref('')

  async function loadAll() {
    loading.value = true
    error.value = ''
    try {
      if (isSupabaseConfigured()) {
        const sb = configuredClient()
        const { data, error: err } = await sb
          .from('tdl_weeks')
          .select('week_id, week_start, week_end, status, plan_source, header_locked')
          .order('week_start', { ascending: true })
        if (err) throw err
        weeks.value = inDateOrder((data ?? []).map(mapRow))
      } else {
        await new Promise((r) => setTimeout(r, 80))
        weeks.value = inDateOrder((WEEKS as any[]).map((w) => ({ ...w, header_locked: w.header_locked ?? false })))
      }
    } catch (err: any) {
      error.value = err?.message ?? String(err)
    } finally {
      loading.value = false
    }
  }

  async function create(payload: Partial<WeekPayload>): Promise<{ data: Week | null; error: Error | null }> {
    try {
      if (isSupabaseConfigured()) {
        const sb = configuredClient()
        const { data, error: err } = await sb
          .from('tdl_weeks')
          .insert({
            week_start:    payload.week_start,
            week_end:      payload.week_end,
            status:        payload.status ?? 'draft',
            plan_source:   payload.plan_source ?? 'LXML',
            header_locked: payload.header_locked ?? false,
          })
          .select('week_id, week_start, week_end, status, plan_source, header_locked')
          .single()
        if (err) throw err
        const created = mapRow(data)
        weeks.value.push(created)
        inDateOrder(weeks.value)
        return { data: created, error: null }
      } else {
        const week_id = (WEEKS as any[]).reduce((max: number, w: any) => Math.max(max, w.week_id), 0) + 1
        const created: Week = {
          week_id,
          week_start:    payload.week_start!,
          week_end:      payload.week_end!,
          status:        payload.status ?? 'draft',
          plan_source:   payload.plan_source ?? 'LXML',
          header_locked: payload.header_locked ?? false,
        }
        ;(WEEKS as any[]).push(created)
        weeks.value.push({ ...created })
        inDateOrder(weeks.value)
        return { data: created, error: null }
      }
    } catch (err: any) {
      error.value = err?.message ?? String(err)
      return { data: null, error: err instanceof Error ? err : new Error(error.value) }
    }
  }

  async function update(weekId: number, payload: Partial<Week>): Promise<{ data: Week | null; error: Error | null }> {
    const idx = weeks.value.findIndex((w) => w.week_id === weekId)
    if (idx < 0) return { data: null, error: new Error('Week not found') }
    try {
      if (isSupabaseConfigured()) {
        const sb = configuredClient()
        const { error: err } = await sb.from('tdl_weeks').update(payload).eq('week_id', weekId)
        if (err) throw err
        // A new Week ID reaches patterns, drill log and daily targets through their
        // foreign keys (ON UPDATE CASCADE). Fuel and downtime have no such key, so they
        // kept the old number and vanished from the week: Week 63 → 49 left 45 rows behind.
        const newId = payload.week_id
        if (newId != null && Number(newId) !== Number(weekId)) {
          for (const table of WEEK_ID_TABLES_WITHOUT_CASCADE) {
            const { error: moveErr } = await sb.from(table).update({ week_id: newId }).eq('week_id', weekId)
            if (moveErr) {
              Object.assign(weeks.value[idx], payload)
              throw new Error(`Week ${weekId} is now Week ${newId}, but its ${table} rows still say ${weekId}: ${moveErr.message}`)
            }
          }
        }
      } else {
        const master = (WEEKS as any[]).find((w: any) => w.week_id === weekId)
        if (master) Object.assign(master, payload)
      }
      Object.assign(weeks.value[idx], payload)
      return { data: { ...weeks.value[idx] }, error: null }
    } catch (err: any) {
      error.value = err?.message ?? String(err)
      return { data: null, error: err instanceof Error ? err : new Error(error.value) }
    }
  }

  async function destroy(weekId: number): Promise<{ error: Error | null }> {
    try {
      if (isSupabaseConfigured()) {
        const sb = configuredClient()
        const { error: err } = await sb.from('tdl_weeks').delete().eq('week_id', weekId)
        if (err) throw err
      } else {
        const idx = (WEEKS as any[]).findIndex((w: any) => w.week_id === weekId)
        if (idx >= 0) (WEEKS as any[]).splice(idx, 1)
      }
      weeks.value = weeks.value.filter((w) => w.week_id !== weekId)
      return { error: null }
    } catch (err: any) {
      error.value = err?.message ?? String(err)
      return { error: err instanceof Error ? err : new Error(error.value) }
    }
  }

  return { weeks, loading, error, loadAll, create, update, destroy }
})
