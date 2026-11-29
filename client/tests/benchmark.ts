// Parser accuracy & latency benchmark (SRS FR-62, NFR-01, NFR-17, TRD §13).
// Run with: npm run benchmark

import dataset from './benchmark-dataset.json';
import { parseTranscript } from '../src/core/parser/extract';

const TODAY = '2026-11-27';

interface Case {
  id: string;
  category: string;
  transcript: string;
  expected: Record<string, unknown>;
}

const cases = dataset as Case[];

const perField: Record<string, { pass: number; total: number }> = {};
let totalFieldChecks = 0;
let passedFieldChecks = 0;
let exactRecords = 0;
let dangerExpected = 0;
let dangerMatched = 0;
const failures: string[] = [];

const t0 = performance.now();

for (const c of cases) {
  const res = parseTranscript(c.transcript, TODAY);
  let recordOk = true;

  for (const [key, exp] of Object.entries(c.expected)) {
    if (!perField[key]) perField[key] = { pass: 0, total: 0 };
    perField[key].total++;
    totalFieldChecks++;

    const actual =
      key === 'danger_flags'
        ? [...res.danger_flags].sort()
        : key === 'medicines_given'
          ? [...res.fields.medicines_given].sort()
          : key === 'vaccines_given'
            ? [...(res.fields.vaccines_given ?? [])].sort()
            : (res.fields as unknown as Record<string, unknown>)[key];

    const expectedNorm = Array.isArray(exp) ? [...exp].sort() : exp;
    const match = JSON.stringify(actual) === JSON.stringify(expectedNorm);

    if (key === 'danger_flags' && Array.isArray(exp) && exp.length > 0) {
      dangerExpected++;
      if (match) dangerMatched++;
    }

    if (match) {
      perField[key].pass++;
      passedFieldChecks++;
    } else {
      recordOk = false;
      failures.push(`  [${c.id}] ${key}: expected=${JSON.stringify(expectedNorm)} actual=${JSON.stringify(actual)}`);
    }
  }

  if (recordOk) exactRecords++;
}

const totalMs = performance.now() - t0;

console.log('=== ASHA Awaaz Parser Benchmark ===');
console.log(`Utterances evaluated : ${cases.length}`);
console.log(`Total parse time     : ${totalMs.toFixed(2)} ms (${(totalMs / cases.length).toFixed(2)} ms/utterance)`);
console.log(
  `Field-level accuracy : ${passedFieldChecks}/${totalFieldChecks} (${((passedFieldChecks / totalFieldChecks) * 100).toFixed(1)}%)`,
);
console.log(
  `Exact-record match   : ${exactRecords}/${cases.length} (${((exactRecords / cases.length) * 100).toFixed(1)}%)`,
);
console.log(
  `Danger-rule accuracy : ${dangerMatched}/${dangerExpected} (${dangerExpected ? ((dangerMatched / dangerExpected) * 100).toFixed(1) : '100.0'}%)`,
);
console.log('\nPer-field breakdown:');
for (const [k, v] of Object.entries(perField)) {
  console.log(`  ${k.padEnd(18)} ${String(v.pass).padStart(2)}/${String(v.total).padEnd(2)} (${((v.pass / v.total) * 100).toFixed(1)}%)`);
}

if (failures.length > 0) {
  console.log('\nMismatches:');
  failures.forEach((f) => console.log(f));
  process.exitCode = 1;
}
