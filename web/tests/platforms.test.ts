import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nameMatches, parseTimeMs, genderFrom, displayName } from "../lib/platforms/common";
import { parseResults } from "../lib/platforms/runporto";
import { parseRecordePessoal, parseTimingsense, parseEventsport, parseSinctime, eventsportRows, eventsportCheckpointFromPage } from "../lib/platforms/others";
import { detectLink } from "../lib/platforms";
import { parseGlobal, parseProva } from "../lib/platforms/xistarca";

const F = "../ingest/tests/fixtures/";
const read = (f: string) => readFileSync(F + f, "utf-8");

// nomes
assert.ok(nameMatches("Carlos Bessa", "BESSA, Carlos"));
assert.ok(nameMatches("carlos bessa", "Carlos Miguel Bessa"));
assert.ok(!nameMatches("Carlos Bessa", "Carlos Silva"));
assert.equal(parseTimeMs("02:49:44"), ((2 * 60 + 49) * 60 + 44) * 1000);
assert.equal(parseTimeMs("0:51:38.905"), (51 * 60 + 38) * 1000 + 905);
assert.equal(genderFrom(null, "Vet 40 - FEM"), "F");
assert.equal(displayName("CARLOS DA BESSA"), "Carlos da Bessa");

// Runporto / Maratona do Porto (cabeçalhos PT e EN)
const rp = parseResults(read("runporto_page1.html"), "https://www.runporto.com/pt/eventos/a/b/resultados/");
assert.equal(rp.length, 2);
assert.deepEqual([rp[0].name, rp[0].bib, rp[0].gender, rp[0].position, rp[0].positionCategory], ["Rui Exemplo", "5", "M", 1, 1]);
assert.equal(rp[0].certificateUrl, "https://www.runporto.com/pt/diploma_pdf/1685638/");
const mdp = `<table><thead><tr><th>Pos.</th><th>Esc.</th><th>Pos. Esc.</th><th>Dorsal</th><th>Name</th><th>Gender</th><th>Nac.</th><th>Club / Team</th><th>Time</th><th></th></tr></thead>
<tbody><tr><td>246</td><td>M20</td><td>92</td><td>546</td><td>Carlos Bessa</td><td>M</td><td>PT</td><td></td><td><a href="1691124">03:02:49</a></td><td><a href="/en/diploma_pdf/1691124/"></a></td></tr></tbody></table>`;
const m = parseResults(mdp, "https://www.maratonadoporto.com/en/provisional-results-2026/");
assert.deepEqual([m[0].position, m[0].positionCategory, m[0].bib, m[0].timeOfficialMs, m[0].sourceRef], [246, 92, "546", (3 * 3600 + 2 * 60 + 49) * 1000, "1691124"]);
assert.equal(m[0].certificateUrl, "https://www.maratonadoporto.com/en/diploma_pdf/1691124/");

// Recorde Pessoal
const rec = parseRecordePessoal(read("recordepessoal_page1.html"));
assert.deepEqual([rec[0].name, rec[0].category, rec[0].positionCategory, rec[0].gender], ["RUI EXEMPLO", "SEN M", 1, "M"]);

// Timingsense: só classificados e nunca a data de nascimento
const ts = parseTimingsense(JSON.parse(read("timingsense_participants.json")), "10Km");
assert.equal(ts.length, 2);
assert.equal(ts[0].timeChipMs, 2025352);
assert.ok(!JSON.stringify(ts).includes("1990-01-01"));

// EventSport
const esText = read("eventsport_sample.txt");
const es = parseEventsport(JSON.parse(esText.slice(esText.indexOf("["))));
assert.equal(es.length, 2);
assert.equal(es[0].timeOfficialMs, (29 * 60 + 54) * 1000);
assert.ok(!JSON.stringify(es).includes("01-01-2000"));

// SincTime
const st = parseSinctime(JSON.parse(read("sinctime_results.json")), "Corrida 10km");
assert.equal(st.length, 2);
assert.deepEqual([st[0].gender, st[0].position, st[0].positionGender], ["F", 137, 9]);

// links colados
assert.deepEqual(detectLink("https://www.maratonadoporto.com/pt/resultados-2019/?race=347&page=3"), { platform: "maratonadoporto", url: "https://www.maratonadoporto.com/pt/resultados-2019/", params: { race: "347" } });
assert.equal(detectLink("https://www.runporto.com/pt/eventos/x/x-2026/resultados/?page=2")?.url, "https://www.runporto.com/pt/eventos/x/x-2026/resultados/");
assert.deepEqual(detectLink("https://xistarca.pt/eventos/a/#/ranking/80c4972d-e4c3-4e48-a9e7-ebd22ce24c55/10Km/ranking/individual")?.params, { competition: "80c4972d-e4c3-4e48-a9e7-ebd22ce24c55", race: "10Km" });
assert.equal(detectLink("https://69voltaparanhos.eventsport.run/")?.platform, "eventsport");
assert.deepEqual(detectLink("http://www.sinctime.com/evento/546/resultados-live")?.params, { event: "546" });
assert.equal(detectLink("https://www.recordepessoal.pt/resultados?class=5273")?.platform, "recordepessoal");
assert.equal(detectLink("https://lap2go.com/pt/event/x/results/10KM"), null);
console.log("OK: todos os testes de parsing passaram");

