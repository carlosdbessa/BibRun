import assert from "node:assert/strict";
import { parseMika, mikaGender, splitName } from "../lib/platforms/mikatiming";

const row = (time1: string, time2: string) => `<li class=" list-active list-group-item row"><div class="row primary-section">
<div class=" list-field type-place place-secondary hidden-xs numeric">3232</div><div class=" list-field type-place place-secondary hidden-xs numeric">152</div>
<h4 class=" list-field type-fullname"><a href="?content=detail">Silva, Adriano Jorge Ribeiro (POR)</a></h4></div>
<div class=" list-field type-field"><div class="visible-xs-block visible-sm-block list-label">Bib Number</div>82023</div>
<div class=" list-field type-age_class"><div class="visible-xs-block visible-sm-block list-label">Age Group</div>M50</div>
<div class=" list-field type-field"><div class="visible-xs-block visible-sm-block list-label">Club</div>PAC Running Academy</div>
<div class=" list-field type-custom"></div>${time1}${time2}<div class=" list-field type-favorite"></div></li>`;
const gun = `<div class=" list-field type-time"><div class="visible-xs-block visible-sm-block list-label">Gun time</div>03:07:31</div>`;
const net = `<div class=" list-field type-time"><div class="visible-xs-block visible-sm-block list-label">Finish</div>03:07:04</div>`;
const header = `<li class=" list-group row list-group-item list-group-header "><div class="list-field type-fullname">Name</div></li>`;

for (const html of [header + row(gun, net), header + row(net, gun)]) {
  const [h] = parseMika(html);
  assert.deepEqual(
    [h.name, h.nation, h.bib, h.category, h.gender, h.club, h.position, h.positionCategory, h.timeOfficialMs, h.timeChipMs],
    ["Silva, Adriano Jorge Ribeiro", "POR", "82023", "M50", "M", "PAC Running Academy", 3232, 152,
      (3 * 3600 + 7 * 60 + 31) * 1000, (3 * 3600 + 7 * 60 + 4) * 1000],
  );
}
assert.equal(parseMika(header).length, 0);
assert.equal(mikaGender("W45"), "F");
assert.equal(mikaGender("WH"), "F");
assert.equal(mikaGender("35"), null);
assert.deepEqual(splitName("Carlos Miguel Bessa"), { first: "carlos", last: "bessa" });
console.log("mikatiming: ok");
