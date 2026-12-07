/**
 * New Year Party – RSVP backend (Google Apps Script)
 * Slaat aanmeldingen op in het tabblad "RSVP" van de gekoppelde Google Sheet.
 *
 * Pincode voor de gastenlijst: verander HOST_PIN hieronder.
 */
const HOST_PIN = "2027";          // <-- kies je eigen pincode
const SHEET_NAME = "RSVP";
const HEADERS = ["id", "naam", "status", "personen", "meegenomen gasten", "neemt mee", "wat precies", "bericht", "laatst gewijzigd"];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

const split_ = v => String(v || "").split(/\s*;\s*/).filter(String);

function rows_() {
  const values = sheet_().getDataRange().getValues();
  values.shift();
  return values.filter(r => r[0]).map(r => ({
    id: r[0], name: r[1], status: r[2], count: Number(r[3]) || 0,
    extra: split_(r[4]), bring: split_(r[5]), bringNote: r[6], note: r[7],
    updated: r[8] instanceof Date ? r[8].toISOString() : r[8]
  }));
}

function doGet(e) {
  const action = (e.parameter.action || "").toLowerCase();
  if (action === "stats") {
    // Openbaar: alleen namen van wie komt / misschien komt, en wat er al meegenomen wordt (zonder berichten)
    const all = rows_().filter(r => r.status !== "nee");
    const people = all.filter(r => r.status === "ja").reduce((a, r) => a + r.count, 0);
    const bring = {};
    all.forEach(r => r.bring.forEach(b => bring[b] = (bring[b] || 0) + 1));
    const guests = all.map(r => ({ name: r.name, count: r.count, status: r.status, extra: r.extra }));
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

  // voorkomt dat tekst als formule in de sheet terechtkomt
  const clean = (s, n) => String(s || "").replace(/[;\n\r]/g, " ").trim().slice(0, n).replace(/^[=+\-@]/, "'$&");
  const id = clean(d.id, 64);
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
    const sh = sheet_();
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(r => r[0]);
    const row = [id, name, status, count, extra.join("; "), bring.join("; "), bringNote, note, new Date()];
    const idx = ids.indexOf(id);
    if (idx > 0) sh.getRange(idx + 1, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}
