import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { nameMatches, parseTimeMs, genderFrom, displayName } from "../lib/platforms/common";
import { parseResults } from "../lib/platforms/runporto";
import { parseRecordePessoal, parseTimingsense, parseEventsport, parseSinctime } from "../lib/platforms/others";
import { detectLink } from "../lib/platforms";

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
