/**
 * New Year Party – RSVP backend (Google Apps Script)
 * Slaat aanmeldingen op in de Script Properties van dit project
 * (geen Google Sheet nodig, telt niet mee voor je Drive-opslag).
 * Het overzicht bekijk je op de website via #host met je pincode.
 */
const HOST_PIN = "2027";          // <-- pincode voor de gastenlijst
const PREFIX = "r_";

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
    const guests = all.map(r => ({ name: r.name, count: r.count, status: r.status, extra: r.extra || [] }));
    return json_({ ok: true, people, bring, guests });
  }
  if (action === "list") {
    if (String(e.parameter.pin || "") !== HOST_PIN) return json_({ ok: false, error: "Verkeerde pincode." });
    return json_({ ok: true, rows: rows_() });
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
  if (!id || !name || !status) return json_({ ok: false, error: "Naam en status zijn verplicht" });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    props_().setProperty(PREFIX + id, JSON.stringify({ id, name, status, count, extra, bring, bringNote, note, updated: new Date().toISOString() }));
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}
