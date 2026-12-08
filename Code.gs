/**
 * New Year Party – RSVP backend (Google Apps Script)
 * Slaat aanmeldingen op in de Script Properties van dit project
 * (geen Google Sheet nodig, telt niet mee voor je Drive-opslag).
 * Het overzicht bekijk je op de website via #host met je pincode.
 */
const HOST_PIN = "2027";          // <-- pincode voor de gastenlijst
const RATIO_PIN = "6366";         // <-- pincode voor de man/vrouw-verhouding
const PREFIX = "r_";
const BLACKLIST = ["lilit"];        // <-- namen die zich niet kunnen aanmelden
const blocked_ = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).some(w => BLACKLIST.indexOf(w) >= 0);

const json_ = obj => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
const props_ = () => PropertiesService.getScriptProperties();

function rows_() {
  const all = props_().getProperties();
  return Object.keys(all).filter(k => k.indexOf(PREFIX) === 0).map(k => {
    try { return JSON.parse(all[k]); } catch (e) { return null; }
  }).filter(Boolean);
}

function doGet(e) {
  const action = (e.parameter.action || "").toLowerCase();
  if (action === "stats") {
    // Openbaar: namen van wie komt / misschien komt en wat er al wordt meegenomen (geen berichten)
    const all = rows_().filter(r => r.status !== "nee");
    const people = all.filter(r => r.status === "ja").reduce((a, r) => a + (r.count || 0), 0);
    const bring = {};
    all.forEach(r => (r.bring || []).forEach(b => bring[b] = (bring[b] || 0) + 1));
    // alleen beginletters, geen volledige namen
    const ini = x => String(x || "").trim().charAt(0).toUpperCase();
    const guests = all.map(r => ({ i: ini(r.name), x: (r.extra || []).map(ini), count: r.count, status: r.status }));
    return json_({ ok: true, people, bring, guests });
  }
  if (action === "list") {
    if (String(e.parameter.pin || "") !== HOST_PIN) return json_({ ok: false, error: "Verkeerde pincode." });
    // zonder geslacht: dat is alleen zichtbaar met RATIO_PIN
    return json_({ ok: true, rows: rows_().map(r => { const c = Object.assign({}, r); delete c.gender; delete c.extraGender; return c; }) });
  }
  if (action === "ratio") {
    const rp = String(e.parameter.pin || "");
    if (rp !== RATIO_PIN && rp !== HOST_PIN) return json_({ ok: false, error: "Verkeerde pincode." });
    const c = { ja: { m: 0, v: 0, o: 0 }, misschien: { m: 0, v: 0, o: 0 } };
    rows_().forEach(r => {
      if (!c[r.status]) return;
      [r.gender].concat(r.extraGender || []).slice(0, Math.max(1, r.count || 1))
        .forEach(g => c[r.status][g === "m" || g === "v" ? g : "o"]++);
    });
    return json_(Object.assign({ ok: true }, c));
  }
  return json_({ ok: false, error: "Onbekende actie" });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "Ongeldige data" }); }
  if (d.action !== "save") return json_({ ok: false, error: "Onbekende actie" });

  const clean = (s, n) => String(s || "").replace(/[\n\r]/g, " ").trim().slice(0, n);
  const id = clean(d.id, 64).replace(/[^\w-]/g, "");
  const name = clean(d.name, 60);
  const status = ["ja", "misschien", "nee"].indexOf(d.status) >= 0 ? d.status : "";
  const extra = status === "nee" ? [] : (Array.isArray(d.extra) ? d.extra : []).slice(0, 9).map(x => clean(x, 60)).filter(String);
  const count = status === "nee" ? 0 : Math.min(10, Math.max(1, parseInt(d.count, 10) || 1, extra.length + 1));
  const bring = status === "nee" ? [] : (Array.isArray(d.bring) ? d.bring : []).slice(0, 10).map(x => clean(x, 20)).filter(String);
  const bringNote = status === "nee" ? "" : clean(d.bringNote, 120);
  const note = clean(d.note, 300);
  const g_ = x => (x === "m" || x === "v") ? x : "";
  const gender = g_(d.gender);
  const extraGender = extra.map((_, i) => g_((d.extraGender || [])[i]));
  if (!id || !name || !status) return json_({ ok: false, error: "Naam en status zijn verplicht" });
  if (blocked_(name) || extra.some(blocked_)) return json_({ ok: false, error: "blacklist" });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    props_().setProperty(PREFIX + id, JSON.stringify({ id, name, gender, status, count, extra, extraGender, bring, bringNote, note, updated: new Date().toISOString() }));
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}