// Xistarca: pesquisa global e página da prova (estrutura de xistarca.pt/historico)
const xg = parseGlobal(`<table><thead><tr><th scope="col">Nome</th><th scope="col">Prova</th><th scope="col">Data</th><th scope="col">Pos.</th><th scope="col">Escalão</th><th scope="col">Tempo</th></tr></thead>
<tbody><tr><th scope="row">RUI EXEMPLO</th><td><a href="https://xistarca.pt/historico/14652-meia-maratona-x-2026/?q=RUI%20EXEMPLO">Meia X 2026</a></td><td>8 nov 2026</td><td>1005</td><td>Vet III M</td><td>2:02:59</td></tr>
<tr><th scope="row">Rui Exemplo</th><td><a href="https://xistarca.pt/historico/13317-sao-silvestre-2025/?q=Rui%20Exemplo">São Silvestre 2025</a></td><td>14 dez 2025</td><td>2959</td><td>Vet III M</td><td>0:56:39</td></tr></tbody></table>
<a href="https://xistarca.pt/historico/?q=Rui+Exemplo&pg=2">Seguinte →</a>`);
assert.equal(xg.rows.length, 2);
assert.ok(xg.hasNext);
assert.deepEqual([xg.rows[0].provaId, xg.rows[0].provaUrl, xg.rows[0].position, xg.rows[0].category, xg.rows[0].timeMs],
  ["14652", "https://xistarca.pt/historico/14652-meia-maratona-x-2026/", 1005, "Vet III M", (2 * 3600 + 2 * 60 + 59) * 1000]);
const xp = parseProva(`<table><thead><tr><th>Pos.</th><th>Dorsal</th><th>Nome</th><th>Equipa</th><th>Escalão</th><th>Pos. esc.</th><th>Tempo bruto</th><th>Tempo líquido</th></tr></thead>
<tbody><tr><td>2959</td><td>5456</td><th scope="row">Rui Exemplo</th><td>-</td><td>Vet III M</td><td>335</td><td>0:59:03</td><td>0:56:39</td></tr></tbody></table>`);
assert.deepEqual([xp[0].name, xp[0].bib, xp[0].club, xp[0].gender, xp[0].position, xp[0].positionCategory, xp[0].timeOfficialMs, xp[0].timeChipMs],
  ["Rui Exemplo", "5456", null, "M", 2959, 335, (59 * 60 + 3) * 1000, (56 * 60 + 39) * 1000]);
assert.deepEqual(detectLink("https://xistarca.pt/historico/13317-sao-silvestre-el-corte-ingles-2025/?q=Rui"),
  { platform: "xistarca", url: "https://xistarca.pt/historico/13317-sao-silvestre-el-corte-ingles-2025/", params: { id: "13317" } });

// EventSport, formato atual: JSON dentro de <label id="rk_html_list">, desclassificados à parte
const esNew = `<label id="categories_option" class="hidden">1</label>
<label id="rk_html_list" class="hidden">[{"dorsal":"3022","id":11,"team":"Clube A","name":"Rui","surname":"Exemplo","gender":"M","date":"1990-01-01","time":"00:29:54","time_official":"00:29:53","cat":"S\u00e9niores","mnumpos":1,"pos_cat":1,"pos_gender":1},{"dorsal":"9","id":12,"name":"Ana","surname":"Desclassificada","gender":"F","time":"00:35:00","time_official":"00:34:58","mnumpos":2}]</label>
<label id="rk_desqualified" class="hidden">12</label>`;
const esN = parseEventsport(eventsportRows(esNew));
assert.equal(esN.length, 1);
assert.deepEqual([esN[0].name, esN[0].bib, esN[0].timeOfficialMs, esN[0].timeChipMs, esN[0].category], ["Rui Exemplo", "3022", (29 * 60 + 54) * 1000, (29 * 60 + 53) * 1000, "Séniores"]);
assert.ok(!("date" in esN[0]));
assert.equal(parseEventsport(eventsportRows('1 0[{"name":"A","surname":"B","time":"00:30:00"}]')).length, 1); // formato antigo

assert.equal(eventsportCheckpointFromPage(`<select><option value="1">Corrida 10 Km</option></select><select><option value="1">1</option><option value="2">2</option><option value="3">Final</option></select>`), "3");

console.log("platforms.test.ts: OK");
