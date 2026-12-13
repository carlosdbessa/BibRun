import assert from "node:assert/strict";
import { parseGrid, formState, searchTerm, hasPage } from "../lib/platforms/aspxgrid";
import { detectLink } from "../lib/platforms";

const page = "https://www.alegromeiamaratonadesetubal.pt/results/forms/pt/classificacao_meia.aspx";
const html = `<form><input type="hidden" name="__VIEWSTATE" id="__VIEWSTATE" value="abc" />
<input type="hidden" name="__VIEWSTATEGENERATOR" value="G1" /><input type="hidden" name="__EVENTVALIDATION" value="EV" />
<table class="responstable" id="myGridView"><caption><h2>Resultados da pesquisa</h2></caption><tbody>
<tr><th>Lugar</th><th>Dorsal</th><th>Nome</th></tr>
<tr><td><span id="myGridView_lblLugar_0">28</span>&nbsp;</td><td><span id="myGridView_lblDorsal_0">334</span></td>
<td><span id="myGridView_lblNomeDorsal_0">João Gonçalo Da Silva Francisco</span></td><td><span id="myGridView_lblTempoFinal_0">01:29:12</span></td>
<td><span id="myGridView_lblEscalao_0">Senior</span></td><td><span id="myGridView_lblSexo_0">M</span></td><td><span id="myGridView_lblClube_0"></span></td>
<td><span id="myGridView_lblLugarEscalao_0">12</span></td><td><span id="myGridView_lblTempoFinalChip_0">01:29:07</span></td>
<td><span><a id="myGridView_Hyperlink1_0" href="../../php/diploma_meia.php?DORSAL=334">Imprimir</a></span></td></tr>
</tbody></table></form>`;

assert.deepEqual(formState(html), { __VIEWSTATE: "abc", __VIEWSTATEGENERATOR: "G1", __EVENTVALIDATION: "EV" });
const [h] = parseGrid(html, page);
assert.deepEqual(
  [h.name, h.bib, h.gender, h.category, h.club, h.position, h.positionCategory, h.timeOfficialMs, h.timeChipMs],
  ["João Gonçalo Da Silva Francisco", "334", "M", "Senior", null, 28, 12, (1 * 3600 + 29 * 60 + 12) * 1000, (1 * 3600 + 29 * 60 + 7) * 1000],
);
assert.equal(h.certificateUrl, "https://www.alegromeiamaratonadesetubal.pt/results/php/diploma_meia.php?DORSAL=334");
assert.deepEqual(parseGrid("<p>sem tabela</p>", page), []);
assert.equal(searchTerm("Carlos Bessa"), "bessa");
assert.deepEqual(detectLink(page), { platform: "aspxgrid", url: page, params: {} });
assert.ok(hasPage(`<a href="javascript:__doPostBack('myGridView','Page$2')">2</a>`, 2));
assert.ok(!hasPage(html, 2));
console.log("aspxgrid: ok");
