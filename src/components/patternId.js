// Pattern IDs read PIT_<RL>RL_<bench>M_<seq>_<TYPE>, e.g. NLU01_190RL_7.5M_101_TRI.
// A pattern that spans more than one bench lists every height, joined by "_&_",
// e.g. DSW04B_160RL_5M_&_10M_103_PRO.

const BENCH_SOURCE = String.raw`[0-9]+(?:\.[0-9]+)?M`;
export const BENCHES_SOURCE = String.raw`${BENCH_SOURCE}(?:_&_${BENCH_SOURCE})*`;
export const PATTERN_ID_SOURCE = String.raw`[A-Z]+[0-9]+[A-Z]*_[0-9]+RL_${BENCHES_SOURCE}_[0-9]+_[A-Z0-9]+(?:_[A-Z0-9]+)*`;
export const PATTERN_RE = new RegExp(`^${PATTERN_ID_SOURCE}$`);

const PARTS_RE = new RegExp(
  String.raw`^([A-Z]+[0-9]+[A-Z]*)_([0-9]+)RL_(${BENCHES_SOURCE})_([0-9]+)_([A-Z0-9]+(?:_[A-Z0-9]+)*)$`,
);

// "5M & 10M", "5M&10M", "5M_&10M" → "5M_&_10M"
export function normalizeBenchJoins(text) {
  return String(text ?? '').replace(/([0-9]M)[\s_]*&[\s_]*(?=[0-9])/gi, '$1_&_');
}

export function canonicalPatternId(value) {
  return normalizeBenchJoins(String(value ?? '').trim().toUpperCase());
}

// bench_height_m is a single number, so a multi-bench pattern keeps its first
// height there; `benches` and `bench_label` keep the whole list.
export function parsePatternId(patternId) {
  const match = canonicalPatternId(patternId).match(PARTS_RE);
  if (!match) return null;
  const benches = match[3].split('_&_').map((bench) => parseFloat(bench));
  return {
    pit_name: match[1],
    rl_level: +match[2],
    bench_height_m: benches[0],
    benches,
    bench_label: match[3],
    seq: +match[4],
    pattern_type: match[5],
  };
}
