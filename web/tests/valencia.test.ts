import assert from "node:assert/strict";
import { parseValencia, genderFromCategory } from "../lib/platforms/valencia";
import { detectLink } from "../lib/platforms";
import { nameMatches } from "../lib/platforms/common";

const meia = `<table id="tabModulos" class="hover"><thead><tr><th>Official pos.</th><th>Race number</th><th>Place Cat.</th><th>Name</th>
<th>Official time</th><th>Real Time</th><th>Real Average</th><th>Category</th><th>Club</th></tr></thead><tbody>
<tr><td>353</td><td>262</td><td>42</td><td class="text-uppercase"><a href="#" class="blnk" data-id="262">SILVA, MONICA</a></td>
<td>1:12:39</td><td>1:12:38</td><td class="text-center">3,27</td><td>F-SENIOR</td><td>INDEPENDIENTE</td></tr>
<tr><td>900</td><td>1001</td><td>80</td><td><a>Gama da Silva, António</a></td><td>1:25:00</td><td>1:24:50</td><td>4,01</td><td>M-M40</td><td>Clube de Futebol de Oliveira do Douro</td></tr>
</tbody></table>`;
const [a, b] = parseValencia(meia);
assert.deepEqual([a.name, a.bib, a.gender, a.category, a.club, a.position, a.positionCategory, a.timeOfficialMs, a.timeChipMs],
  ["SILVA, MONICA", "262", "F", "F-SENIOR", null, 353, 42, (72 * 60 + 39) * 1000, (72 * 60 + 38) * 1000]);
assert.equal(b.gender, "M");
assert.equal(b.club, "Clube de Futebol de Oliveira do Douro");
assert.ok(nameMatches("António Gama da Silva", b.name));

// maratona: sem coluna Club
const mar = `<table id="tabModulos"><thead><tr><th>OFFICIAL POS.</th><th>RACE NUMBER</th><th>PLACE CAT.</th><th>NAME</th><th>OFFICIAL TIME</th><th>REAL TIME</th><th>REAL AVERAGE</th><th>CATEGORY</th></tr></thead>
<tbody><tr><td>474</td><td>2666</td><td>281</td><td><a>Gama da Silva, António</a></td><td>2:28:25</td><td>2:28:21</td><td>3,31</td><td>M-SENIOR</td></tr>
<tr><td colspan="8">No data available in this table</td></tr></tbody></table>`;
const m = parseValencia(mar);
assert.equal(m.length, 1);
assert.deepEqual([m[0].position, m[0].club, m[0].timeOfficialMs], [474, null, (2 * 3600 + 28 * 60 + 25) * 1000]);
assert.deepEqual(parseValencia("<p>nada</p>"), []);
assert.equal(genderFromCategory("W35"), "F");
assert.equal(genderFromCategory("M-SENIOR"), "M");

assert.deepEqual(detectLink("https://resultados.valenciaciudaddelrunning.com/en/maraton.php?y=2026"),
  { platform: "valencia", url: "https://resultados.valenciaciudaddelrunning.com/en/maraton-buscar.php?y=2026", params: {} });
console.log("valencia: ok");
