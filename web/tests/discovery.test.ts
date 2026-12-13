import assert from "node:assert/strict";
import {
  eventPagesFromHome, eventFromPage, racesFromResultsPage, distanceFromName, raceLabel, winnerMs, paceOk, seriesName,
} from "../lib/discovery/eventsport";

const home = `<a href="https://eventsport.pt/">x</a><a href="https://eventsport.pt/quem-somos/">q</a>
<a href="https://eventsport.pt/10a-sao-silvestre-gondomar/">g</a><a href="https://eventsport.pt/noticias-eventsport/">n</a>
<a href="https://eventsport.pt/wp-content/uploads/a.jpg">i</a><a href="https://eventsport.pt/69a-volta-a-paranhos/">p</a>`;
assert.deepEqual(eventPagesFromHome(home), ["https://eventsport.pt/10a-sao-silvestre-gondomar/", "https://eventsport.pt/69a-volta-a-paranhos/"]);

const g = eventFromPage(`<html><head><title>10ª São Silvestre Gondomar | Eventsport</title></head><body>
<p>Dia 12 de dezembro, às 18h00</p><a href="https://10saosilvestregondomar.eventsport.run/">Classificações</a>
<p>Nascido a 23 de junho de 1969</p><footer>© 2026</footer></body></html>`);
assert.deepEqual(g, { title: "10ª São Silvestre Gondomar", runUrls: ["https://10saosilvestregondomar.eventsport.run/"], date: "2026-12-12" });
const p = eventFromPage(`<title>69ª Volta a Paranhos | Eventsport</title><body>8 de Dezembro de 2026 … 8 de dezembro de 2025
<a href="https://69voltaparanhos.eventsport.run/">r</a><a href="https://68voltaparanhos.eventsport.net/">antiga</a></body>`);
assert.equal(p.date, "2026-12-08");
assert.deepEqual(p.runUrls, ["https://69voltaparanhos.eventsport.run/"]);
assert.equal(eventFromPage(`<title>X</title><body>Sem data</body>`).date, null);

assert.deepEqual(racesFromResultsPage(`<select><option value="1">Corrida 10 Km</option><option value="2">Caminhada 4 Km</option></select><select><option value="3">Final</option></select>`),
  [{ id: "1", name: "Corrida 10 Km" }, { id: "2", name: "Caminhada 4 Km" }]);

assert.equal(distanceFromName("Corrida 10 Km"), 10000);
assert.equal(distanceFromName("Meia Maratona"), 21097);
assert.equal(distanceFromName("Maratona"), 42195);
assert.equal(distanceFromName("Corrida 5,5 km"), 5500);
assert.equal(distanceFromName("Caminhada 4 Km"), null);
assert.equal(distanceFromName("São Silvestre dos Pequenos 500m"), null);
assert.equal(distanceFromName("Corrida"), null);
assert.equal(raceLabel(10000), "10 km");
assert.equal(raceLabel(5500), "5,5 km");
assert.equal(raceLabel(21097), "Meia Maratona");

const rk = `<label id="rk_html_list" class="hidden">[{"id":1,"name":"A","time":"00:32:20","time_official":"00:32:19"},{"id":2,"name":"B","time":"00:31:49","time_official":"00:31:49"}]</label><label id="rk_desqualified"></label>`;
assert.equal(winnerMs(rk), (31 * 60 + 49) * 1000);
assert.equal(winnerMs(`<label id="rk_html_list">[]</label>`), null);
assert.ok(paceOk((31 * 60 + 49) * 1000, 10000));
assert.ok(!paceOk((14 * 60) * 1000, 10000)); // ponto intermédio
assert.ok(!paceOk((31 * 60) * 1000, 21097));

assert.equal(seriesName("10ª São Silvestre Gondomar"), "São Silvestre Gondomar");
assert.equal(seriesName("1ª Corrida do Douro Navegável 2026"), "Corrida do Douro Navegável");
console.log("discovery: ok");
