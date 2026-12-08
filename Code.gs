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
  if (action === "vapid") return json_({ ok: true, key: vapidKeys_().pub });
  if (action === "last") {
    if (String(e.parameter.pin || "") !== HOST_PIN) return json_({ ok: false });
    const last = props_().getProperty("last_event");
    return json_(Object.assign({ ok: true }, last ? JSON.parse(last) : {}));
  }
  return json_({ ok: false, error: "Onbekende actie" });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "Ongeldige data" }); }
  if (d.action === "subscribe" || d.action === "unsubscribe" || d.action === "testpush") {
    if (String(d.pin || "") !== HOST_PIN) return json_({ ok: false, error: "Verkeerde pincode." });
    if (d.action === "testpush") {
      setLast_("Meldingen staan aan", "Je krijgt nu een melding bij elke nieuwe of gewijzigde aanmelding.");
      return json_({ ok: true, sent: pushAll_() });
    }
    const ep = String((d.sub && d.sub.endpoint) || "");
    if (!/^https:\/\/[\w.-]+\//.test(ep) || ep.length > 1000) return json_({ ok: false, error: "Ongeldig abonnement" });
    const key = "s_" + sha256_(utf8_(ep)).slice(0, 12).map(x => ("0" + x.toString(16)).slice(-2)).join("");
    if (d.action === "subscribe") props_().setProperty(key, ep); else props_().deleteProperty(key);
    return json_({ ok: true });
  }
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

  const row = { id, name, gender, status, count, extra, extraGender, bring, bringNote, note, updated: new Date().toISOString() };
  let prev = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const old = props_().getProperty(PREFIX + id);
    if (old) { try { prev = JSON.parse(old); } catch (err) { prev = null; } }
    props_().setProperty(PREFIX + id, JSON.stringify(row));
  } finally {
    lock.releaseLock();
  }
  try { notify_(prev, row); } catch (err) { /* een mislukte melding mag het opslaan nooit tegenhouden */ }
  return json_({ ok: true });
}

// ---------- meldingen ----------
const STATUS_TXT_ = { ja: "komt", misschien: "komt misschien", nee: "komt niet" };
function describe_(r) {
  let t = r.name + " " + (STATUS_TXT_[r.status] || r.status);
  if (r.status !== "nee") t += " · " + r.count + (r.count === 1 ? " persoon" : " personen");
  if (r.extra && r.extra.length) t += " (met " + r.extra.join(", ") + ")";
  const b = (r.bring || []).filter(x => x !== "niets");
  if (b.length || r.bringNote) t += ". Neemt mee: " + b.join(", ") + (r.bringNote ? (b.length ? " – " : "") + r.bringNote : "");
  if (r.note) t += ". Bericht: " + r.note;
  return t;
}
function setLast_(title, body) { props_().setProperty("last_event", JSON.stringify({ title: title, body: body, ts: Date.now() })); }
function notify_(prev, row) {
  const same = prev && ["status", "count", "bringNote", "note"].every(k => prev[k] === row[k]) &&
    JSON.stringify(prev.extra || []) === JSON.stringify(row.extra || []) && JSON.stringify(prev.bring || []) === JSON.stringify(row.bring || []);
  if (same) return;
  const changed = prev && prev.status !== row.status ? " (was: " + (STATUS_TXT_[prev.status] || prev.status) + ")" : "";
  const title = prev ? "Aanmelding gewijzigd" : (row.status === "nee" ? "Afmelding" : "Nieuwe aanmelding");
  const zeker = rows_().filter(r => r.status === "ja").reduce((a, r) => a + (r.count || 0), 0);
  setLast_(title, describe_(row) + changed + ". Nu zeker: " + zeker + " personen.");
  pushAll_();
}
// Kies deze functie in de editor en klik op Uitvoeren om een testmelding naar je telefoon te sturen.
function testPush() {
  setLast_("Testmelding", "Meldingen werken. Je krijgt er een bij elke nieuwe of gewijzigde aanmelding.");
  Logger.log(JSON.stringify(pushAll_()));
}

