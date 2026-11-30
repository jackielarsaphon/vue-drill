// An in-memory stand-in for the Supabase client, used in place of src/lib/supabaseClient.js
// (see jest.config.cjs). It answers the query-builder calls the stores make, records each
// request, and lets a test hold a reply back or make it fail.

type Row = Record<string, any>;
type Filter = { op: 'eq' | 'gte' | 'lte' | 'in'; column: string; value: any };

export type Request = {
  table: string;
  action: 'select' | 'insert' | 'upsert' | 'update' | 'delete';
  filters: Filter[];
  orders: { column: string; ascending: boolean }[];
  payload?: any;
  options?: any;
};

type Reply = { data: any; error: any };
type Gate = { match: (r: Request) => boolean; wait?: Promise<void>; error?: string; once: boolean };

export const db: Record<string, Row[]> = {};
export const requests: Request[] = [];
let gates: Gate[] = [];
let nextId = 1;

export function reset(tables: Record<string, Row[]> = {}) {
  for (const k of Object.keys(db)) delete db[k];
  for (const [k, rows] of Object.entries(tables)) db[k] = rows.map((r) => ({ ...r }));
  requests.length = 0;
  gates = [];
  nextId = 100000;
}

/** Holds back the reply to the next matching request until `release()` is called. */
export function hold(match: (r: Request) => boolean) {
  let release!: () => void;
  const wait = new Promise<void>((res) => (release = res));
  gates.push({ match, wait, once: true });
  return release;
}

/** Makes matching requests fail with `message` (every time, until reset). */
export function fail(match: (r: Request) => boolean, message = 'simulated outage') {
  gates.push({ match, error: message, once: false });
}

const matches = (row: Row, f: Filter) => {
  const v = row[f.column];
  if (f.op === 'eq') return String(v) === String(f.value);
  if (f.op === 'in') return (f.value as any[]).map(String).includes(String(v));
  if (f.op === 'gte') return String(v) >= String(f.value);
  return String(v) <= String(f.value);
};

async function run(req: Request, single: boolean): Promise<Reply> {
  requests.push(req);
  for (const g of [...gates]) {
    if (!g.match(req)) continue;
    if (g.once) gates = gates.filter((x) => x !== g);
    if (g.wait) await g.wait;
    if (g.error) return { data: null, error: { message: g.error } };
  }
  const table = (db[req.table] ??= []);
  const pick = () => table.filter((r) => req.filters.every((f) => matches(r, f)));
  let out: Row[] = [];
  if (req.action === 'select') {
    out = pick().map((r) => ({ ...r }));
    for (const o of [...req.orders].reverse()) {
      out.sort((a, b) => {
        const x = a[o.column], y = b[o.column];
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        return o.ascending ? c : -c;
      });
    }
  } else if (req.action === 'insert' || req.action === 'upsert') {
    const keys = String(req.options?.onConflict ?? '').split(',').filter(Boolean);
    for (const row of [].concat(req.payload)) {
      const found = keys.length ? table.find((r) => keys.every((k) => String(r[k]) === String((row as Row)[k]))) : undefined;
      if (found && req.action === 'upsert') Object.assign(found, row);
      else table.push({ id: nextId++, ...(row as Row) });
      out.push({ ...(found ?? table[table.length - 1]) });
    }
  } else if (req.action === 'update') {
    for (const r of pick()) out.push({ ...Object.assign(r, req.payload) });
  } else {
    const doomed = pick();
    db[req.table] = table.filter((r) => !doomed.includes(r));
  }
  if (single) return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: `expected 1 row, got ${out.length}` } };
  return { data: out, error: null };
}

class Query implements PromiseLike<Reply> {
  private req: Request;
  private one = false;
  constructor(table: string) {
    this.req = { table, action: 'select', filters: [], orders: [] };
  }
  select() { return this; }
  insert(payload: any) { Object.assign(this.req, { action: 'insert', payload }); return this; }
  upsert(payload: any, options?: any) { Object.assign(this.req, { action: 'upsert', payload, options }); return this; }
  update(payload: any) { Object.assign(this.req, { action: 'update', payload }); return this; }
  delete() { this.req.action = 'delete'; return this; }
  eq(column: string, value: any) { this.req.filters.push({ op: 'eq', column, value }); return this; }
  gte(column: string, value: any) { this.req.filters.push({ op: 'gte', column, value }); return this; }
  lte(column: string, value: any) { this.req.filters.push({ op: 'lte', column, value }); return this; }
  in(column: string, value: any[]) { this.req.filters.push({ op: 'in', column, value }); return this; }
  order(column: string, { ascending = true } = {}) { this.req.orders.push({ column, ascending }); return this; }
  single() { this.one = true; return this; }
  maybeSingle() { this.one = true; return this; }
  then<A = Reply, B = never>(ok?: ((v: Reply) => A | PromiseLike<A>) | null, bad?: ((e: any) => B | PromiseLike<B>) | null) {
    return run(this.req, this.one).then(ok, bad);
  }
}

const client = { from: (table: string) => new Query(table) };

// The same exports as src/lib/supabaseClient.js.
export const getSupabase = () => client;
export const isSupabaseConfigured = () => true;
export const getDemoOverrideRole = () => '';
