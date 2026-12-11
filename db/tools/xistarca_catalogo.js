// BibRun — gera o SQL do catálogo Xistarca a partir de https://xistarca.pt/historico/
// Uso: abrir https://xistarca.pt/historico/ no browser, colar este ficheiro na consola e esperar (1 pedido/segundo).
// No fim, o SQL fica em window.__xssql (copy(window.__xssql) no Chrome) para correr no SQL Editor do Supabase.
// Regras: só corridas de estrada ≥ 3 km; sem trails, estafetas, corta-matos, caminhadas nem provas jovens;
// distância = a declarada pela Xistarca; se não bater com a do nome da prova, a prova fica de fora.
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const M = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  const first = 2014, last = new Date().getFullYear();
  const rows = [];
  for (let ano = last; ano >= first; ano--) {
    for (let pg = 1; pg < 60; pg++) {
      await sleep(1000);
      const d = new DOMParser().parseFromString(await (await fetch(`/historico/?ano=${ano}&pg=${pg}`)).text(), "text/html");
      for (const tr of d.querySelectorAll("table tbody tr")) {
        const td = [...tr.children];
        const a = td[1]?.querySelector("a");
        if (!a) continue;
        const href = a.getAttribute("href");
        const [dd, mm] = td[0].innerText.trim().split(/\s+/);
        rows.push({
          id: (href.match(/historico\/(\d+)-/) || [])[1], href, name: a.innerText.trim(),
          date: `${ano}-${String(M[mm?.toLowerCase()] || 0).padStart(2, "0")}-${dd.padStart(2, "0")}`,
          local: td[2]?.innerText.trim() || null, dist: td[3]?.innerText.trim() || null,
        });
      }
      if (![...d.querySelectorAll("a")].some((x) => (x.getAttribute("href") || "").includes(`pg=${pg + 1}`))) break;
    }
    console.log(ano, rows.length);
  }

  const colKm = (r) => {
    const s = (r.dist || "").trim();
    if (!/\d/.test(s)) return null;
    return parseFloat(s.replace(/\s*km/i, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
  };
  const nameKm = (n) => {
    if (/meia[\s-]*maratona|half/i.test(n) && !/\d+\s*k/i.test(n)) return 21.0975;
    const m = n.match(/(\d+(?:[.,]\d+)?)\s*(km|k)\b/i) || n.match(/(\d{3,5})\s*m\b/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(",", "."));
    return /^m$/i.test(m[2] || "") || !m[2] ? v / 1000 : v;
  };
  const BAD = /trail|estafeta|relay|bike|bicicleta|btt|corta[\s-]*mato|caminhada|walk|kids|crian|benjamin|infant|inicia|juvenis|nordic|marcha|nata|swim|duatl|triatl|virtual/i;
  const small = new Set(["da", "de", "do", "das", "dos", "e", "a", "o"]);
  const tc = (s) => {
    const l = s.replace(/[ªº]/g, "");
    if (l !== l.toUpperCase()) return s;
    return s.toLowerCase().split(" ")
      .map((p, i) => (i > 0 && small.has(p) ? p : /^[ivxlc]+$/.test(p) && p.length < 6 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)))
      .join(" ").replace(/\b(Gp|Gpa|Cab|Taa|Taampc|Edp|Cs|Cpme|Apav|Bcp)\b/g, (m) => m.toUpperCase());
  };
  const q = (s) => (s == null || s === "" ? "NULL" : "'" + String(s).replace(/'/g, "''") + "'");

  const values = [];
  for (const r of rows) {
    if (BAD.test(r.name)) continue;
    const c = colKm(r), n = nameKm(r.name);
    let km = c ?? n;
    if (km == null) continue;
    if (c != null && n != null && Math.abs(c - n) > Math.max(0.15, n * 0.03)) continue;
    if (km < 3) continue;
    if (Math.abs(km - 21.1) < 0.15) km = 21.0975;
    if (Math.abs(km - 42.2) < 0.15) km = 42.195;
    const m = Math.round(km * 1000);
    let ev = r.name.replace(/\s*[-–]\s*\d+(?:[.,]\d+)?\s*(km|k|m)\b.*$/i, "").replace(/\s+\d+(?:[.,]\d+)?\s*(km|k)\s*$/i, "").trim();
    ev = tc(ev);
    if (!/\b(19|20)\d\d\b/.test(ev)) ev = `${ev} ${r.date.slice(0, 4)}`;
    const series = ev.replace(/\b(19|20)\d\d\b/g, "").replace(/^\s*(\d+\s*[ºª.]?|[IVXLC]+)\s+/i, "").replace(/\s+/g, " ").replace(/\s*[-–]\s*$/, "").trim();
    const rn = m === 21097 ? "Meia Maratona" : m === 42195 ? "Maratona" : String(m / 1000).replace(".", ",") + " km";
    const path = r.href.replace("https://xistarca.pt/historico/", "").replace(/\/$/, "");
    values.push(`  (${q(`https://xistarca.pt/historico/${path}/`)}, '{"id": "${r.id}"}', ${q(series)}, ${q(ev)}, '${r.date}', ${q(r.local ? tc(r.local) : null)}, ${q(rn)}, ${m})`);
  }

  window.__xssql = `-- BibRun — catálogo Xistarca (xistarca.pt/historico), recolhido a ${new Date().toISOString().slice(0, 10)}. Gerado por db/tools/xistarca_catalogo.js.
INSERT INTO source_platform (code, name, website) VALUES ('xistarca', 'Xistarca', 'https://xistarca.pt')
ON CONFLICT (code) DO NOTHING;

INSERT INTO race_catalog (platform, url, params, series_name, event_name, event_date, city, race_name, distance_m, active)
SELECT 'xistarca', v.url, v.params::jsonb, v.series_name, v.event_name, v.event_date::date, v.city, v.race_name, v.distance_m, true
FROM (VALUES
${values.join(",\n")}
) AS v(url, params, series_name, event_name, event_date, city, race_name, distance_m)
ON CONFLICT (platform, url, params) DO UPDATE SET
  series_name = EXCLUDED.series_name, event_name = EXCLUDED.event_name, event_date = EXCLUDED.event_date,
  city = EXCLUDED.city, race_name = EXCLUDED.race_name, distance_m = EXCLUDED.distance_m;

SELECT count(*) AS provas, min(event_date), max(event_date) FROM race_catalog WHERE platform = 'xistarca';
`;
  console.log(`Provas no catálogo: ${values.length} de ${rows.length}. SQL em window.__xssql`);
})();