// ---------- Web Push (VAPID / ES256) ----------
// Google Apps Script heeft geen ECDSA, daarom hier een kleine P-256-implementatie met BigInt.
// Het script maakt zelf een sleutelpaar aan en bewaart het in de Script Properties (VAPID_PRIVATE / VAPID_PUBLIC).
// De privésleutel verlaat Google dus nooit en staat niet in deze code.
const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2), B3 = BigInt(3), B4 = BigInt(4), B8 = BigInt(8), B255 = BigInt(255);
const VAPID_SUB = "https://felix073.github.io/new-year-party/";
const EC_P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const EC_N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const EC_G = [BigInt("0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296"), BigInt("0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5"), B1];
const emod_ = (a, m) => { const r = a % m; return r >= B0 ? r : r + m; };
const einv_ = (a, m) => { let [r0, r1] = [emod_(a, m), m], [s0, s1] = [B1, B0]; while (r1 !== B0) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return emod_(s0, m); };
function ecDbl_(p) {
  const [X, Y, Z] = p; if (Y === B0 || Z === B0) return [B0, B1, B0];
  const P = EC_P, YY = Y * Y % P, S = B4 * X * YY % P, ZZ = Z * Z % P, M = B3 * (X - ZZ) * (X + ZZ) % P;
  const X3 = emod_(M * M - B2 * S, P), Y3 = emod_(M * (S - X3) - B8 * YY * YY, P), Z3 = B2 * Y * Z % P;
  return [X3, Y3, Z3];
}
function ecAdd_(p, q) {
  if (p[2] === B0) return q; if (q[2] === B0) return p;
  const P = EC_P, Z1Z1 = p[2] * p[2] % P, Z2Z2 = q[2] * q[2] % P;
  const U1 = p[0] * Z2Z2 % P, U2 = q[0] * Z1Z1 % P, S1 = p[1] * q[2] % P * Z2Z2 % P, S2 = q[1] * p[2] % P * Z1Z1 % P;
  if (U1 === U2) return S1 === S2 ? ecDbl_(p) : [B0, B1, B0];
  const H = emod_(U2 - U1, P), R = emod_(S2 - S1, P), HH = H * H % P, HHH = H * HH % P, V = U1 * HH % P;
  const X3 = emod_(R * R - HHH - B2 * V, P), Y3 = emod_(R * (V - X3) - S1 * HHH, P), Z3 = p[2] * q[2] % P * H % P;
  return [X3, Y3, Z3];
}
function ecMul_(k, p) { let r = [B0, B1, B0], a = p; while (k > B0) { if (k & B1) r = ecAdd_(r, a); a = ecDbl_(a); k >>= B1; } return r; }
function ecAffineX_(p) { const zi = einv_(p[2], EC_P); return zi * zi % EC_P * p[0] % EC_P; }
function ecAffine_(p) { const zi = einv_(p[2], EC_P), z2 = zi * zi % EC_P; return [p[0] * z2 % EC_P, p[1] * z2 % EC_P * zi % EC_P]; }
const bytesToBig_ = b => b.reduce((a, x) => (a << B8) + BigInt(x & 255), B0);
const bigToBytes_ = (n, len) => { const out = []; for (let i = 0; i < len; i++) { out.unshift(Number(n & B255)); n >>= B8; } return out; };
const toSigned_ = arr => arr.map(x => (x > 127 ? x - 256 : x));
const hmac_ = (key, data) => Utilities.computeHmacSha256Signature(toSigned_(data), toSigned_(key)).map(x => x & 255);
const sha256_ = data => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, toSigned_(data)).map(x => x & 255);
const b64u_ = bytes => Utilities.base64EncodeWebSafe(toSigned_(bytes)).replace(/=+$/, "");
const utf8_ = s => Utilities.newBlob(s).getBytes().map(x => x & 255);
// ECDSA P-256 met deterministische k (RFC 6979)
function es256Sign_(msgBytes, dHex) {
  const d = BigInt("0x" + dHex), h = sha256_(msgBytes), z = bytesToBig_(h) % EC_N;
  const x = bigToBytes_(d, 32), h1 = bigToBytes_(z, 32);
  let V = new Array(32).fill(1), K = new Array(32).fill(0);
  K = hmac_(K, V.concat([0], x, h1)); V = hmac_(K, V);
  K = hmac_(K, V.concat([1], x, h1)); V = hmac_(K, V);
  for (;;) {
    V = hmac_(K, V); const k = bytesToBig_(V);
    if (k > B0 && k < EC_N) {
      const r = ecAffineX_(ecMul_(k, EC_G)) % EC_N;
      if (r !== B0) {
        let s = einv_(k, EC_N) * (z + r * d) % EC_N;
        if (s > EC_N / B2) s = EC_N - s;
        if (s !== B0) return bigToBytes_(r, 32).concat(bigToBytes_(s, 32));
      }
    }
    K = hmac_(K, V.concat([0])); V = hmac_(K, V);
  }
}
function vapidKeys_() {
  const pr = props_();
  let d = pr.getProperty("VAPID_PRIVATE"), pub = pr.getProperty("VAPID_PUBLIC");
  if (!d || !pub) {
    const seed = [1, 2, 3, 4].map(() => Utilities.getUuid()).join("|") + Date.now();
    const k = bytesToBig_(sha256_(utf8_(seed))) % (EC_N - B1) + B1;
    const [x, y] = ecAffine_(ecMul_(k, EC_G));
    d = k.toString(16).padStart(64, "0");
    pub = b64u_([4].concat(bigToBytes_(x, 32), bigToBytes_(y, 32)));
    pr.setProperty("VAPID_PRIVATE", d); pr.setProperty("VAPID_PUBLIC", pub);
  }
  return { d: d, pub: pub };
}
function vapidJwt_(endpoint, dHex) {
  const aud = endpoint.match(/^https:\/\/[^/]+/)[0];
  const head = b64u_(utf8_(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u_(utf8_(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUB })));
  const unsigned = head + "." + body;
  return unsigned + "." + b64u_(es256Sign_(utf8_(unsigned), dHex));
}
// Stuurt een lege push (zonder inhoud) naar elk geabonneerd toestel; de app haalt zelf de details op.
function pushAll_() {
  const keys = vapidKeys_(), dHex = keys.d;
  const all = props_().getProperties(), out = [];
  Object.keys(all).filter(k => k.indexOf("s_") === 0).forEach(k => {
    const endpoint = all[k];
    const res = UrlFetchApp.fetch(endpoint, {
      method: "post", muteHttpExceptions: true, payload: "",
      headers: { Authorization: "vapid t=" + vapidJwt_(endpoint, dHex) + ", k=" + keys.pub, TTL: "86400", Urgency: "high" }
    });
    const code = res.getResponseCode(); out.push(code);
    if (code === 404 || code === 410) props_().deleteProperty(k);
  });
  return out;
}
