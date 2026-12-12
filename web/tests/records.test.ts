import assert from "node:assert/strict";
import { formatMark, parseTime } from "../lib/records";

const cases: [string, number][] = [
  ["2:06:36", 7596000], ["13:02.86", 782860], ["1:43,86", 103860], ["52.19", 52190], ["59:40", 3580000], ["1:08:33", 4113000],
];
for (const [s, ms] of cases) assert.equal(parseTime(s), ms, s);
assert.equal(parseTime("abc"), null);
assert.equal(parseTime("1:75"), null);
assert.equal(formatMark({ mark_ms: 7596000, mark_m: null }), "2:06:36");
assert.equal(formatMark({ mark_ms: 782860, mark_m: null }), "13:02.86");
assert.equal(formatMark({ mark_ms: 52190, mark_m: null }), "52.19");
assert.equal(formatMark({ mark_ms: 790000, mark_m: null }), "13:10");
assert.match(formatMark({ mark_ms: null, mark_m: 20942 }), /^20\s?942 m$/);
console.log("records: ok");
