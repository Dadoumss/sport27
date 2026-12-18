// Application : stockage, règles du programme, écrans.
{
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, d = 1) => x == null || isNaN(x) ? '—' : Number(x).toFixed(d).replace('.', ',');
const fmtN = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const num = v => { if (v == null || v === '') return null; const x = parseFloat(String(v).replace(',', '.')); return isNaN(x) ? null : x; };
const fWake = w => { const [h, m] = (w || '07:30').split(':'); return (+h) + ' h ' + m; };
const plural = (n, a, b) => n + ' ' + (Math.abs(n) >= 2 ? b : a);

// ================= Stockage =================
const LS = 'sport27', LSLIVE = 'sport27-live';
// HOSTED : l'appli tourne dans Claude (artifact). Sinon : app web autonome (écran d'accueil de l'iPhone).
const HOSTED = !!window.claude;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = navigator.standalone === true || !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches);
let docs = {};
try { docs = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { docs = {}; }
const S = { col: null, mode: 'local', synced: false, err: '', dirty: new Set(), busy: new Set(), qt: 0, lsOk: true, pending: false };
let memo = {};
const clone = o => JSON.parse(JSON.stringify(o));
function persist() { try { localStorage.setItem(LS, JSON.stringify(docs)); S.lsOk = true; } catch (e) { S.lsOk = false; } }
function putDoc(id, o) { o.t = Date.now(); docs[id] = o; memo = {}; persist(); queue(id); }
function upd(id, fn) { const o = clone(docs[id] || {}); fn(o); putDoc(id, o); }
const day = s => docs['d-' + s] || {};
const updDay = (s, fn) => upd('d-' + s, fn);
const wk = m => docs['w-' + m] || {};
const updWk = (m, fn) => upd('w-' + m, fn);
const cfg = () => Object.assign({ leg: '', wake: '07:30', w0: 68, snd: true, met: false, bpm: 120 }, docs.cfg || {});
const updCfg = fn => upd('cfg', fn);

function queue(id) { if (!S.col) return; S.dirty.add(id); clearTimeout(S.qt); S.qt = setTimeout(flush, 700); }
async function flush() {
  for (const id of [...S.dirty]) {
    if (S.busy.has(id) || !docs[id]) { S.dirty.delete(id); continue; }
    S.dirty.delete(id); S.busy.add(id);
    try { await S.col.doc(id).set(clone(docs[id])); if (S.synced) S.err = ''; }
    catch (e) {
      const c = e && e.code;
      if (c === 'quota_exceeded' || c === 'invalid_argument') S.err = 'Le stockage en ligne a refusé une sauvegarde. Tes données restent sur cet appareil : fais un export.';
      else { S.dirty.add(id); S.err = 'Stockage en ligne injoignable pour l\'instant : tes données restent sur cet appareil et partiront dès que possible.'; }
    } finally { S.busy.delete(id); }
  }
  if (S.dirty.size) { clearTimeout(S.qt); S.qt = setTimeout(flush, 5000); }
}
async function initDb() {
  const c = window.claude; if (!c || !c.use) return;
  let db = null, user = null;
  try { [db, user] = await Promise.all([c.use('db'), c.use('user')]); } catch (e) { return; }
  if (!db || !user) return;
  let uid = null; try { uid = await user.id(); } catch (e) { }
  if (!uid) return;
  try { S.col = db.collection('data/users/' + uid); } catch (e) { return; }
  S.mode = 'db';
  const tm = setTimeout(() => { if (!S.synced) { S.err = 'Stockage en ligne pas encore joignable : tu travailles sur la copie de cet appareil.'; softRender(); } }, 10000);
  S.col.onSnapshot(snap => {
    let ch = false; const remote = {};
    snap.docs.forEach(d => { const r = d.data(); if (!r) return; remote[d.id] = r; const l = docs[d.id]; if (!l || (r.t || 0) > (l.t || 0)) { docs[d.id] = clone(r); ch = true; } });
    if (!snap.metadata.fromCache) {
      clearTimeout(tm);
      if (!S.synced) { S.synced = true; S.err = ''; ch = true; }
      for (const id in docs) { const r = remote[id]; if (!r || (docs[id].t || 0) > (r.t || 0)) S.dirty.add(id); }
      if (S.dirty.size) { clearTimeout(S.qt); S.qt = setTimeout(flush, 400); }
    }
    if (ch) { memo = {}; persist(); softRender(); }
  }, e => { clearTimeout(tm); S.mode = 'local'; S.col = null; S.err = 'Stockage en ligne indisponible : tes données restent sur cet appareil. Pense à exporter.'; softRender(); });
}

async function saveFile(name, text, mime) {
  const c = window.claude;
  if (c && c.use) { const dl = await c.use('downloads'); if (!dl) throw { code: 'unavailable' }; await dl.save({ filename: name, data: text }); return 'saved'; }
  for (const type of [mime, 'text/plain']) {
    let f = null; try { f = new File([text], name, { type }); } catch (e) { break; }
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') throw { code: 'declined' }; break; }
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000); return 'downloaded';
}
function installCard() {
  if (HOSTED || STANDALONE || !IOS) return '';
  return '<div class="card info"><h3>Installe l\'app sur ton iPhone</h3><p class="mute">Dans Safari, touche Partager (le bouton Partager, ou le menu à gauche de l\'adresse puis Partager), puis « Sur l\'écran d\'accueil » (parfois sous « En voir plus »). Laisse « Ouvrir comme app web » activé. Ensuite, ouvre-la toujours depuis son icône : c\'est là que tes données sont gardées.</p></div>';
}
function today() { try { const o = localStorage.getItem('sport27-today'); if (o && /^\d{4}-\d\d-\d\d$/.test(o)) return o; } catch (e) { } return K(new Date()); }
function mem(k, fn) { return k in memo ? memo[k] : (memo[k] = fn()); }

// ================= Tests et genou =================
function allTests(kind) {
  return mem('t-' + kind, () => {
    const out = [];
    for (const id in docs) if (id.startsWith('d-')) { const t = docs[id].tests && docs[id].tests[kind]; if (t) out.push(Object.assign({ date: id.slice(2) }, t)); }
    return out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  });
}
function kneeAlertSince(s0, s1) { for (let s = s0; s <= s1; s = addD(s, 1)) { const c = day(s).chk; if (c && (c.sw || c.gv || c.pn)) return true; } return false; }
function kneeStage(upto) {
  const res = allTests('knee').filter(r => r.date <= upto);
  let stage = 0, lastPass = null;
  for (const g of KNEE_TESTS.filter(t => t.gate)) {
    const p = res.find(r => r.id === g.id && r.pass);
    if (!p) break; stage = g.gate; lastPass = p.date;
  }
  return { stage, lastPass };
}
function kneeDueAt(s, st, res) {
  if (st.stage < 4) {
    const g = KNEE_TESTS.find(t => t.gate === st.stage + 1);
    let due = g.date;
    if (g.gate > 1 && st.lastPass) { const x = addD(st.lastPass, 14); if (x > due) due = x; }
    const fails = res.filter(r => r.id === g.id && !r.pass && r.date < s);
    if (fails.length) { const x = addD(fails[fails.length - 1].date, 14); if (x > due) due = x; }
    if (s >= due) return g.id;
  }
  if (s === '2027-04-21' && !res.some(r => r.id === 'kf')) return 'kf';
  return null;
}
// Tests du genou : le mercredi, à la séance M. Dans le futur, on projette en supposant chaque test réussi.
function kneeDue(s) {
  if (s < '2027-02-03' || dow(s) !== 2) return null;
  const t = today(), res = allTests('knee'), on = res.find(r => r.date === s);
  if (on) return on.id;
  if (s <= t) return kneeDueAt(s, kneeStage(addD(s, -1)), res);
  let st = kneeStage(t), w = addD(t, 1);
  while (dow(w) !== 2) w = addD(w, 1);
  if (w < '2027-02-03') w = '2027-02-03';
  for (; w <= s; w = addD(w, 7)) {
    const id = kneeDueAt(w, st, res);
    if (w === s) return id;
    if (id && id !== 'kf') st = { stage: st.stage + 1, lastPass: w };
  }
  return null;
}
function lastGap() { const r = allTests('knee').filter(x => x.max != null); return r.length ? r[r.length - 1].max : null; }

// ================= Planning =================
function carried(mon, key, def) { for (let m = addD(mon, -7); m >= PROG_START; m = addD(m, -7)) { const n = wk(m).next; if (n && n[key] !== undefined && n[key] !== null) return n[key]; } return def; }
const prevNext = mon => wk(addD(mon, -7)).next || {};
const doublesFor = mon => weekNo(mon) >= 1 ? carried(mon, 'doubles', 2) : 0;
function defaultDay(s) {
  if (!inProg(s)) return { none: 1, am: null, pm: null, note: '' };
  if (PRE[s]) {
    const p = PRE[s], am = p.am ? { c: p.am } : null;
    if (am) { if (p.light) am.light = 1; if (p.knee) am.knee = p.knee; if (p.disc) am.disc = 1; if (s === '2027-01-08') { am.mob = 1; am.ropeTest = 'am'; } }
    return { am, pm: p.pm ? { c: p.pm } : null, note: p.note || '', w: 0 };
  }
  const w = weekNo(s), d = dow(s), mon = monday(s), dl = DELOAD.includes(w), dbl = doublesFor(mon), ft = FRI_TESTS[s];
  const o = { am: null, pm: null, note: '', w };
  if (d === 0) { o.am = { c: 'A' }; if (!dl) o.pm = { c: 'R' }; }
  if (d === 1) { o.am = { c: 'K' }; if (!dl && w >= 9 && dbl >= 4) o.pm = { c: 'W' }; }
  if (d === 2) o.am = { c: 'M' };
  if (d === 3) { o.am = { c: 'C' }; if (!dl && ((w >= 5 && dbl >= 3) || carried(mon, 'walk', false))) o.pm = { c: 'W' }; }
  if (d === 4) { o.am = { c: 'Z' }; if (ft || (!dl && dbl >= 2)) o.pm = { c: 'R' }; }
  if (d === 5) o.am = { c: 'P' };
  if (ft) { o.am.mob = 1; o.am.boss = ft; o.pm.ropeTest = ft === 4 ? 'boss' : 'pm'; o.pm.boss = ft; o.note = ft === 4 ? 'Boss final : tests de mobilité ce matin, 30 min de corde ce soir.' : 'Tests : mobilité ce matin, corde ce soir (durée maximale sans pause).'; }
  return o;
}
function planWeek(mon) {
  return mem('pw-' + mon, () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map(i => addD(mon, i)), def = days.map(defaultDay), mv = wk(mon).mv;
    const out = days.map((s, i) => {
      const am = mv ? def[mv.am[i]].am : def[i].am, pm = mv ? def[mv.pm[i]].pm : def[i].pm;
      return { s, am: am ? Object.assign({}, am) : null, pm: pm ? Object.assign({}, pm) : null, note: def[i].note, w: def[i].w, none: def[i].none };
    });
    out.forEach(d => { if (d.am && d.am.c === 'M' && dow(d.s) === 2) { const kt = kneeDue(d.s); if (kt) d.am.knee = kt; } });
    return out;
  });
}
const planDay = s => planWeek(monday(s))[dow(s)];
const wkS = m => { const w = weekNo(m); return w >= 1 ? 'S' + w : m < '2026-12-28' ? 'Pré 1' : m < '2027-01-04' ? 'Pré 2' : 'Lanc.'; };
const ROPE_C = ['R', 'M', 'CD1', 'CD2', 'TM0', 'RL', 'RP'];
const SHORT = { R: 'Co', W: 'Ma', W45: 'Ma', W30: 'Ma', CD1: 'Co', CD2: 'Co', TRV: 'Vo', TM0: 'Te', SANS: 'S', AH: 'A', KH: 'K', CH: 'C', RL: 'Co', RP: 'Co+' };
function hasRope(d) { return !!((d.am && ROPE_C.includes(d.am.c)) || (d.pm && ROPE_C.includes(d.pm.c))); }
function isTest(x) { return !!(x && (x.knee || x.mob || x.ropeTest || x.boss)); }
function validateMove(mon, slot, a, b) {
  const t = today(), days = [0, 1, 2, 3, 4, 5, 6].map(i => addD(mon, i));
  const cur = wk(mon).mv || { am: [0, 1, 2, 3, 4, 5, 6], pm: [0, 1, 2, 3, 4, 5, 6] };
  const err = [], warn = [];
  if (days[a] < t || days[b] < t) err.push('On ne modifie pas un jour déjà passé.');
  const pw = planWeek(mon);
  if ((pw[a][slot] && isTest(pw[a][slot])) || (pw[b][slot] && isTest(pw[b][slot]))) err.push('Les tests gardent leur date.');
  [a, b].forEach(i => { if (pw[i][slot] && day(days[i]).ses && day(days[i]).ses[slot] && day(days[i]).ses[slot].done) err.push('Une séance déjà faite ne se déplace pas.'); });
  const nv = clone(cur); [nv[slot][a], nv[slot][b]] = [nv[slot][b], nv[slot][a]];
  const def = days.map(defaultDay);
  const np = days.map((s, i) => ({ s, am: def[nv.am[i]].am, pm: def[nv.pm[i]].pm }));
  if (!np.some(d => !d.am && !d.pm)) err.push('Il te faut au moins 1 jour de repos complet dans la semaine.');
  const prevSun = planDay(addD(mon, -1)), nextMon = inProg(addD(mon, 7)) ? planDay(addD(mon, 7)) : { am: null, pm: null };
  const seq = [prevSun].concat(np, [nextMon]);
  for (let i = 0; i < seq.length - 1; i++) if (hasRope(seq[i]) && hasRope(seq[i + 1]) && !(seq[i].s < MAROC && seq[i + 1].s < MAROC)) { err.push('Jamais de corde deux jours de suite (' + (i === 0 ? 'dimanche dernier' : JOURS[i - 1]) + ' et ' + (i + 1 === 8 ? 'lundi prochain' : JOURS[i]) + ').'); break; }
  np.forEach((d, i) => { if (d.am && d.pm && ROPE_C.includes(d.am.c) && ROPE_C.includes(d.pm.c)) err.push('Deux séances de corde le même ' + JOURS[i] + ' : non.'); if (d.am && d.pm && SES[d.am.c].hard && SES[d.pm.c].hard) err.push('Jamais deux séances intenses le même jour.'); });
  const bc = c => ({ AH: 'A', CH: 'C' })[c] || c;
  for (let i = 0; i < 6; i++) { const x = np[i].am && bc(np[i].am.c), y = np[i + 1].am && bc(np[i + 1].am.c); if ((x === 'A' && y === 'C') || (x === 'C' && y === 'A')) warn.push('A et C se suivent (' + JOURS[i] + ' et ' + JOURS[i + 1] + ') : tes jambes récupèrent moins bien. C\'est permis, mais évite si tu peux.'); }
  return { err: [...new Set(err)], warn, nv };
}

// ================= Statuts, série, jokers =================
function slotStatus(s, slot, p) {
  if (!p) return null;
  const x = day(s).ses && day(s).ses[slot];
  if (x && x.done) return x.v === 'min10' ? 'min10' : 'done';
  const t = today();
  if (s < t) { if (SES[p.c].opt) return 'opt'; if (slot === 'am' && day(s).jok) return 'joker'; return 'miss'; }
  return s === t ? 'today' : 'todo';
}
const DONE = st => st === 'done' || st === 'min10';
function streakCalc() {
  return mem('streak', () => {
    const t = today(); let cur = 0, best = 0;
    for (let s = PROG_START; s <= t && s <= PROG_END; s = addD(s, 1)) {
      const p = planDay(s); if (!p.am || SES[p.am.c].opt) continue;
      const st = slotStatus(s, 'am', p.am);
      if (DONE(st) || st === 'joker') { cur++; best = Math.max(best, cur); }
      else if (st === 'miss') cur = 0;
    }
    return { cur, best };
  });
}
function jokers() {
  return mem('jok', () => {
    const t = today(), ev = [];
    ['2027-02-08', '2027-03-08', '2027-04-05'].forEach(s => { if (s <= t) ev.push([s, 1]); });
    for (const id in docs) if (id.startsWith('d-') && docs[id].jok) ev.push([id.slice(2), -1]);
    ev.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : b[1] - a[1]);
    let held = 2, used = 0; ev.forEach(([, v]) => { if (v > 0) held = Math.min(3, held + 1); else { held--; used++; } });
    return { held: Math.max(0, held), used };
  });
}
function lastPlannedBefore(s, n) { const out = []; for (let x = addD(s, -1); x >= PROG_START && out.length < n; x = addD(x, -1)) { const p = planDay(x); if (p.am && !SES[p.am.c].opt) out.push({ s: x, st: slotStatus(x, 'am', p.am) }); } return out; }
function prevMissed(s) { const l = lastPlannedBefore(s, 1)[0]; return !!(l && (l.st === 'miss' || l.st === 'joker')); }

// ================= Habitudes et points =================
function stepGoal(s) { return (s < MAROC ? 8000 : 10000) + carried(monday(s), 'steps', 0); }
function habList(s) {
  const c = cfg(), L = [
    { id: 'lev', n: 'Lever à heure fixe', sub: 'à ' + fWake(c.wake) + ', à 30 min près' },
    { id: 'lum', n: '10 min de lumière du jour', sub: 'dehors, avant 9 h' },
    { id: 'ass', n: 'Règles de l\'assiette', sub: '1 « muscle » par repas, ¼ de khobz, 1 c. à soupe d\'huile' },
    { id: 'pas', n: 'Pas', num: 1, sub: 'objectif ' + fmtN(stepGoal(s)) },
    { id: 'eau', n: '2,5 L d\'eau', sub: 'surtout avant 18 h' },
    { id: 'caf', n: 'Caféine avant 13 h', sub: 'thé à la menthe compris' },
    { id: 'rout', n: 'Routine du soir + mobilité', sub: '22 h 15 : écrans coupés, mobilité, respiration' }];
  if (dow(s) === 6) L.push({ id: 'rep', n: 'Repos complet respecté', sub: 'la marche de tous les jours compte quand même', pts: 40 });
  return L;
}
function habOn(s, id) { const d = day(s), h = d.hab || {}; return id === 'pas' ? (h.pas || 0) >= stepGoal(s) : id === 'eau' ? !!h.eau || (d.eau || 0) >= 10 : !!h[id]; }
const XPV = { am: 50, pm: 25, am10: 30, pm10: 15, hab: 10, nuit: 20, mob: 20, bilan: 50, retour: 30, test: 30, defi: 100, boss: 300, bossTry: 100 };
function xpDay(s) {
  const d = day(s); let x = 0;
  if (!inProg(s)) return 0;
  ['am', 'pm'].forEach(sl => { const z = d.ses && d.ses[sl]; if (z && z.done) x += z.v === 'min10' ? XPV[sl + '10'] : XPV[sl]; });
  habList(s).forEach(h => { if (habOn(s, h.id)) x += h.pts || XPV.hab; });
  const h = d.hab || {}; if (h.lev && h.caf && h.rout) x += XPV.nuit;
  if (d.mobDone) x += XPV.mob;
  if (d.ses && d.ses.am && d.ses.am.done && prevMissed(s)) x += XPV.retour;
  const t = d.tests || {}; ['knee', 'mob', 'rope'].forEach(k => { if (t[k]) x += XPV.test; });
  if (ringsOf(s).perfect) x += XPV.parf;
  return x;
}
const DEFIS = [
  { id: 'lum', n: 'Lumière du matin 6 jours sur 7', h: 'lum', k: 6 },
  { id: 'caf', n: 'Caféine avant 13 h, 7 jours sur 7', h: 'caf', k: 7 },
  { id: 'rout', n: 'Routine du soir 6 soirs sur 7', h: 'rout', k: 6 },
  { id: 'pas', n: 'Objectif de pas atteint 5 jours sur 7', h: 'pas', k: 5 },
  { id: 'eau', n: '2,5 L d\'eau 6 jours sur 7', h: 'eau', k: 6 },
  { id: 'ass', n: 'Règles de l\'assiette 6 jours sur 7', h: 'ass', k: 6 },
  { id: 'lev', n: 'Lever à heure fixe 7 jours sur 7', h: 'lev', k: 7 },
  { id: 'mobg', n: 'Mobilité guidée du soir 4 fois', f: 'mobDone', k: 4 },
];
function habCount(mon, upto) { let n = 0; for (let i = 0; i < 7; i++) { const s = addD(mon, i); if (upto && s > upto) break; habList(s).forEach(h => { if (habOn(s, h.id)) n++; }); } return n; }
function sessCount(mon, upto) {
  let done = 0, plan = 0; const t = upto || today();
  planWeek(mon).forEach(d => ['am', 'pm'].forEach(sl => { const p = d[sl]; if (!p || SES[p.c].opt || d.s > t) return; const st = slotStatus(d.s, sl, p); if (d.s < today() || DONE(st)) plan++; if (DONE(st)) done++; }));
  return { done, plan };
}
function challenges(mon) {
  const i = WEEKS.indexOf(mon), t = today(), last = addD(mon, 6);
  const rot = [DEFIS[(i * 3) % 8], DEFIS[(i * 3 + 1) % 8]];
  const out = [];
  const sc = sessCount(mon, last), allPlan = planWeek(mon).reduce((n, d) => n + ['am', 'pm'].filter(sl => d[sl] && !SES[d[sl].c].opt).length, 0);
  out.push({ id: 'ses', n: 'Toutes les séances prévues, versions 10 min comprises', v: sc.done, k: allPlan, done: allPlan > 0 && sc.done >= allPlan });
  rot.forEach(c => { let v = 0; for (let j = 0; j < 7; j++) { const s = addD(mon, j); if (c.h ? habOn(s, c.h) : day(s)[c.f]) v++; } out.push({ id: c.id, n: c.n, v, k: c.k, done: v >= c.k }); });
  const prevMon = addD(mon, -7), lastWeek = prevMon >= PROG_START ? habCount(prevMon) : 0, goal = lastWeek ? lastWeek + 1 : 30, v = habCount(mon);
  out.push({ id: 'duel', n: lastWeek ? 'Battre ta semaine dernière : plus de ' + lastWeek + ' habitudes cochées' : 'Cocher 30 habitudes dans la semaine', v, k: goal, done: v >= goal, duel: 1 });
  return out;
}
const BOSS = {
  1: { n: 'Boss de la phase 1', from: '2027-01-11', to: '2027-02-07', pfrom: '2026-12-21', pto: '2027-01-10', rope: '2027-02-05' },
  2: { n: 'Boss de la phase 2', from: '2027-02-08', to: '2027-03-07', pfrom: '2027-01-11', pto: '2027-02-07', rope: '2027-03-05' },
  3: { n: 'Boss de la phase 3', from: '2027-03-08', to: '2027-04-04', pfrom: '2027-02-08', pto: '2027-03-07', rope: '2027-04-02' },
  4: { n: 'Boss final', from: '2027-04-05', to: '2027-04-25', pfrom: '2027-03-08', pto: '2027-04-04', rope: '2027-04-23' },
};
function bestKg(name, a, b) { let m = 0; for (let s = a; s <= b; s = addD(s, 1)) { const z = day(s).ses; if (!z) continue; ['am', 'pm'].forEach(sl => { const l = z[sl] && z[sl].sets && z[sl].sets[name]; if (l) l.forEach(x => { if ((x.kg || 0) > m) m = x.kg; }); }); } return m; }
function stepsAvg(a, b) { let n = 0, t = 0; for (let s = a; s <= b; s = addD(s, 1)) { const v = (day(s).hab || {}).pas; if (v) { n++; t += v; } } return n ? t / n : null; }
function inWin(list, a, b) { const l = list.filter(x => x.date >= a && x.date <= b); return l.length ? l[l.length - 1] : null; }
function mobScore(cur, prev) { if (!cur || !prev) return null; let n = 0; MOB_T.forEach(m => { const a = cur.v[m.id], b = prev.v[m.id]; if (a == null || b == null) return; if (m.up ? a > b : a < b) n++; }); return n; }
function gapCommon(a, b) { const ks = Object.keys(a.v).filter(k => b.v[k] && a.gaps[k] != null && b.gaps[k] != null); if (!ks.length) return null; return [Math.max(...ks.map(k => a.gaps[k])), Math.max(...ks.map(k => b.gaps[k]))]; }
function boss(n) {
  return mem('boss' + n, () => {
    const B = BOSS[n], t = today(), end = t < B.to ? t : B.to, ev = [];
    const kn = allTests('knee'), kc = inWin(kn.filter(x => x.max != null), B.from, B.to), kp = inWin(kn.filter(x => x.max != null), PROG_START, addD(B.from, -1));
    const gc = kc && kp ? gapCommon(kc, kp) : null;
    ev.push({ n: 'Écart entre les jambes', st: gc ? (gc[0] < gc[1] ? 'win' : 'lose') : 'pend', d: kc ? (gc ? fmt(gc[0], 0) + ' % (avant ' + fmt(gc[1], 0) + ' %, mêmes tests)' : fmt(kc.max, 0) + ' %') : 'test à faire' });
    const rp = allTests('rope'), rc = inWin(rp, B.from, B.to), rpv = inWin(rp, PROG_START, addD(B.from, -1));
    if (n === 4) ev.push({ n: '30 min de corde', st: rc ? (rc.boss ? 'win' : 'lose') : 'pend', d: rc ? (rc.boss ? 'réussi' : 'pas encore') : 'vendredi 23 avril' });
    else ev.push({ n: 'Corde sans pause', st: rc && rpv ? ((rc.sec || 0) > (rpv.sec || 0) ? 'win' : 'lose') : 'pend', d: rc ? fSec(rc.sec || 0) + (rpv ? ' (avant ' + fSec(rpv.sec || 0) + ')' : '') : 'test à faire' });
    const mb = allTests('mob'), mc = inWin(mb, B.from, B.to), mp = inWin(mb, PROG_START, addD(B.from, -1)), sc = mobScore(mc, mp);
    ev.push({ n: 'Mobilité', st: sc == null ? 'pend' : sc >= 4 ? 'win' : 'lose', d: sc == null ? 'test à faire' : sc + ' mesures sur 8 en progrès' });
    const f1 = bestKg(EX.bss.n, B.from, B.to) + bestKg(EX.hex.n, B.from, B.to), f0 = bestKg(EX.bss.n, B.pfrom, B.pto) + bestKg(EX.hex.n, B.pfrom, B.pto);
    ev.push({ n: 'Force (split squat + soulevé de terre)', st: f1 && f0 ? (f1 > f0 ? 'win' : t > B.to ? 'lose' : 'pend') : (t > B.to ? 'lose' : 'pend'), d: f1 ? fmt(f1, 0) + ' kg' + (f0 ? ' (avant ' + fmt(f0, 0) + ' kg)' : '') : 'charges à noter' });
    let dn = 0, pl = 0; for (let m = B.from; m <= end; m = addD(m, 7)) { const c = sessCount(monday(m), end); dn += c.done; pl += c.plan; }
    const reg = pl ? dn / pl * 100 : null;
    ev.push({ n: 'Régularité (85 % des séances)', st: reg == null ? 'pend' : reg >= 85 ? 'win' : (t > B.to ? 'lose' : 'pend'), d: reg == null ? '—' : fmt(reg, 0) + ' %' });
    const sa = stepsAvg(B.from, end), goal = stepGoal(end);
    ev.push({ n: 'Pas (moyenne ≥ objectif)', st: sa == null ? 'pend' : sa >= goal ? 'win' : (t > B.to ? 'lose' : 'pend'), d: sa == null ? 'pas à noter' : fmtN(sa) + ' / ' + fmtN(goal) });
    const wins = ev.filter(e => e.st === 'win').length, over = t > B.to;
    return { n, B, ev, wins, over, beaten: wins >= 4, tried: !!(kc || rc || mc) };
  });
}
function xpWeek(mon) {
  let x = 0; for (let i = 0; i < 7; i++) x += xpDay(addD(mon, i));
  if (wk(mon).bilan) x += XPV.bilan;
  challenges(mon).forEach(c => { if (c.done) x += XPV.defi; });
  const wn = weekNo(mon), bn = { 4: 1, 8: 2, 12: 3, 15: 4 }[wn];
  if (bn) { const b = boss(bn); if (b.over || b.wins >= 4) x += b.beaten ? XPV.boss : b.tried ? XPV.bossTry : 0; }
  return x;
}
function xpUntil(mon, upto) { let x = 0; for (let i = 0; i < 7; i++) { const s = addD(mon, i); if (s > upto) break; x += xpDay(s); } return x; }
function xpTotal() { return mem('xpt', () => WEEKS.reduce((n, m) => n + xpWeek(m), 0)); }
const RANKS = ['Recrue', 'Remplaçant', 'Titulaire', 'Réceptionneur', 'Passeur', 'Libéro', 'Attaquant', 'Contreur', 'Pointu', 'Central', 'Capitaine', 'Pilier', 'Élite', 'Légende'];
const lvlXp = n => 125 * n * (n - 1);
function level(x) { let n = 1; while (n < 14 && x >= lvlXp(n + 1)) n++; return { n, rank: RANKS[n - 1], from: lvlXp(n), to: n < 14 ? lvlXp(n + 1) : null }; }

// ================= Poids =================
function scaleOff(s, ref) { const sc = cfg().scale; return sc && ref >= sc.date && s < sc.date ? sc.off : 0; }
function avg7(s) { let n = 0, t = 0; for (let i = 0; i < 7; i++) { const x = addD(s, -i), w = day(x).w; if (w) { n++; t += w + scaleOff(x, s); } } return n >= 3 ? t / n : null; }
function routeAt(s) { const c = cfg(), sc = c.scale; return routeKg(s, c.w0) + (sc && s >= sc.date ? sc.off : 0); }

// ================= Construction des séances =================
const P = (l, s, k, t) => ({ l, s, k: k || 'on', t });
function ivStep(t, ph, sub, o) { return Object.assign({ k: 'iv', t, sub, ph }, o || {}); }
function timer(t, min, sub, o) { return ivStep(t, [P(t, Math.round(min * 60), 'on')], sub, o); }
function info(t, lines, sec, o) { return Object.assign({ k: 'info', t, lines, sec }, o || {}); }
function rounds(t, items, n, rest, o) { return Object.assign({ k: 'rounds', t, items, n, rest }, o || {}); }
// ================= Routines guidées =================
const routHour = (s, slot) => slot === 'pm' ? (s < MAROC ? '19 h' : '17 h 30') : (s < MAROC ? '9 h' : '10 h');
function dayBrief(s) {
  const p = planDay(s), out = [];
  ['am', 'pm'].forEach(sl => { const x = p[sl]; if (x && SES[x.c]) out.push((x.c === 'TRV' ? '' : routHour(s, sl) + ' : ') + SES[x.c].n + '.'); });
  if (!out.length) out.push(dow(s) === 6 ? 'Repos complet aujourd\'hui. La marche compte quand même.' : 'Pas de séance prévue aujourd\'hui.');
  out.push('Dernière caféine avant 13 h (thé à la menthe compris).');
  out.push('Objectif de pas : ' + fmtN(stepGoal(s)) + '.');
  return out;
}
const breath = (sec, sub) => ({ k: 'breath', t: 'Respiration 4-6', sec, inh: 4, exh: 6, sub });
const ROUT = {
  matin: { n: 'Routine du matin', when: () => 'au lever, ' + fWake(cfg().wake), min: 15, d: 'debout, pesée, eau, 10 min de lumière',
    steps: () => [
      info('Debout à ' + fWake(cfg().wake), ['Pieds au sol tout de suite, sans repousser l\'alarme.', 'Même heure 7 jours sur 7, à 30 min près, même après une mauvaise nuit : c\'est la règle la plus efficace pour ton sommeil.', 'Ouvre les volets ou allume la lumière.']),
      { k: 'weigh', t: 'Pesée', lines: ['Après les toilettes, avant de boire ou de manger.', 'Même balance, même tenue légère, posée sur un sol dur.', 'Le chiffre du jour ne veut rien dire seul : seule la moyenne sur 7 jours compte.'] },
      info('Un grand verre d\'eau', ['Environ 40 cl, tout de suite.', 'Pour la journée : 2,5 L, surtout avant 18 h.']),
      timer('10 min de lumière du jour', 10, 'Dehors, avant 9 h, sans lunettes de soleil. Marcher compte dans tes pas. Même par temps gris, la lumière du jour reste bien plus forte qu\'à l\'intérieur.'),
      info('Ta journée', dayBrief(today()))] },
  soir: { n: 'Routine du soir', when: () => '22 h 15', min: 22, d: 'préparer la nuit, mobilité, respiration', night: 1,
    steps: () => [
      info('Prépare la nuit', ['Lumière tamisée dans la pièce.', 'Chambre fraîche, 18-20 °C : aère quelques minutes.', 'Masque et bouchons d\'oreilles à côté du lit.', 'Bois par petites gorgées seulement.', 'Active le mode Sommeil de ton iPhone : après ce guide, plus d\'écran.']),
      info('Douche tiède', ['5 min, tiède, pas brûlante.', 'Déjà douché après la séance du soir ? Passe à la suite.']),
      ivStep('Mobilité du soir · 13 min', mobPh(false), 'Lentement, en respirant par le nez. Elle sert à la souplesse et au sommeil.', { mob: 1 }),
      breath(180, 'Allongé sur le dos, une main sur le ventre. Inspire par le nez en gonflant le ventre, expire lentement par la bouche. Tu peux fermer les yeux : un son doux marque chaque changement.'),
      info('Au lit', ['Va au lit quand tu as sommeil, vers 23 h.', 'Pas endormi au bout d\'environ 20 min : lève-toi, lumière faible, lecture sur papier, et retourne au lit quand le sommeil revient. Pas de téléphone.', 'Demain : lever à ' + fWake(cfg().wake) + ', même si la nuit est mauvaise.'])] },
  mob: { n: 'Mobilité du soir', when: () => 'le soir', min: 13, d: '10 postures, hanches, ischios, chevilles, dos, épaules', act: 'mobility' },
  mob5: { n: 'Mobilité courte', when: () => 'soirs difficiles', min: 5, d: '5 postures essentielles', act: 'mobility', v: 'short' },
  respi: { n: 'Respiration 4-6', when: () => 'avant de dormir ou pour te calmer', min: 3, d: 'inspire 4 s, expire 6 s', night: 1,
    steps: () => [breath(180, 'Assis ou allongé. Inspire par le nez en gonflant le ventre pendant 4 s, expire lentement par la bouche pendant 6 s. Si c\'est confortable, allonge l\'expiration jusqu\'à 8 s.')] },
  ech: { n: 'Échauffement standard', when: () => 'avant les séances en salle', min: 7, d: 'cardio, mobilité, activation', steps: () => [warmStd(0, true)] },
  echm: { n: 'Échauffement maison', when: () => 'avant les séances à la maison', min: 5, d: 'genoux hauts, mobilité, pont fessier', steps: () => [warmHome()] },
  echc: { n: 'Échauffement corde', when: () => 'avant la corde', min: 3, d: 'sautillements, chevilles, pointes', steps: () => [timer('Échauffement corde', 3, 'Sautillements sur place, cercles de chevilles, 15 montées sur pointes lentes.')] },
};
const FICHES = {
  nuit: { n: 'Pas sommeil au bout de 20 min', lines: ['À lire maintenant, pas la nuit : la nuit, pas de téléphone.', 'Ne regarde pas l\'heure.', 'Au bout d\'environ 20 min sans sommeil, lève-toi et va dans une autre pièce, lumière faible.', 'Lis sur papier ou fais la respiration 4-6, sans écran.', 'Retourne au lit seulement quand le sommeil revient. Recommence si besoin.', 'Le lendemain, lève-toi à l\'heure fixe quand même : pas de grasse matinée.'] },
  mauvaise: { n: 'Après une mauvaise nuit', lines: ['Lève-toi à l\'heure fixe quand même, puis 10 min dehors à la lumière.', 'Fais le check avant séance : il choisit la version allégée ou la récupération. On n\'annule pas.', 'Sieste possible : 20 min au maximum, avant 15 h.', 'Caféine avant 13 h, comme d\'habitude : pas de café en plus l\'après-midi.', 'Pas de séance « punition » ni de repas sauté pour compenser.', 'Ce soir : routine du soir normale, et au lit quand tu as sommeil.'] },
  medecin: { n: 'Quand voir un médecin pour le sommeil', lines: ['Après 4 semaines de routine, tu as encore du mal à t\'endormir, ou tu te réveilles au moins 3 nuits par semaine.', 'Ou on te dit que tu ronfles fort, ou que tu arrêtes de respirer la nuit : la prise de poids peut favoriser l\'apnée du sommeil.', 'Le traitement de référence de l\'insomnie est une thérapie comportementale (TCC-I), avant les somnifères.'] },
};
function routEndText(l) {
  if (l.c === 'MOB' || l.rid === 'soir') return 'Je coche « Routine du soir + mobilité ». Bonne nuit.';
  if (l.rid === 'matin') return routOnTime(l) ? 'Je coche « Lever à heure fixe » et « 10 min de lumière du jour ».' : 'Je coche « 10 min de lumière du jour ». Le lever n\'est coché que si la routine a commencé dans l\'heure qui suit ton heure de lever : coche-le toi-même si tu étais debout à l\'heure.';
  return 'Bien joué.';
}
function routOnTime(l) { const w = cfg().wake.split(':').map(Number), d = new Date(l.start), m = d.getHours() * 60 + d.getMinutes(), w0 = w[0] * 60 + w[1]; return m >= w0 - 30 && m <= w0 + 60; }
function breathTick(st) {
  const e = tmElapsed() / 1000, cyc = st.inh + st.exh, done = e >= st.sec, t = e % cyc, inh = t < st.inh, k = done ? 0 : inh ? t / st.inh : 1 - (t - st.inh) / st.exh;
  const bc = $('bc'), bl = $('bl'), tv = $('tv2');
  if (bc) bc.style.transform = 'scale(' + (0.42 + 0.58 * k).toFixed(3) + ')';
  if (bl) bl.textContent = done ? 'Terminé' : inh ? 'Inspire' : 'Expire';
  if (tv) tv.textContent = done ? '' : 'reste ' + mmss(st.sec - e);
  if (!L.tm.run) return;
  const id = Math.floor(e / cyc) * 2 + (inh ? 0 : 1);
  if (L.tm.li !== id) { if (L.tm.li != null && !done) beep(inh ? 330 : 247, 0.3); L.tm.li = id; }
  if (done) { L.tm.acc = st.sec * 1000; L.tm.run = false; beep(392, 0.4); saveLive(); renderOv(); }
}
function routGuide() {
  return '<div class="card"><h3>Routines guidées</h3><p class="mute" style="font-size:14px">Pas à pas, avec minuteur. À la fin, la routine coche tes habitudes.</p><div class="mt">' + Object.keys(ROUT).map(k => { const r = ROUT[k]; return '<button class="rt" data-a="' + (r.act || 'rout') + '" data-r="' + k + '"' + (r.v ? ' data-v="' + r.v + '"' : '') + '><span class="tx"><b>' + esc(r.n) + '</b><small class="mute">' + esc(r.when()) + ' · ' + esc(r.d) + '</small></span><span class="du">' + r.min + ' min</span>' + ICON.r + '</button>'; }).join('') + '</div></div>' +
    '<div class="card"><h3>Fiches à lire</h3><div class="mt">' + Object.keys(FICHES).map(k => '<button class="chip" data-a="fiche" data-r="' + k + '"><span class="x">' + esc(FICHES[k].n) + '</span>' + ICON.r + '</button>').join('') + '</div></div>';
}
function warmStd(w, ni) {
  return info('Échauffement standard · 7 min', ['3 min de vélo ou de rameur facile', '2 min de mobilité : balancier de jambe (10 par jambe), fente avec rotation du buste (5 par côté), chat-vache (8 fois)', '2 min d\'activation : pont fessier (12 fois), marche latérale avec mini-bande (10 pas par côté)'].concat(w >= 1 && !ni ? ['2 séries de 5 réceptions de sauts tenues'] : []).concat(['2 séries de montée en charge sur le premier exercice']), 420);
}
function warmHome() {
  return info('Échauffement maison · 5 min', ['1 min de marche sur place en montant les genoux', 'Balancier de jambe (10 par jambe), fente avec rotation du buste (5 par côté), chat-vache (8 fois)', 'Pont fessier (12 fois)', '1 série légère du premier exercice'], 300);
}
const AH_G = [{ ex: [['hbss', { s: 3, r: '8-10' }]], rest: 75 }, { ex: [['hpush', { s: 3, r: '8-15' }], ['hrow', { s: 3, r: '10-12' }]], rest: 75 }, { ex: [['hsl', { s: 3, r: '8-10' }], ['hpress', { s: 3, r: '5-8' }]], rest: 75 }, { ex: [['hglute', { s: 3, r: '12-15' }], ['hplank', { s: 3, r: '30-45' }]], rest: 60 }];
const CH_G = [{ ex: [['hdl', { s: 3, r: '12-15' }]], rest: 75 }, { ex: [['hstep', { s: 3, r: '8-10' }], ['hrow2', { s: 3, r: '12-15' }]], rest: 75 }, { ex: [['hhip', { s: 3, r: '12-15' }], ['hpush', { s: 3, r: '8-15' }]], rest: 75 }, { ex: [['hcurl', { s: 3, r: '6-10' }], ['hcalf', { s: 3, r: '12-15' }]], rest: 60 }];
const A_G = [{ ex: [['bss', { s: 3, r: '8', main: 1, rir: '2-3' }]], rest: 75 }, { ex: [['dch', { s: 3, r: '8-10', main: 1 }], ['row1', { s: 3, r: '10', main: 1 }]], rest: 75 }, { ex: [['lext', { s: 3, r: '12', rir: '1-2' }], ['plank', { s: 3, r: '30-45' }]], rest: 60 }, { ex: [['rdl', { s: 3, r: '10', main: 1 }], ['mil', { s: 3, r: '10', main: 1 }]], rest: 75 }];
const C_G = [{ ex: [['hex', { s: 3, r: '6', main: 1, rir: '2-3' }]], rest: 120 }, { ex: [['step', { s: 3, r: '8', main: 1 }], ['lat', { s: 3, r: '10', main: 1 }]], rest: 75 }, { ex: [['hip', { s: 3, r: '10', main: 1 }], ['push', { s: 3, r: '8-15' }]], rest: 75 }, { ex: [['lcurl', { s: 3, r: '10', main: 1 }], ['calf', { s: 3, r: '12-15', rir: '1-2' }]], rest: 60 }];
function liftSteps(groups, c) {
  const out = [];
  groups.forEach(g => {
    const sc = g.ex.map(([, b]) => scheme(c.w, b, c.ver === 'light', c.rirPlus)), n = Math.max(...sc.map(x => x.s));
    for (let i = 0; i < n; i++) g.ex.forEach(([id], j) => {
      if (i >= sc[j].s) return;
      const later = g.ex.some((e, jj) => jj > j && i < sc[jj].s);
      const e = EX[id];
      out.push({ k: 'lift', id, t: e.n, set: i + 1, of: sc[j].s, r: sc[j].r, rir: sc[j].rir, rest: later ? 0 : g.rest, unit: e.unit || 'rép.', side: e.uni ? 'par jambe' : (e.side || '') });
    });
    if (c.extraUni) g.ex.forEach(([id]) => { if (EX[id].uni) { const sc0 = sc[g.ex.findIndex(e => e[0] === id)]; out.push({ k: 'lift', id, t: EX[id].n, set: sc0.s + 1, of: sc0.s, r: sc0.r, rir: sc0.rir, rest: g.rest, unit: EX[id].unit || 'rép.', side: 'jambe opérée seule', bonus: 1 }); } });
  });
  return out;
}
function recupSteps(stop) {
  return [
    timer('Marche ou vélo facile', 25, 'Sans impact. Tu dois pouvoir parler facilement.' + (stop ? ' Pas de corde, pas de sauts, pas de volley avant d\'avoir consulté.' : '')),
    ivStep('Mobilité · version courte', mobPh(true), 'Lentement, en respirant par le nez.'),
    timer('Respiration', 2, 'Allongé : inspire 4 s par le nez, expire 6 à 8 s.'),
  ];
}
function kneeTestStep(id) { return { k: 'knee', id, t: (KNEE_TESTS.find(x => x.id === id) || {}).n || 'Test du genou' }; }
function buildSteps(code, p, c) {
  const w = c.w, ni = c.ni, light = c.ver === 'light', st = [];
  if (c.ver === 'recup' || c.ver === 'stop') return recupSteps(c.ver === 'stop');
  if (c.ver === 'min10') {
    const m = {
      A: [rounds('Version 10 min', ['8 split squats par jambe, sans charge', '8 pompes', '10 ponts fessiers sur une jambe, par jambe'], 3, 30)],
      K: [ivStep('10 min : swings et goblet squats', Array.from({ length: 10 }, (_, i) => P(i % 2 ? '6 goblet squats, puis repos' : '10 swings, puis repos', 60, 'on')), 'Au début de chaque minute, en alternant.')],
      C: [rounds('Version 10 min', ['8 soulevés de terre roumains avec une kettlebell', '6 rowings par bras', '8 hip thrusts au sol'], 3, 30)],
      M: ni || (c.knee != null && c.knee <= 7) ? [timer('Vélo', 10, 'Genou à 7 ou moins : 10 min de vélo.')] : [ivStep('Corde facile + vélo', [P('Prêt', 5, 'prep'), P('Corde facile', 300), P('Vélo', 300, 'off')], '5 min de corde facile, puis 5 min de vélo.')],
      R: [ivStep(ni ? 'Vélo facile + mobilité des chevilles' : 'Corde facile + mobilité des chevilles', [P('Prêt', 5, 'prep'), P(ni ? 'Vélo facile' : 'Corde facile', 300), P('Mobilité des chevilles', 300, 'off')], '')],
      CD1: [ivStep('Corde facile + marche', [P('Prêt', 5, 'prep'), P('Corde facile', 300), P('Marche', 300, 'off')], '')],
      SANS: [rounds('Version 10 min', ['15 squats', '10 pompes', '10 fentes arrière par jambe, jambe opérée d\'abord', '15 ponts fessiers', '30 s de planche'], 2, 30)],
    };
    m.CD2 = m.CD1; m.AH = m.A; m.CH = m.C; m.KH = m.K;
    m.RL = m.RP = [ivStep(ni ? 'Marche + mobilité des chevilles' : 'Corde facile + mobilité des chevilles', [P('Prêt', 5, 'prep'), P(ni ? 'Marche' : 'Corde facile', 300), P('Mobilité des chevilles', 300, 'off')], '')];
    return m[code] || [timer(code === 'Z' ? 'Vélo ou marche' : 'Marche rapide', 10, '10 minutes, à ton rythme : elles comptent.')];
  }
  const testOk = !ni;
  switch (code) {
    case 'A': case 'C': {
      if (p.knee) st.push(kneeTestStep(p.knee));
      st.push(warmStd(w, ni));
      st.push(...liftSteps(code === 'A' ? A_G : C_G, c));
      if (code === 'A') st.push(light ? timer('Fin de séance : cardio facile', 15, 'Rameur ou vélo, facile.') : ivStep('Fin de séance cardio', [P('Facile', 180, 'off'), ...Array.from({ length: 8 }, (_, i) => [P('Fort · 8 sur 10', 30, 'on'), P('Facile', 60, 'off')]).flat(), P('Retour au calme', 120, 'off')], 'Rameur ou vélo : 3 min faciles, 8 × (30 s fort / 60 s facile), 2 min de retour au calme.', { alt: 'cardio' }));
      else st.push(light ? timer('Fin de séance : cardio facile', 15, 'Vélo ou elliptique, facile.') : ivStep('Fin de séance cardio', Array.from({ length: 5 }, () => [P('Soutenu · 7 sur 10', 120, 'on'), P('Facile', 60, 'off')]).flat(), 'Vélo ou elliptique : 5 × (2 min soutenu / 1 min facile).', { alt: 'cardio' }));
      break;
    }
    case 'K': {
      const reps = w <= 2 ? 10 : 12, mins = light ? 8 : 10;
      st.push(warmStd(w, ni));
      st.push(ivStep('Swing à deux mains · ' + mins + ' min', Array.from({ length: mins }, (_, i) => Object.assign(P(reps + ' swings, puis repos', 60, 'on'), { n: (i + 1) + '/' + mins })), 'Au début de chaque minute : ' + reps + ' swings explosifs, dos droit. Repos jusqu\'à la minute suivante.', { kg: 'Swing à deux mains', kgReps: reps * mins }));
      const n = (w >= 5 ? 4 : 3) - (light ? 1 : 0);
      st.push(rounds('Circuit kettlebell', ['Goblet squat × 10', 'Rowing kettlebell × 10 par bras', 'Développé militaire kettlebell × 8 par bras', 'Fente arrière kettlebell × 8 par jambe', 'Marche du fermier sur 30 m'], n, 90, { kg: 'Circuit kettlebell', sub: 'Soutenu, technique propre. 90 s de repos entre les tours.' }));
      st.push(timer('Cardio sans impact', light ? 12 : (w >= 5 ? 12 : 18), 'Vélo, elliptique ou marche sur tapis incliné. Tu peux encore parler (5 sur 10).', { alt: 'cardio' }));
      st.push(rounds('Gainage : dead bug', ['Dead bug · 8 par côté, bas du dos collé au sol'], light ? 2 : 3, 30));
      st.push(rounds('Gainage : planche latérale', ['Planche latérale · 30 s par côté'], 2, 30));
      break;
    }
    case 'M': {
      st.push(timer('Échauffement', 5, 'Vélo facile, cercles de chevilles, 15 montées sur pointes.'));
      if (p.knee) {
        if (testOk) st.push(kneeTestStep(p.knee));
        else st.push(info('Test du genou reporté', ['Ton genou n\'est pas à 8 ou plus aujourd\'hui : on ne teste pas.', 'Le test revient mercredi prochain.', 'Fais à la place les descentes de marche lentes : 3 × 8, descente en 4 s, jambe opérée.']));
      } else if (ni) {
        st.push(info('Bloc genou sans impact · 10 min', ['Descentes de marche lentes · 3 × 8, descente en 4 s, jambe opérée', 'Chaise contre le mur sur une jambe · 3 × 20 s par jambe'], 600));
      } else {
        const kb = kneeBlock(w, kneeStage(c.date).stage);
        st.push(info('Bloc genou · 10 min' + (kb.half || light ? ' (moitié des séries)' : ''), kb.items.concat(kb.held ? ['Étape de pivots en attente d\'un test réussi : 1 série de plus pour la jambe opérée.'] : []), 600, { sub: 'Jambe opérée d\'abord. ' + KB_GOOD }));
      }
      if (!p.knee) {
        const f = ropeFmt('M', w, true);
        st.push(ni ? ivStep('Vélo : 30 s soutenu / 30 s facile', [P('Prêt', 5, 'prep'), ...Array.from({ length: 10 }, () => [P('Soutenu', 30, 'on'), P('Facile', 30, 'off')]).flat()], 'Remplace la corde.') : ivStep('Corde · ' + ropeTxt(light ? Object.assign({}, f, { r: Math.ceil(f.r / 2) }) : f), ropePh(f, light), 'Sol souple, sauts bas (2-3 cm), sur l\'avant du pied, genoux souples.', { rope: 1, alt: 'corde' }));
      }
      st.push(timer('Cardio sans impact', p.knee ? 30 : (light ? 20 : 25), 'Vélo, elliptique ou marche sur tapis incliné, à 5 sur 10.', { alt: 'cardio' }));
      st.push(timer('Mobilité', 5, 'Chevilles, hanches, ischios.'));
      break;
    }
    case 'Z': {
      st.push(timer('Cardio long sans impact', light ? 30 : 45, 'Vélo, elliptique, rameur ou tapis incliné. Tu dois pouvoir parler en phrases complètes (4 à 5 sur 10). Change de machine toutes les 15 min si tu veux.', { alt: 'cardio' }));
      if (p.mob) st.push({ k: 'mobt', t: 'Tests de mobilité' });
      else { st.push(ivStep('Mobilité longue', mobPh(false), 'La routine du soir, en version complète.')); st.push(ivStep('Squat profond tenu', [P('Prêt', 5, 'prep'), P('Squat profond', 45), P('Repos', 30, 'off'), P('Squat profond', 45)], '2 × 45 s.')); }
      break;
    }
    case 'P': {
      if (w <= 2 || ni || light) st.push(timer('Marche rapide', light ? 40 : 50, w <= 2 ? 'Marche seulement, dans le sable si tu es à la plage.' : 'Marche seulement aujourd\'hui, sans footing.'));
      else if (w >= 9 && c.knee >= 8) { st.push(timer('Footing continu', 25, 'Genou à 8 ou plus : 20 à 30 min de footing léger.')); st.push(timer('Marche rapide', 20, '')); }
      else st.push(ivStep('Marche-footing · 45 min', Array.from({ length: 15 }, () => [P('Footing léger', 60, 'on'), P('Marche', 120, 'off')]).flat(), '1 min de footing léger, 2 min de marche.'));
      if (!light) st.push(rounds('Circuit au poids du corps', ['15 squats', '10 pompes', '8 fentes arrière par jambe', '30 s de planche'], 3, 60));
      st.push(ivStep('Mobilité', mobPh(false), 'La routine du soir, face à la mer si possible.'));
      break;
    }
    case 'R': {
      st.push(timer('Échauffement', 3, 'Sautillements sur place, cercles de chevilles, 15 montées sur pointes.'));
      if (p.ropeTest && ni) st.push(info('Test de corde reporté', ['Ton genou n\'est pas à 8 ou plus : pas de test aujourd\'hui.', 'Fais la version vélo, même format. Tu pourras faire le test depuis l\'écran Progrès dans les jours qui viennent.']));
      if (p.ropeTest === 'pm' && !ni) st.push({ k: 'ropet', t: 'Test de corde : durée maximale sans pause' });
      else if (p.ropeTest === 'boss' && !ni) st.push({ k: 'boss30', t: 'Boss final : 30 min de corde' });
      else { const f = ropeFmt('R', w, false); st.push(ivStep((ni ? 'Vélo ou elliptique · ' : 'Corde · ') + ropeTxt(light ? Object.assign({}, f, { r: Math.ceil(f.r / 2) }) : f), ropePh(f, light), ni ? 'Même format que la corde, sans impact.' : 'À 6-7 sur 10, jamais à fond le soir. Sauts bas, sol souple.', { rope: ni ? 0 : 1, alt: 'corde' })); }
      st.push(timer('Retour au calme', 3, 'Étirement des mollets et des chevilles.'));
      break;
    }
    case 'W': st.push(timer('Marche rapide', 35, 'Elle fait perdre du gras sans fatiguer et ne gêne pas le sommeil.')); break;
    case 'W45': st.push(timer('Marche', 45, 'Marche à bon rythme.')); st.push(ivStep('Mobilité', mobPh(false), 'La routine du soir, en version complète.')); break;
    case 'W30': st.push(timer('Marche', 30, 'Facultative : le repos est aussi permis aujourd\'hui.')); break;
    case 'TRV': st.push(timer('Marche', 25, '20 à 30 min, pour dérouiller après le voyage. Ce soir : routine du soir.')); break;
    case 'CD1': case 'CD2': {
      const f = ropeFmt(code, 0, false);
      st.push(timer('Échauffement', 3, 'Sautillements sur place, cercles de chevilles, 15 montées sur pointes.'));
      st.push(ni ? ivStep('Vélo · ' + ropeTxt(f), ropePh(f), 'Même format, sans impact.') : ivStep('Corde découverte · ' + ropeTxt(f), ropePh(f, light), 'Sol souple, sauts bas, chaussures amorties.', { rope: 1, alt: 'corde' }));
      st.push(timer(code === 'CD1' ? 'Marche rapide' : 'Cardio sans impact', 30, code === 'CD1' ? '' : 'Vélo, elliptique ou marche sur tapis incliné.'));
      break;
    }
    case 'TM0': {
      st.push({ k: 'mobt', t: 'Tests de mobilité' });
      if (!ni) { st.push(timer('Échauffement corde', 3, 'Sautillements, cercles de chevilles, 15 montées sur pointes.')); st.push({ k: 'ropet', t: 'Test de corde : durée maximale sans pause' }); }
      st.push(timer('Cardio sans impact', 30, 'Vélo, elliptique ou marche sur tapis incliné.', { alt: 'cardio' }));
      break;
    }
    case 'AH': case 'CH': {
      st.push(warmHome());
      st.push(...liftSteps(code === 'AH' ? AH_G : CH_G, c));
      st.push(timer('Marche rapide dehors', light ? 10 : 15, 'À 5 sur 10 : tu peux parler. Elle compte dans tes pas.', { alt: 'marche' }));
      break;
    }
    case 'KH': {
      const mins = light ? 8 : 10;
      st.push(warmHome());
      st.push(ivStep('Swing à deux mains · ' + mins + ' min', Array.from({ length: mins }, (_, i) => Object.assign(P('10 swings, puis repos', 60, 'on'), { n: (i + 1) + '/' + mins })), 'Au début de chaque minute : 10 swings explosifs, dos droit. Repos jusqu\'à la minute suivante.', { kg: 'Swing à deux mains', kgReps: 10 * mins, kgDef: 16 }));
      st.push(rounds('Circuit kettlebell', ['Goblet squat × 10', 'Rowing kettlebell × 10 par bras', 'Développé militaire kettlebell × 6 par bras', 'Fente arrière kettlebell × 8 par jambe', 'Marche du fermier : 30 s par main'], light ? 2 : 3, 90, { kg: 'Circuit kettlebell', kgDef: 16, sub: 'Soutenu, technique propre. 90 s de repos entre les tours.' }));
      st.push(timer('Marche rapide dehors', light ? 12 : 18, 'Tu peux encore parler (5 sur 10). Elle compte dans tes pas.', { alt: 'marche' }));
      st.push(rounds('Gainage : dead bug', ['Dead bug · 8 par côté, bas du dos collé au sol'], light ? 2 : 3, 30));
      st.push(rounds('Gainage : planche latérale', ['Planche latérale · 30 s par côté'], 2, 30));
      break;
    }
    case 'RL': case 'RP': {
      const f = preRope(code, c.date);
      st.push(timer('Échauffement', 3, 'Sautillements sur place, cercles de chevilles, 15 montées sur pointes lentes.'));
      if (ni) st.push(timer('Marche rapide', 23, 'Genou à 7 ou moins : pas de sauts ce soir. Marche dehors ou sur place, à 5 sur 10.', { alt: 'marche' }));
      else st.push(ivStep('Corde · ' + ropeTxt(light ? Object.assign({}, f, { r: Math.ceil(f.r / 2) }) : f), ropePh(f, light), 'Sauts bas (2-3 cm), sur l\'avant du pied, sol souple, chaussures amorties. Entre deux, marche sur place. Douleur au tendon d\'Achille, au tibia ou sous la rotule (plus de 2 sur 10) : arrête les sauts et finis en marchant.', { rope: 1, alt: 'cordeM' }));
      st.push(timer('Retour au calme', 4, 'Mollets étirés contre le mur, 30 s par jambe genou tendu puis 30 s genou plié, puis cercles de chevilles.'));
      break;
    }
    case 'SANS': {
      st.push(rounds('Circuit sans salle', ['15 squats', '10 pompes', '10 fentes arrière par jambe, jambe opérée d\'abord', '15 ponts fessiers', '30 s de planche'], light ? 3 : 4, 60));
      st.push(timer('Marche rapide', 25, '20 à 30 min.'));
      break;
    }
  }
  return st;
}

// ================= Interface =================
const ui = { tab: 'today', wkSel: null, sheet: null, move: null, bd: null, set: false, liveHidden: false };
let L = null; // séance en cours
try { L = JSON.parse(localStorage.getItem(LSLIVE) || 'null'); } catch (e) { L = null; }
function saveLive() { try { if (L) localStorage.setItem(LSLIVE, JSON.stringify(L)); else localStorage.removeItem(LSLIVE); } catch (e) { } }
function toast(m) { const t = $('toast'); t.innerHTML = '<div class="toast" role="status">' + esc(m) + '</div>'; clearTimeout(toast.t); toast.t = setTimeout(() => t.innerHTML = '', 3200); }
// Redessiner seulement quand aucun champ n'est en cours de saisie et qu'aucun doigt n'est posé :
// sinon le bouton touché disparaîtrait avant de recevoir le toucher.
let ptrDown = false;
function flushPending() { if (!S.pending || ptrDown) return; const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; S.pending = false; render(); }
function softRender() { S.pending = true; flushPending(); }
document.addEventListener('pointerdown', () => { ptrDown = true; }, true);
document.addEventListener('pointerup', () => setTimeout(() => { ptrDown = false; flushPending(); }, 0), true);
document.addEventListener('pointercancel', () => { ptrDown = false; setTimeout(flushPending, 0); }, true);
document.addEventListener('focusout', () => setTimeout(flushPending, 50));

const ICON = {
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  l: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  r: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/></svg>',
};
const VERN = { full: 'complète', light: 'allégée', recup: 'récupération', stop: 'récupération (stop impact)', min10: '10 minutes' };

function render() {
  memo = {}; S.pending = false;
  document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ui.tab));
  const f = { today: vToday, plan: vPlan, prog: vProg, bilan: vBilan, exos: vExos }[ui.tab] || vToday;
  try { let h = f(); if (ui.tab === 'today') { const ic = installCard(); if (ic) h = h.replace(/^(<div class="top">[\s\S]*?<\/button><\/div>)/, '$1' + ic); } $('app').innerHTML = h; } catch (e) { console.error(e); $('app').innerHTML = '<div class="card bad"><h3>Un écran a planté</h3><p class="mute">' + esc(e.message) + '</p></div>'; }
  if (ui.tab === 'prog') drawCharts();
  renderOv(); renderSheet(); afterRender();
}
function topBar(kick, title) { return '<div class="top"><div class="grow"><div class="kick">' + esc(kick) + '</div><h1>' + title + '</h1></div><button class="ib" data-a="settings" aria-label="Réglages">' + ICON.gear + '</button></div>'; }
function syncLine() { return S.err ? '<div class="card warn"><p>' + esc(S.err) + '</p></div>' : ''; }

// ---------- Aujourd'hui ----------
function sessHero(s, slot, p, big) {
  if (!p) return '';
  const st = slotStatus(s, slot, p), S0 = SES[p.c], z = (day(s).ses || {})[slot];
  const live = L && L.date === s && L.slot === slot;
  const tags = [];
  if (p.knee) tags.push('<span class="tag p">Test du genou</span>');
  if (p.mob) tags.push('<span class="tag c">Tests de mobilité</span>');
  if (p.ropeTest) tags.push('<span class="tag p">' + (p.ropeTest === 'boss' ? 'Boss : 30 min de corde' : 'Test de corde') + '</span>');
  if (p.light) tags.push('<span class="tag o">Version allégée prévue</span>');
  if (p.disc) tags.push('<span class="tag c">Découverte : réserve 3-4</span>');
  let act;
  if (DONE(st)) act = '<p class="ok"><b>Faite</b> · version ' + esc(VERN[z.v] || z.v) + (z.min ? ' · ' + z.min + ' min' : '') + '</p>';
  else if (live) act = '<button class="btn' + (big ? ' big' : '') + '" data-a="resume">Reprendre la séance</button>';
  else if (s === today()) act = '<button class="btn' + (big ? ' big' : '') + '" data-a="start" data-s="' + s + '" data-sl="' + slot + '">Commencer</button><div class="grid2 mt"><button class="btn2" data-a="preview" data-s="' + s + '" data-sl="' + slot + '">Voir la séance</button><button class="btn2" data-a="cant" data-s="' + s + '" data-sl="' + slot + '">Pas possible aujourd\'hui</button></div><button class="lnk center" style="width:100%" data-a="nope" data-s="' + s + '" data-sl="' + slot + '">Pas envie aujourd\'hui ?</button>';
  else act = '<button class="btn2" data-a="preview" data-s="' + s + '" data-sl="' + slot + '">Voir la séance</button>';
  const hour = p.c === 'TRV' ? '' : slot === 'pm' ? (s < MAROC ? '19 h' : '17 h 30') : (s < MAROC ? '9 h' : '10 h');
  return '<div class="card ' + (big ? 'hot hero' : '') + '"><div class="row sp"><span class="tag l">' + esc(CODE[p.c]) + (hour ? ' · ' + hour : '') + '</span><span class="mute">' + esc(S0.dur) + ' · ' + esc(S0.int) + '</span></div><h2 class="t" style="margin-top:8px">' + esc(S0.n) + '</h2>' + (tags.length ? '<div class="row wrap mb">' + tags.join('') + '</div>' : '') + act + '</div>';
}
function lvlCard() {
  const x = xpTotal(), lv = level(x), sk = streakCalc(), jk = jokers(), on = badgesOn(), c = cfg(), tb = c.title && on.includes(c.title) ? BADGES.find(b => b.id === c.title) : null;
  const pc = lv.to ? Math.min(100, (x - lv.from) / (lv.to - lv.from) * 100) : 100;
  return '<div class="card"><div class="lvl"><div class="n">' + lv.n + '</div><div class="grow" style="flex:1"><div class="row sp"><b>' + esc(lv.rank) + (tb ? ' <span class="tag l" style="vertical-align:2px">' + esc(tb.n) + '</span>' : '') + '</b><span class="mute">' + fmtN(x) + ' XP</span></div><div class="bar mt"><i style="width:' + pc + '%"></i></div><small class="mute">' + (lv.to ? 'Encore ' + fmtN(lv.to - x) + ' XP pour devenir ' + esc(RANKS[lv.n]) : 'Rang maximal atteint') + '</small></div></div><div class="stat mt" style="margin-bottom:0"><div><b class="ok">' + sk.cur + '</b><span>série en cours</span></div><div><b>' + sk.best + '</b><span>meilleure série</span></div><div><b class="' + (jk.held ? '' : 'ko') + '">' + jk.held + '</b><span>' + (jk.held > 1 ? 'jokers' : 'joker') + '</span></div></div><button class="btn2 mt" data-a="trophees">' + ICON.trophy + 'Trophées · ' + on.length + ' / ' + BADGES.length + ' badges</button></div>';
}
function alerts(s) {
  const c = cfg(), out = [];
  if (c.kneeAlert) out.push('<div class="card bad"><h3>Stop à tout impact</h3><p>Ton genou a signalé un gonflement, un dérobement ou une forte douleur le ' + esc(fDate(c.kneeAlert.since, true)) + '. Corde, sauts, footing et volley sont coupés. <b>Consulte un médecin ou un kiné</b> avant de reprendre.</p><button class="btn2 pink" data-a="kneeok">J\'ai consulté, j\'ai le feu vert</button></div>');
  const pn = prevNext(monday(s));
  if (pn.niUntil && s <= pn.niUntil && !c.kneeAlert) out.push('<div class="card warn"><p><b>Genou à surveiller :</b> pas de sauts ni de corde jusqu\'au ' + esc(fDate(pn.niUntil, true)) + '. La force continue si elle ne fait pas mal.</p></div>');
  if (L && L.date !== s && L.c !== 'MOB' && L.c !== 'TEST' && L.c !== 'ROU') out.push('<div class="card warn"><p>La séance du ' + esc(fDate(L.date, true)) + ' n\'est pas terminée.</p><div class="grid2"><button class="btn2" data-a="resume">La reprendre</button><button class="btn2 pink" data-a="quitdrop">L\'abandonner</button></div></div>');
  if (s >= '2027-02-07' && s <= '2027-02-14') out.push('<div class="card"><p><b>Ramadan (environ du 8 février au 9 mars) :</b> beaucoup de salles changent d\'horaires. Si la tienne n\'ouvre plus à 10 h, déplace la séance principale au créneau le plus proche ; ce jour-là, pas de séance du soir.</p></div>');
  // Plan de retour
  const lp = lastPlannedBefore(s, 2);
  if (planDay(s).am && lp[0] && (lp[0].st === 'miss' || lp[0].st === 'joker') && !DONE(slotStatus(s, 'am', planDay(s).am))) {
    const two = lp[1] && (lp[1].st === 'miss' || lp[1].st === 'joker');
    out.push('<div class="card info"><h3>' + (two ? 'On reprend, tranquillement' : 'Plan de retour') + '</h3><p>' + (two ? 'Deux séances n\'ont pas eu lieu. Pas de rattrapage, pas de séance punition : on repart d\'aujourd\'hui, avec la version qui passe.' : 'La dernière séance n\'a pas eu lieu. Ce n\'est pas grave : la seule règle, c\'est jamais deux ratés de suite.') + ' Même <b>10 minutes</b> comptent et protègent ta série. Bonus retour : +' + XPV.retour + ' XP.</p>' + (planDay(s).am ? '<button class="btn2 cyan" data-a="start10" data-s="' + s + '" data-sl="am">Faire la version 10 min</button>' : '') + '</div>');
  }
  // Joker possible
  const jk = jokers();
  const miss = []; for (let i = 1; i <= 3; i++) { const x = addD(s, -i); if (x < PROG_START) break; const p = planDay(x); if (p.am && slotStatus(x, 'am', p.am) === 'miss') miss.push(x); }
  if (miss.length && jk.held) out.push('<div class="card"><p>Séance ratée le ' + esc(fDate(miss[0], true)) + '. Un joker protège ta série (' + plural(jk.held, 'joker', 'jokers') + ').</p><button class="btn2" data-a="joker" data-s="' + miss[0] + '">Utiliser un joker</button></div>');
  // Test du genou à venir
  for (let i = 0; i <= 6; i++) { const x = addD(s, i); if (!inProg(x)) break; const p = planDay(x); if (p.am && p.am.knee) { const kt = KNEE_TESTS.find(k => k.id === p.am.knee); if (!allTests('knee').some(r => r.date === x)) out.push('<div class="card info"><p><b>' + esc(kt.n) + ' du genou</b> ' + (i ? 'le ' + esc(fDate(x, true)) : 'aujourd\'hui') + (kt.opens ? ' : s\'il est réussi, il ouvre les ' + esc(kt.opens) + '.' : '.') + ' Il faut moins de 10 % d\'écart entre les jambes, et ni douleur, ni gonflement, ni instabilité.</p></div>'); break; } }
  if (pn.planB || carried(monday(s), 'planB', false)) out.push('<div class="card"><p><b>Plan B faim :</b> décale la collation vers 18 h - 18 h 30 et fais-en un petit repas (« muscle » + légumes), ou ajoute un laitage vers 18 h 30.</p></div>');
  const carb = carried(monday(s), 'carb', 0);
  if (carb) out.push('<div class="card"><p><b>Ajustement en cours :</b> ' + (carb < 0 ? fmt(-carb) + ' poing de carburant en moins au déjeuner' : fmt(carb) + ' poing de carburant en plus') + ' (décidé au bilan).</p></div>');
  if (docDoctor()) out.push('<div class="card warn"><h3>Parle de ton sommeil à un médecin</h3><p>' + esc(docDoctor()) + ' Le traitement de référence de l\'insomnie est une thérapie comportementale (TCC-I), avant les somnifères.</p></div>');
  return out.join('');
}
function docDoctor() {
  const bl = WEEKS.filter(m => wk(m).bilan).map(m => wk(m).bilan);
  if (bl.some(b => b.snore)) return 'On t\'a dit que tu ronfles fort ou que tu arrêtes de respirer la nuit : la prise de poids peut favoriser l\'apnée du sommeil.';
  const s1 = WEEKS.filter(m => m >= S1_DATE && wk(m).bilan);
  const last4 = s1.slice(-4);
  if (last4.length === 4 && last4.every(m => (wk(m).bilan.nights || 0) >= 3)) return 'Depuis 4 semaines, tu as au moins 3 nuits difficiles par semaine malgré la routine.';
  return '';
}
function morningCard(s, pre) {
  const d = day(s), a = avg7(s), r = routeAt(s), lw = lastW(s);
  let h = '<div class="card"><div class="row sp"><h3>Ce matin</h3>' + (a != null && !pre ? '<span class="mute">moyenne 7 j : <b class="num" style="font-size:20px;color:var(--ink)">' + fmt(a) + '</b> kg</span>' : '') + '</div>';
  h += '<div class="lbl"><label for="in-w">Poids (après les toilettes, avant de boire ou de manger)</label></div><div class="stepper"><button data-a="wstep" data-d="-0.1" aria-label="Moins 100 grammes">−</button><input id="in-w" data-f="w" inputmode="decimal" type="text" placeholder="' + (lw ? fmt(lw.w) : 'kg') + '" value="' + (d.w != null ? fmt(d.w) : '') + '" aria-label="Poids en kg"><button data-a="wstep" data-d="0.1" aria-label="Plus 100 grammes">+</button></div>';
  if (d.w == null) h += '<button class="btn2 cyan mt" data-a="wsave">Enregistrer ma pesée</button>' + (lw ? '<p class="mute" style="font-size:13px;margin-top:6px">Le champ part de ta dernière pesée (' + esc(fShort(lw.s)) + ') : ajuste avec − et +.</p>' : '');
  else if (lw && d.w - lw.w >= 0.3) h += '<p class="mute mt" style="font-size:14px"><b class="wa">+' + fmt(d.w - lw.w) + ' kg</b> depuis ta dernière pesée : c\'est surtout de l\'eau et du sel (repas salé, plus de glucides, séance dure, nuit courte). Ça repart en 2 ou 3 jours. Seule la moyenne compte.</p>';
  if (!pre) {
    h += '<div class="lbl">Ta nuit, de 0 à 10 (10 = parfaite)</div><div class="n11">' + Array.from({ length: 11 }, (_, i) => '<button data-a="sl" data-v="' + i + '" class="' + (d.sl === i ? 'on' : '') + '" aria-label="Nuit ' + i + '">' + i + '</button>').join('') + '</div>';
    if (a != null) { const df = a - r; h += '<p class="mt mute">Ligne de route aujourd\'hui : <b style="color:var(--ink)">' + fmt(r) + ' kg</b>. ' + (Math.abs(df) <= 0.5 ? '<span class="ok">Tu es sur la ligne.</span>' : df > 0 ? '<span class="wa">' + fmt(df) + ' kg au-dessus.</span>' : '<span class="ok">' + fmt(-df) + ' kg en dessous.</span>') + ' Seule la moyenne compte.</p>'; }
    else h += '<p class="mt mute">La moyenne sur 7 jours apparaît après 3 pesées.</p>';
  }
  return h + '</div>';
}
function habCard(s) {
  const h = day(s).hab || {};
  return '<div class="card"><div class="row sp"><h3>Habitudes</h3><span class="mute">' + habList(s).filter(x => habOn(s, x.id)).length + ' / ' + habList(s).length + '</span></div><div class="mt">' + habList(s).map(x => {
    const on = habOn(s, x.id);
    if (x.id === 'eau') { const n = day(s).eau || 0; return '<div class="hab' + (on ? ' on' : '') + '"><span class="ck"></span><span class="tx"><b>' + esc(x.n) + '</b><small class="mute">' + n + ' verre' + (n > 1 ? 's' : '') + ' de 25 cl sur 10 · ' + esc(x.sub) + '</small></span><span class="cnt"><button data-a="eau" data-d="-1" aria-label="Un verre de moins">−</button><button data-a="eau" data-d="1" aria-label="Un verre de plus">+</button></span></div>'; }
    if (x.num) return '<div class="hab' + (on ? ' on' : '') + '"><span class="ck"></span><span class="tx"><b>' + esc(x.n) + '</b><small class="mute">' + esc(x.sub) + '</small></span><input id="in-pas" data-f="pas" inputmode="numeric" type="text" placeholder="0" value="' + (h.pas ? h.pas : '') + '" aria-label="Nombre de pas"></div>';
    return '<button class="hab' + (on ? ' on' : '') + '" data-a="hab" data-h="' + x.id + '" aria-pressed="' + on + '"><span class="ck"></span><span class="tx"><b>' + esc(x.n) + '</b><small class="mute">' + esc(x.sub) + '</small></span><span class="mute">+' + (x.pts || XPV.hab) + '</span></button>';
  }).join('') + '</div>' + (() => { const am = new Date().getHours() < 15; return '<div class="lbl">Routines guidées</div><div class="grid2"><button class="btn2' + (am ? ' cyan' : '') + '" data-a="rout" data-r="matin">Matin · ' + ROUT.matin.min + ' min</button><button class="btn2' + (am ? '' : ' cyan') + '" data-a="rout" data-r="soir">Soir · ' + ROUT.soir.min + ' min</button></div>'; })() + '<button class="lnk center" style="width:100%" data-a="tab" data-t="exos">Toutes les routines et fiches</button><p class="mute mt" style="font-size:14px">Lever, caféine et routine cochés le même jour : +' + XPV.nuit + ' XP « nuit protégée ».</p></div>';
}
function duelCard(s) {
  const mon = monday(s), pm = addD(mon, -7), idx = dow(s);
  const me = xpUntil(mon, s), prev = pm >= PROG_START ? xpUntil(pm, addD(pm, idx)) : null, prevAll = pm >= PROG_START ? xpWeek(pm) : null;
  const mx = Math.max(me, prevAll || 0, 1) * 1.1, P = v => Math.max(4, Math.min(96, v / mx * 100)).toFixed(1);
  const ch = challenges(mon);
  let h = '<div class="card"><div class="row sp"><h3>Course contre ton fantôme</h3>' + (prev != null ? '<span class="tag ' + (me >= prev ? 'l">Tu mènes' + (me > prev ? ' · +' + fmtN(me - prev) : '') : 'p">Fantôme · +' + fmtN(prev - me)) + '</span>' : '') + '</div>';
  if (prev != null) h += '<div class="race mt"><div class="lane"><span class="who"><b>Toi</b></span><div class="trk"><i class="fin" style="left:' + P(prevAll) + '%"></i><span class="run me" style="left:' + P(me) + '%">' + ICON.bolt + '</span></div><b class="num">' + fmtN(me) + '</b></div><div class="lane"><span class="who mute">Fantôme</span><div class="trk"><i class="fin" style="left:' + P(prevAll) + '%"></i><span class="run gh" style="left:' + P(prev) + '%">' + ICON.ghost + '</span></div><b class="num mute">' + fmtN(prev) + '</b></div></div><p class="mute" style="font-size:14px">Le fantôme, c\'est toi la semaine dernière, au même jour. Le pointillé : sa semaine complète (' + fmtN(prevAll) + ' XP). ' + (me >= prevAll ? '<b class="ok">Tu as déjà dépassé sa semaine entière.</b>' : 'Dépasse-la avant dimanche soir.') + '</p>';
  else h += '<p class="mute mt">Le fantôme apparaît lundi prochain : ce sera toi, cette semaine. Donne-lui du fil à retordre.</p>';
  return h + '<hr><h3>Défis de la semaine</h3><div class="mt">' + ch.map(c => '<div class="mb"><div class="row sp"><span>' + (c.done ? '<b class="ok">✓</b> ' : '') + esc(c.n) + '</span><b style="white-space:nowrap" class="' + (c.done ? 'ok' : 'mute') + '">' + (c.done ? '+' + XPV.defi : c.v + ' / ' + c.k) + '</b></div><div class="bar' + (c.duel ? ' c' : '') + '" style="margin-top:4px"><i style="width:' + Math.min(100, c.v / Math.max(1, c.k) * 100) + '%"></i></div></div>').join('') + '</div></div>';
}
function bossCard(s) {
  const ph = phaseOf(s); if (!ph || !ph.boss) return '';
  const n = ph.boss, z = bossHp(n), b = z.b, bw = weekNo(s) === { 1: 4, 2: 8, 3: 12, 4: 15 }[n];
  let h = '<div class="card bad"><div class="row sp"><h3>' + esc(b.B.n) + '</h3><span class="tag p">' + (b.beaten ? 'Battu !' : z.hp + ' PV sur 100') + '</span></div><div class="hp mt"><i style="width:' + z.hp + '%"></i></div>';
  h += '<p class="mute mt" style="font-size:14px">Chaque séance de la phase lui retire des PV : <b style="color:var(--ink)">' + z.done + ' / ' + z.tot + '</b> faites (la moitié de ses PV). Épreuves gagnées : <b style="color:var(--ink)">' + b.wins + ' / 6</b>' + (bw ? '' : ', en semaine de boss (à partir du ' + esc(fDate(monday(ph.to), true)) + ')') + '. Il en faut 4. Le poids n\'en fait pas partie.</p>';
  if (bw || b.wins) h += b.ev.map(e => '<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span>' + esc(e.n) + '<br><small class="mute">' + esc(e.d) + '</small></span><b style="white-space:nowrap" class="' + (e.st === 'win' ? 'ok' : e.st === 'lose' ? 'ko' : 'mute') + '">' + (e.st === 'win' ? 'gagné' : e.st === 'lose' ? 'perdu' : 'à jouer') + '</b></div>').join('');
  return h + '</div>';
}
function vToday() {
  const s = today(), c = cfg();
  if (s < PROG_START) {
    const n = diffD(s, PROG_START);
    return topBar('Programme sport 2027', 'Départ lundi') + '<div class="card hot hero"><div class="row sp"><span class="tag l">J-' + n + '</span><span class="mute">21 déc. → 25 avr.</span></div><h2 class="t" style="margin-top:8px">Lundi 21 décembre, séance A</h2><p class="meta">Objectif : de ' + fmt(c.w0) + ' à 58 kg, soit ' + fmt(weeklyRate(c.w0), 2) + ' % de ton poids par semaine.</p><button class="btn2" data-a="preview" data-s="' + PROG_START + '" data-sl="am">Voir la séance A</button></div>' + syncLine() + notifPrompt() + coachCard(s) + setupCard() + morningCard(s, true) + '<div class="card"><h3>Matériel à prévoir</h3><div class="mt">' + ['Une balance (emporte la tienne au Maroc si tu peux)', 'Un mètre ruban de couture', 'Une mini-bande élastique', 'Des chaussures amorties pour la corde', 'Des bouchons d\'oreilles et un masque de nuit', 'Les horaires de ta salle au Maroc, surtout pendant le Ramadan'].map((x, i) => { const on = !!(c.mat || {})[i]; return '<button class="hab' + (on ? ' on' : '') + '" data-a="mat" data-i="' + i + '" aria-pressed="' + on + '"><span class="ck"></span><span class="tx"><b>' + esc(x) + '</b></span></button>'; }).join('') + '</div></div><div class="card"><h3>Commence à te peser dès maintenant</h3><p class="mute">Une pesée par matin : lundi, ta moyenne sur 7 jours sera déjà prête.</p></div>';
  }
  if (s > PROG_END) return vEnd();
  const p = planDay(s), w = weekNo(s), ph = phaseOf(s), mon = monday(s);
  let h = topBar('Jour ' + (diffD(PROG_START, s) + 1) + ' sur 126 · ' + weekLabel(mon) + (DELOAD.includes(w) ? ' allégée' : ''), esc(ph ? ph.n : '')) + syncLine();
  let setup = '';
  if (!c.leg) setup += setupCard();
  if (!c.m0 && s <= '2027-01-03') setup += '<div class="card info"><h3>Mesures de départ</h3><p class="mute mt">Le matin, debout : taille à hauteur du nombril après une expiration normale, hanches au plus large des fesses.</p><div class="grid2 mt"><div class="fld"><label for="m0-w">Tour de taille (cm)</label><input class="inp" id="m0-w" inputmode="decimal" type="text"></div><div class="fld"><label for="m0-h">Tour de hanches (cm)</label><input class="inp" id="m0-h" inputmode="decimal" type="text"></div></div><button class="btn2" data-a="m0">Enregistrer mes mesures de départ</button></div>';
  h += alerts(s);
  if (p.am || p.pm) {
    h += sessHero(s, 'am', p.am, true);
    if (p.pm) h += sessHero(s, 'pm', p.pm, false);
    if (p.note) h += '<div class="card"><p>' + esc(p.note) + '</p></div>';
  } else {
    h += '<div class="card hot hero"><span class="tag l">Dimanche</span><h2 class="t" style="margin-top:8px">Repos complet + bilan</h2><p class="meta">' + (p.note ? esc(p.note) + ' ' : '') + 'Mesure ton tour de taille et ton tour de hanches ce matin, puis réponds aux 5 questions.</p><button class="btn' + (wk(mon).bilan ? '' : ' big') + '" data-a="tab" data-t="bilan">' + (wk(mon).bilan ? 'Revoir le bilan' : 'Faire le bilan') + '</button></div>';
  }
  if (dow(s) === 6 && (p.am || p.pm)) h += '<div class="card"><p>C\'est dimanche : jour du bilan.</p><button class="btn2" data-a="tab" data-t="bilan">' + (wk(mon).bilan ? 'Revoir le bilan' : 'Faire le bilan') + '</button></div>';
  h += letterCard(s) + setup + notifPrompt() + coachCard(s) + engageCard(s) + saveCard(s) + dayCard(s) + morningCard(s) + habCard(s) + lvlCard() + bossCard(s) + duelCard(s);
  h += '<p class="center mute mt">' + (diffD(s, PROG_END) ? plural(diffD(s, PROG_END), 'jour', 'jours') + ' avant le dimanche 25 avril' : 'Dernier jour : pesée finale') + '</p>';
  return h;
}
function setupCard() {
  const c = cfg();
  return '<div class="card info"><h3>Réglages de départ</h3><div class="lbl">Ta jambe opérée</div><div class="seg"><button data-a="leg" data-v="G" class="' + (c.leg === 'G' ? 'on' : '') + '">Gauche</button><button data-a="leg" data-v="D" class="' + (c.leg === 'D' ? 'on' : '') + '">Droite</button></div><div class="grid2 mt"><div class="fld"><label for="in-wake">Heure de lever fixe</label><input class="inp" id="in-wake" data-f="wake" type="time" value="' + esc(c.wake) + '"></div><div class="fld"><label for="in-w0">Poids de départ</label><input class="inp" id="in-w0" data-f="w0" inputmode="decimal" type="text" value="' + fmt(c.w0) + '"></div></div><p class="mute" style="font-size:14px">Le poids de départ fixe la ligne de route jusqu\'à 58 kg. Tout reste modifiable dans les réglages.</p></div>';
}
function vEnd() {
  const s = PROG_END, a = avg7(s);
  return topBar('Programme terminé', 'Bravo') + '<div class="card hot hero"><h2 class="t">Tu as tenu jusqu\'au 25 avril</h2><p class="meta">Moyenne sur 7 jours au 25 avril : ' + (a != null ? fmt(a) + ' kg' : '—') + '. ' + fmtN(xpTotal()) + ' XP, niveau ' + level(xpTotal()).n + '.</p></div>' + letterCard(PROG_END) + '<div class="card"><h3>La suite</h3><ul class="l"><li>Pour aller à 55 kg : on continue doucement (0,5 % par semaine), avec la même structure. Depuis 58 kg, 55 kg arrive vers début juillet, ou mi-juin à 0,75 % par semaine.</li><li>Ensuite, phase de reprise de muscle (12 à 16 semaines) : 4 séances de musculation, kettlebell 1 fois, volley 2 fois, corde 2 fois 15-20 min, mobilité tous les jours.</li><li>Test du genou toutes les 6 à 8 semaines, jusqu\'à moins de 5 % d\'écart.</li></ul></div>' + lvlCard();
}

// ---------- Planning ----------
function vPlan() {
  const t = today(); let mon = ui.wkSel || monday(t < PROG_START ? PROG_START : t > PROG_END ? PROG_END : t);
  if (mon < PROG_START) mon = PROG_START; if (mon > WEEKS[WEEKS.length - 1]) mon = WEEKS[WEEKS.length - 1];
  ui.wkSel = mon;
  const pw = planWeek(mon), sc = sessCount(mon), w = weekNo(mon), planned = pw.reduce((n, d) => n + ['am', 'pm'].filter(sl => d[sl] && !SES[d[sl].c].opt).length, 0), ph = phaseOf(addD(mon, 6)) || phaseOf(mon);
  let h = '<div class="top"><button class="ib" data-a="wk" data-d="-7" aria-label="Semaine précédente"' + (mon <= PROG_START ? ' disabled' : '') + '>' + ICON.l + '</button><div class="grow center"><div class="kick">' + esc(weekLabel(mon)) + (DELOAD.includes(w) ? ' · allégée' : '') + '</div><h3>' + esc(fShort(mon)) + ' – ' + esc(fShort(addD(mon, 6))) + '</h3></div><button class="ib" data-a="wk" data-d="7" aria-label="Semaine suivante"' + (mon >= WEEKS[WEEKS.length - 1] ? ' disabled' : '') + '>' + ICON.r + '</button></div>';
  if (ui.move) h += '<div class="card info"><p><b>Déplacer ' + esc(SES[ui.move.c].n) + '</b> : touche le jour où tu veux la mettre. Si une séance s\'y trouve déjà, les deux s\'échangent.</p><button class="btn2" data-a="movecancel">Annuler</button></div>';
  h += '<div class="card"><div class="row sp mb"><span class="mute">' + esc(ph ? ph.n : '') + '</span><span class="mute">' + sc.done + ' / ' + planned + ' faites</span></div>';
  pw.forEach((d, i) => {
    const isT = d.s === t, chips = [];
    ['am', 'pm'].forEach(sl => {
      const p = d[sl]; if (!p) return;
      const st = slotStatus(d.s, sl, p), lab = { done: 'faite', min10: '10 min', miss: 'ratée', joker: 'joker', opt: 'facultative', today: 'aujourd\'hui', todo: '' }[st] || '';
      const sel = ui.move && ui.move.i === i && ui.move.slot === sl;
      chips.push('<button class="chip' + (DONE(st) ? ' done' : st === 'miss' ? ' miss' : '') + (sel ? ' sel' : '') + '" data-a="' + (ui.move ? 'moveto' : 'chip') + '" data-i="' + i + '" data-sl="' + sl + '"><span class="k">' + esc(SHORT[p.c] || p.c) + '</span><span class="x">' + esc(SES[p.c].n) + (isTest(p) ? ' · <span class="ko">test</span>' : '') + '</span><span class="s">' + esc(lab) + '</span></button>');
    });
    if (!chips.length) chips.push(ui.move ? '<button class="chip" data-a="moveto" data-i="' + i + '" data-sl="' + ui.move.slot + '"><span class="x mute">Repos' + (i === 6 ? ' + bilan' : '') + '</span></button>' : '<div class="chip" style="border-style:dashed"><span class="x mute">Repos complet' + (i === 6 ? ' + bilan' : '') + '</span></div>');
    else if (ui.move && !d[ui.move.slot]) chips.push('<button class="chip" style="border-style:dashed" data-a="moveto" data-i="' + i + '" data-sl="' + ui.move.slot + '"><span class="x mute">Mettre ici</span></button>');
    h += '<div class="day' + (isT ? ' today' : '') + '"><div class="d">' + JC[i] + '<b>' + D(d.s).getDate() + '</b></div><div>' + chips.join('') + '</div></div>';
  });
  h += '</div>';
  if (wk(mon).mv) h += '<button class="btn2 mb" data-a="movereset">Rétablir le planning d\'origine de la semaine</button>';
  h += '<details class="card"><summary>Les règles de récupération appliquées</summary><ul class="l"><li>6 jours d\'entraînement au maximum, au moins 1 jour de repos complet.</li><li>Jamais deux séances intenses le même jour : les séances du soir restent modérées.</li><li>Jamais de corde deux jours de suite.</li><li>Les tests gardent leur date, et le passé ne se modifie pas.</li><li>A et C peuvent se suivre, mais l\'appli te le signale.</li></ul></details>';
  return h;
}

// ---------- Progrès ----------
function vProg() {
  const t = today(), s = t > PROG_END ? PROG_END : t, c = cfg(), a = avg7(s), r = inProg(s) ? routeAt(s) : routeAt(PROG_START);
  const a14 = avg7(addD(s, -14));
  const rate = a != null && a14 != null ? (a14 - a) / a14 * 100 / 2 : null;
  let h = topBar('Progrès', 'Tes courbes') + waistCard() + '<div class="card"><div class="row sp"><h3>Poids, moyenne sur 7 jours</h3></div><div class="stat mt"><div><b>' + fmt(a) + '</b><span>moyenne 7 jours</span></div><div><b class="c" style="color:var(--cyan)">' + fmt(r) + '</b><span>ligne de route</span></div><div><b class="' + (rate == null ? '' : rate > 1 ? 'wa' : rate >= 0.5 ? 'ok' : 'wa') + '">' + (rate == null ? '—' : fmt(rate, 2)) + '</b><span>% perdu par semaine</span></div></div><svg class="ch" id="ch-w" role="img" aria-label="Poids quotidien, moyenne sur 7 jours et ligne de route jusqu\'à 58 kg"></svg><p class="mute" style="font-size:14px">Points : pesées du jour. Ligne verte : ta moyenne sur 7 jours. Pointillés bleus : la ligne de route vers 58 kg. On ne choisit pas où part le gras : suis aussi ta taille et tes hanches.</p>' + projHtml(s) + '</div>';
  // Mensurations
  const ms = (c.m0 ? [{ m: 'Départ', b: c.m0 }] : []).concat(WEEKS.filter(m => wk(m).bilan && (wk(m).bilan.waist || wk(m).bilan.hips)).map(m => ({ m, b: wk(m).bilan })));
  h += '<div class="card"><h3>Tour de taille et tour de hanches</h3>' + (ms.length ? '<div class="scroll mt"><table class="tbl"><thead><tr><th>Semaine</th><th>Taille</th><th>Hanches</th></tr></thead><tbody>' + ms.map(x => '<tr><td>' + esc(x.m === 'Départ' ? 'Départ' : weekLabel(x.m)) + '</td><td>' + fmt(x.b.waist) + ' cm</td><td>' + fmt(x.b.hips) + ' cm</td></tr>').join('') + '</tbody></table></div>' + (ms.length > 1 ? '<p class="mt">Depuis le début : taille <b>' + fmt((ms[ms.length - 1].b.waist || 0) - (ms[0].b.waist || 0)) + ' cm</b>, hanches <b>' + fmt((ms[ms.length - 1].b.hips || 0) - (ms[0].b.hips || 0)) + ' cm</b>.</p>' : '') : '<p class="mute mt">Elles se notent chaque dimanche, dans le bilan.</p>') + '</div>';
  h += photoCard() + vicCard();
  // Charges
  const lifts = ['bss', 'dch', 'row1', 'rdl', 'mil', 'hex', 'step', 'lat', 'hip', 'lcurl', 'lext'].map(id => { const n = EX[id].n; const l = lastSets(n); return { n, best: bestKg(n, '2026-12-01', PROG_END), last: l ? l.sets.reduce((m, x) => Math.max(m, x.kg || 0), 0) : 0, date: l && l.date }; }).filter(x => x.best);
  const kbBest = bestKg('Swing à deux mains', '2026-12-01', PROG_END);
  h += '<div class="card"><h3>Charges</h3>' + (lifts.length || kbBest ? '<div class="scroll mt"><table class="tbl"><thead><tr><th>Exercice</th><th>Dernière</th><th>Record</th></tr></thead><tbody>' + lifts.map(x => '<tr><td>' + esc(x.n) + '</td><td>' + fmt(x.last, 1) + ' kg</td><td class="ok">' + fmt(x.best, 1) + ' kg</td></tr>').join('') + (kbBest ? '<tr><td>Swing (kettlebell)</td><td>—</td><td class="ok">' + fmt(kbBest, 0) + ' kg</td></tr>' : '') + '</tbody></table></div>' : '<p class="mute mt">Tes charges apparaîtront après ta première séance de force.</p>') + '</div>';
  // Corde
  const rt = allTests('rope'), rw = WEEKS.filter(m => m <= monday(s)).map(m => { let sec = 0; for (let i = 0; i < 7; i++) { const z = day(addD(m, i)).ses || {}; ['am', 'pm'].forEach(sl => { if (z[sl] && z[sl].rope) sec += z[sl].rope; }); } return { m, sec }; });
  const rmax = Math.max(60, ...rw.map(x => x.sec));
  h += '<div class="card"><h3>Corde à sauter</h3>' + (rt.length ? '<p class="mt">Tests sans pause : ' + rt.map(x => '<b>' + (x.boss ? '30 min réussies' : fSec(x.sec || 0)) + '</b> <span class="mute">(' + esc(fShort(x.date)) + ')</span>').join(' · ') + '</p>' : '<p class="mute mt">Premier test le vendredi 8 janvier.</p>') + '<div class="lbl">Temps de saut par semaine</div><div class="bars">' + rw.map(x => '<div class="r"><span class="mute">' + esc(wkS(x.m)) + '</span><div class="bar c"><i style="width:' + (x.sec / rmax * 100) + '%"></i></div><b class="num">' + (x.sec ? Math.round(x.sec / 60) + ' min' : '—') + '</b></div>').join('') + '</div><button class="btn2 mt" data-a="test" data-k="ropet">Faire un test de corde maintenant</button>' + ropeExtra() + '</div>';
  // Mobilité
  const mt = allTests('mob');
  h += '<div class="card"><h3>Mobilité</h3>' + (mt.length ? '<div class="scroll mt"><table class="tbl"><thead><tr><th>Mesure</th><th>' + esc(fShort(mt[0].date)) + '</th>' + (mt.length > 1 ? '<th>' + esc(fShort(mt[mt.length - 1].date)) + '</th>' : '') + '</tr></thead><tbody>' + MOB_T.map(m => { const a0 = mt[0].v[m.id], a1 = mt[mt.length - 1].v[m.id], better = mt.length > 1 && a0 != null && a1 != null && (m.up ? a1 > a0 : a1 < a0); return '<tr><td>' + esc(m.n) + '</td><td>' + (a0 != null ? fmt(a0, 0) + ' cm' : '—') + '</td>' + (mt.length > 1 ? '<td class="' + (better ? 'ok' : '') + '">' + (a1 != null ? fmt(a1, 0) + ' cm' : '—') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>' + (mt.length > 1 ? '<p class="mt">Score du dernier test : <b>' + mobScore(mt[mt.length - 1], mt[mt.length - 2]) + ' mesures sur 8 en progrès</b>.</p>' : '') : '<p class="mute mt">Premier test le vendredi 8 janvier.</p>') + '<button class="btn2 mt" data-a="test" data-k="mobt">Faire les tests de mobilité maintenant</button></div>';
  // Sommeil
  const sw = WEEKS.filter(m => m <= monday(s)).map(m => { let n = 0, tt = 0; for (let i = 0; i < 7; i++) { const v = day(addD(m, i)).sl; if (v != null) { n++; tt += v; } } return { m, v: n ? tt / n : null, nights: wk(m).bilan ? wk(m).bilan.nights : null }; });
  h += '<div class="card"><h3>Sommeil</h3><div class="lbl">Note moyenne de tes nuits, sur 10</div><div class="bars">' + sw.map(x => '<div class="r"><span class="mute">' + esc(wkS(x.m)) + '</span><div class="bar"><i style="width:' + ((x.v || 0) * 10) + '%"></i></div><b class="num">' + (x.v != null ? fmt(x.v) : '—') + '</b></div>').join('') + '</div><p class="mute" style="font-size:14px">Nuits difficiles déclarées au bilan : ' + (sw.filter(x => x.nights != null).map(x => esc(weekLabel(x.m)) + ' ' + x.nights).join(', ') || 'aucun bilan pour l\'instant') + '.</p></div>';
  // Jambes
  const kt = allTests('knee'), lk = kt[kt.length - 1], stg = kneeStage(t).stage, vol = VOLLEY[stg];
  h += '<div class="card"><h3>Comparaison des deux jambes</h3>' + (lk ? '<p class="mt">Dernier test (' + esc(fShort(lk.date)) + ') : écart maximal <b class="' + (lk.max < 10 ? 'ok' : 'wa') + '">' + fmt(lk.max, 0) + ' %</b>. Objectif : moins de 10 %.</p><div class="scroll"><table class="tbl"><thead><tr><th>Test</th><th>Saine</th><th>Opérée</th><th>Écart</th></tr></thead><tbody>' + Object.keys(lk.v).map(k => '<tr><td>' + esc(KT[k].n) + '</td><td>' + fmt(lk.v[k][0], 0) + '</td><td>' + fmt(lk.v[k][1], 0) + '</td><td class="' + (lk.gaps[k] < 10 ? 'ok' : 'wa') + '">' + fmt(lk.gaps[k], 0) + ' %</td></tr>').join('') + '</tbody></table></div>' : '<p class="mute mt">Premiers tests (force) le jeudi 7 janvier.</p>') + '<div class="lbl">Étape de pivots : ' + ['aucun pivot', 'pivots lents', 'pivots rapides', 'pivots en jeu', 'matchs complets'][stg] + '</div><p><b>Volley avec ton ami, autorisé :</b> ' + esc(vol.ok) + '.<br><span class="mute">Pas encore : ' + esc(vol.no) + '.</span></p><div class="lbl">Ton arbre de progression</div>' + kneeTree(t) + '<button class="btn2 mt" data-a="test" data-k="knee">Faire un test du genou maintenant</button></div>';
  h += insightCard();
  // Records et points
  const sk = streakCalc(), bw = [1, 2, 3, 4].map(boss).filter(b => b.over || b.wins >= 4);
  h += '<div class="card"><h3>Records et points</h3><div class="stat mt"><div><b>' + fmtN(xpTotal()) + '</b><span>XP</span></div><div><b>' + sk.best + '</b><span>meilleure série</span></div><div><b>' + bw.filter(b => b.beaten).length + '</b><span>' + (bw.filter(b => b.beaten).length > 1 ? 'boss battus' : 'boss battu') + '</span></div></div>' + (lifts.length ? '<p>' + lifts.slice(0, 4).map(x => esc(x.n) + ' : <b>' + fmt(x.best, 1) + ' kg</b>').join('<br>') + '</p>' : '') + '<p class="mute" style="font-size:14px">Les points récompensent la régularité, le sommeil, la mobilité et le repos. Jamais le poids.</p><button class="btn2 mt" data-a="trophees">' + ICON.trophy + 'Trophées · ' + badgesOn().length + ' / ' + BADGES.length + '</button></div>';
  return h;
}
function lastSets(name, before) {
  const ds = Object.keys(docs).filter(k => k.startsWith('d-')).map(k => k.slice(2)).filter(d => !before || d < before).sort().reverse();
  for (const d of ds) { const z = day(d).ses; if (!z) continue; for (const sl of ['pm', 'am']) { const l = z[sl] && z[sl].sets && z[sl].sets[name]; if (l && l.length) return { date: d, sets: l }; } }
  return null;
}
let roW = null;
function drawCharts() {
  const svg = $('ch-w'); if (!svg) return;
  drawW();
  if (!roW && window.ResizeObserver) roW = new ResizeObserver(() => drawW());
  if (roW) { roW.disconnect(); roW.observe(svg); }
}
function drawW() {
  const svg = $('ch-w'); if (!svg) return;
  {
    const W = svg.clientWidth || 340, H = 220, pl = 34, pr = 10, pt = 12, pb = 24, c = cfg();
    const x0 = PROG_START, x1 = PROG_END, N = diffD(x0, x1);
    const pts = []; for (let s = x0; s <= x1; s = addD(s, 1)) { const w = day(s).w; if (w) pts.push([s, w]); }
    const av = []; for (let s = x0; s <= (today() < x1 ? today() : x1); s = addD(s, 1)) { const a = avg7(s); if (a != null) av.push([s, a]); }
    const ys = pts.map(p => p[1]).concat(av.map(p => p[1]), [routeAt(x0), routeAt(x1)]);
    const lo = Math.floor(Math.min(...ys) - 0.5), hi = Math.ceil(Math.max(...ys) + 0.5);
    const X = s => pl + diffD(x0, s) / N * (W - pl - pr), Y = v => pt + (hi - v) / (hi - lo) * (H - pt - pb);
    let g = '';
    for (let v = lo; v <= hi; v += (hi - lo > 8 ? 2 : 1)) g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#2a2f3e" stroke-width="1"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" fill="#a3aabb" font-size="12">' + v + '</text>';
    ['2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01'].forEach(m => g += '<text x="' + X(m) + '" y="' + (H - 6) + '" text-anchor="middle" fill="#a3aabb" font-size="12">' + MC[D(m).getMonth()] + '</text>');
    let rp = ''; for (let s = x0; s <= x1; s = addD(s, 7)) rp += (rp ? 'L' : 'M') + X(s).toFixed(1) + ' ' + Y(routeAt(s)).toFixed(1);
    rp += 'L' + X(x1).toFixed(1) + ' ' + Y(routeAt(x1)).toFixed(1);
    g += '<path d="' + rp + '" fill="none" stroke="#33e7ff" stroke-width="2" stroke-dasharray="5 5"/>';
    g += '<text x="' + (W - pr) + '" y="' + (Y(routeAt(x1)) - 8) + '" text-anchor="end" fill="#33e7ff" font-size="12">58 kg le 25 avr.</text>';
    const t = today(); if (t >= x0 && t <= x1) g += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#ff3d8d" stroke-width="1" stroke-dasharray="2 3"/>';
    pts.forEach(p => g += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="2.5" fill="#a3aabb"/>');
    if (av.length > 1) g += '<path d="' + av.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('') + '" fill="none" stroke="#c6ff33" stroke-width="3" stroke-linejoin="round"/>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = g;
  }
}

// ---------- Bilan ----------
function bilanWeek() {
  const t = today();
  if (t < addD(PROG_START, 6)) return null;
  const sun = dow(t) === 6 ? t : addD(monday(t), -1);
  if (dow(t) === 6) return monday(t);
  if (dow(t) <= 1 && !wk(monday(sun)).bilan && sun >= addD(PROG_START, 6)) return monday(sun);
  return null;
}
function feuCharge(mon) {
  const end = addD(mon, 6), from = addD(mon, -7); let sn = 0, st = 0, en = 0, et = 0, kmin = 10, klow = 0, nk = 0;
  for (let s = from; s <= end; s = addD(s, 1)) { const d = day(s), c = d.chk; const sl = d.sl != null ? d.sl : c ? c.s : null; if (sl != null) { sn++; st += sl; } if (c) { en++; et += c.e; nk++; kmin = Math.min(kmin, c.k); if (c.k <= 7) klow++; } }
  if (!sn && !en) return { f: 'orange', why: 'Pas assez de notes de sommeil et d\'énergie sur 2 semaines : on ne change rien.' };
  const sA = sn ? st / sn : null, eA = en ? et / en : null;
  const down = ['bss', 'hex', 'dch', 'rdl'].some(id => { const n = EX[id].n, l = []; for (let s = addD(from, -21); s <= end; s = addD(s, 1)) { const z = day(s).ses; ['am'].forEach(sl => { const x = z && z[sl] && z[sl].sets && z[sl].sets[n]; if (x && x.length) l.push(Math.max(...x.map(y => y.kg || 0))); }); } return l.length >= 3 && l[l.length - 1] < l[l.length - 3] && l[l.length - 2] < l[l.length - 3]; });
  const txt = 'Sommeil moyen ' + fmt(sA) + ', énergie moyenne ' + fmt(eA) + (nk ? ', genou au plus bas à ' + kmin : '') + (down ? ', charges en baisse 2 séances de suite' : '') + '.';
  if ((sA != null && sA <= 4) || (eA != null && eA <= 4) || down || klow >= 3) return { f: 'rouge', why: txt };
  if ((sA == null || sA >= 6) && (eA == null || eA >= 6) && kmin >= 8 && !down) return { f: 'vert', why: txt };
  return { f: 'orange', why: txt };
}
function computeBilan(mon, b) {
  const sun = addD(mon, 6), nextMon = addD(mon, 7), nw = weekNo(nextMon), out = { lines: [], next: {}, choose: null };
  const a = avg7(sun), r = routeAt(sun), ap = avg7(addD(sun, -7)), rp = routeAt(addD(sun, -7));
  const diff = a != null ? a - r : null, pdiff = ap != null ? ap - rp : null, rate = a != null && ap != null ? (ap - a) / ap * 100 : null;
  const prevB = wk(addD(mon, -7)).bilan || {};
  const worse = (b.hunger || 0) >= 2 || (prevB.energy != null && b.energy < prevB.energy - 1);
  let fp = 'ligne';
  if (diff == null) { out.lines.push(['Poids', 'Pas assez de pesées cette semaine (3 au minimum) : on ne touche à rien.']); fp = 'na'; }
  else if (diff >= 0.5 && pdiff != null && pdiff >= 0.5) {
    fp = 'dessus';
    const opts = [];
    if ((b.hunger || 0) < 2) opts.push(['carb', '½ poing de carburant en moins au déjeuner']);
    opts.push(['steps', '2 000 pas de plus par jour']);
    out.choose = opts;
    out.lines.push(['Poids', 'Moyenne ' + fmt(a) + ' kg, ' + fmt(diff) + ' kg au-dessus de la ligne pour le 2e dimanche de suite. Choisis un seul changement ci-dessous.']);
  } else if ((diff <= -1 && rate != null && rate > 1) || worse) {
    fp = 'dessous';
    out.next.carb = Math.min(1, carried(mon, 'carb', 0) + 0.5);
    out.lines.push(['Poids', (diff <= -1 ? 'Tu perds plus de 1 % par semaine' : 'Faim ou fatigue en hausse') + ' : ½ poing de carburant en plus au déjeuner.']);
  } else out.lines.push(['Poids', a != null ? 'Moyenne ' + fmt(a) + ' kg, ligne ' + fmt(r) + ' kg : ' + (Math.abs(diff) <= 0.5 ? 'sur la ligne, on ne touche à rien.' : diff > 0 ? 'au-dessus, mais une seule semaine : on attend dimanche prochain.' : 'en dessous, tout va bien.') : '']);
  const fc = feuCharge(mon), prevF = (wk(addD(mon, -7)).feu || {}).charge;
  let dbl = doublesFor(mon) || 2;
  if (nw === 1) out.lines.push(['Charge', 'S1 commence avec 2 doubles séances : la corde du lundi et du vendredi à 17 h 30. La corde passe de 6 soirs (pré-saison) à 3 séances par semaine : la salle reprend, et tes tendons doivent encaisser la force en plus.']);
  if (nw >= 2) {
    if (fc.f === 'vert' && prevF === 'vert' && nw >= 5) { const cap = nw >= 9 ? 4 : 3; if (dbl < cap) { dbl++; out.lines.push(['Charge', 'Feu vert 2 semaines de suite : +1 double séance (une marche de 30-40 min à 17 h 30). ' + fc.why]); } else out.lines.push(['Charge', 'Feu vert, et tu es au maximum de doubles séances pour cette phase. ' + fc.why]); }
    else if (fc.f === 'rouge') { dbl = Math.max(1, dbl - 1); out.next.rirPlus = 1; out.lines.push(['Charge', 'Feu rouge : 1 double séance en moins et 1 répétition de réserve en plus la semaine prochaine. ' + fc.why]); }
    else out.lines.push(['Charge', 'Feu ' + fc.f + ' : on ne change rien. ' + fc.why]);
    if (DELOAD.includes(nw)) out.lines.push(['Semaine allégée', 'La semaine prochaine est une semaine allégée : 2 séries par exercice, réserve 3-4, et les tests.']);
  }
  out.next.doubles = dbl;
  if (b.knee === 'orange') { out.next.niUntil = addD(sun, 2); out.lines.push(['Genou', 'Gêne de 3-4/10 ou encore là le lendemain : 48 h sans sauts ni corde. La force continue si elle ne fait pas mal.']); }
  else if (b.knee === 'red') out.lines.push(['Genou', 'Gonflement, douleur à 5 ou plus, dérobement ou blocage : stop à tout impact, volley compris. Consulte un médecin ou un kiné avant de reprendre.']);
  else out.lines.push(['Genou', 'Rien à signaler : on continue.']);
  const pb = carried(mon, 'planB', false);
  if ((b.hunger || 0) >= 2) { out.next.planB = true; out.lines.push(['Faim', 'La faim a gêné ton sommeil ' + b.hunger + ' soirs : plan B, collation décalée vers 18 h - 18 h 30.']); }
  else if (pb) out.lines.push(['Faim', 'Le plan B continue.']);
  if (b.snore || ((b.nights || 0) >= 3)) out.lines.push(['Sommeil', b.snore ? 'Parle-en à un médecin : ronflement fort ou pauses respiratoires possibles.' : b.nights + ' nuits difficiles : garde le lever fixe même après une mauvaise nuit, et la règle des 20 min au lit. Si ça dure 4 semaines, parle-en à un médecin.']);
  out.feu = { poids: fp, charge: fc.f };
  return out;
}
// ---------- Livre d'exos ----------
function exoPill(k, from) { return k && EXO[k] ? '<button class="pill" data-a="exo" data-k="' + k + '"' + (from ? ' data-f="' + esc(from) + '"' : '') + '>' + ICON.book + 'Schéma</button>' : ''; }
function exoLine(x) { const k = exoKey(x); return esc(x) + (k ? ' <button class="lnk sm" data-a="exo" data-k="' + k + '" data-f="' + esc(x) + '">Schéma' + (x.indexOf(',') >= 0 ? ' (' + esc(EXO[k].n.toLowerCase()) + ')' : '') + '</button>' : ''); }
function exoKeysOf(steps) {
  const ks = [], add = k => { if (k && !ks.includes(k)) ks.push(k); };
  steps.forEach(s => {
    if (s.k === 'lift') add(exoKey(s.t) || exoKey(EX[s.id].n));
    else if (s.k === 'rounds') s.items.forEach(i => add(exoKey(i)));
    else { add(exoKey(s.t)); (s.lines || []).forEach(l => add(exoKey(l))); }
  });
  return ks;
}
function exoPhases(st) {
  const ks = []; (st.ph || []).forEach(p => { const k = exoKey(p.l); if (k && !ks.includes(k)) ks.push(k); });
  return ks.length > 1 ? '<h3 class="mt">Les postures en schéma</h3><div class="pills">' + ks.map(k => '<button class="pill" data-a="exo" data-k="' + k + '">' + esc(EXO[k].n) + '</button>').join('') + '</div>' : '';
}
function vExos() {
  let h = topBar('Guide', 'Routines et exercices') + routGuide() + '<div class="card"><h3>Livre d\'exos</h3><p class="mt">Chaque exercice du programme en schéma : la position de départ, puis celle d\'arrivée. Touche un exercice pour voir ses points clés et l\'erreur à éviter.</p><p class="mute mt" style="font-size:14px">En vert vif : la jambe qui travaille. En orange : la kettlebell. Pendant une séance, le bouton « Schéma » ouvre la même fiche.</p></div>';
  EXO_GROUPS.forEach(g => {
    const ks = Object.keys(EXO).filter(k => EXO[k].g === g);
    if (ks.length) h += '<div class="card"><h3>' + esc(g) + '</h3><div class="mt">' + ks.map(k => '<button class="chip" data-a="exo" data-k="' + k + '"><span class="th">' + exoSvg(k, { one: EXO[k].f.length - 1 }) + '</span><span class="x">' + esc(EXO[k].n) + '</span>' + ICON.r + '</button>').join('') + '</div></div>';
  });
  return h;
}

function vBilan() {
  const mon = bilanWeek(), t = today();
  let h = topBar('Bilan du dimanche', '5 questions');
  if (!mon) {
    const nextSun = t < PROG_START ? addD(PROG_START, 6) : addD(monday(t), 6);
    h += '<div class="card"><p>Prochain bilan : <b>' + esc(fDate(nextSun > PROG_END ? PROG_END : nextSun, true)) + '</b>. Il s\'ouvre le dimanche, et reste ouvert le lundi si tu l\'as manqué.</p></div>';
  } else {
    const done = wk(mon).bilan;
    if (done && !ui.bdEdit) {
      h += weekSummary(mon) + '<div class="card hot"><h3>Bilan de la semaine ' + esc(weekLabel(mon)) + ' validé</h3><p class="mt">' + (wk(mon).out || []).map(l => '<b>' + esc(l[0]) + ' :</b> ' + esc(l[1])).join('<br>') + '</p><button class="btn2 mt" data-a="bdedit">Modifier mes réponses</button></div>';
    } else h += bilanForm(mon);
  }
  // historique
  const hist = WEEKS.filter(m => wk(m).bilan && m !== mon).reverse();
  if (hist.length) h += '<div class="card"><h3>Bilans précédents</h3>' + hist.map(m => { const b = wk(m).bilan; return '<details><summary>' + esc(weekLabel(m)) + ' · ' + esc(fShort(addD(m, 6))) + '</summary><p>Taille ' + fmt(b.waist) + ' cm · hanches ' + fmt(b.hips) + ' cm · ' + b.nights + ' nuits difficiles · énergie ' + b.energy + '/10</p><p class="mute">' + (wk(m).out || []).map(l => esc(l[0]) + ' : ' + esc(l[1])).join('<br>') + '</p></details>'; }).join('') + '</div>';
  if (!HOSTED) h += '<div class="card"><h3>Sauvegarde</h3><p class="' + (saveAge() >= 8 ? 'wa' : 'mute') + '">' + esc(saveLine()) + ' Le dimanche, après le bilan, c\'est le bon moment pour en faire une.</p><button class="btn2 mt" data-a="backup">Sauvegarder maintenant</button></div>';
  return h;
}
function bilanForm(mon) {
  const prev = wk(mon).bilan || {};
  if (!ui.bd || ui.bd.mon !== mon) ui.bd = Object.assign({ mon, nights: null, hunger: null, energy: null, knee: null, frein: null, snore: false, waist: null, hips: null, choice: null, keepB: true }, prev, { mon });
  const b = ui.bd, n8 = (k, max) => '<div class="n11">' + Array.from({ length: max + 1 }, (_, i) => '<button data-a="bd" data-k="' + k + '" data-v="' + i + '" class="' + (b[k] === i ? 'on' : '') + '">' + i + '</button>').join('') + '</div>';
  const sc = sessCount(mon, addD(mon, 6)), a = avg7(addD(mon, 6));
  let h = weekSummary(mon);
  h += '<div class="card"><h3>1. Tes mesures de ce matin</h3><p class="mute">Taille à hauteur du nombril, debout, après une expiration normale. Hanches au plus large des fesses.</p><div class="grid2 mt"><div class="fld"><label for="bd-waist">Tour de taille (cm)</label><input class="inp" id="bd-waist" data-f="bd" data-k="waist" inputmode="decimal" type="text" value="' + (b.waist != null ? fmt(b.waist) : '') + '"></div><div class="fld"><label for="bd-hips">Tour de hanches (cm)</label><input class="inp" id="bd-hips" data-f="bd" data-k="hips" inputmode="decimal" type="text" value="' + (b.hips != null ? fmt(b.hips) : '') + '"></div></div></div>';
  h += '<div class="card"><h3>2. Combien de nuits difficiles cette semaine ?</h3><p class="mute">Endormissement long ou réveils qui t\'ont gêné.</p>' + n8('nights', 7) + '<button class="hab mt' + (b.snore ? ' on' : '') + '" data-a="bdt" data-k="snore"><span class="ck"></span><span class="tx"><b>On m\'a dit que je ronfle fort ou que j\'arrête de respirer la nuit</b></span></button></div>';
  h += '<div class="card"><h3>3. Faim et énergie</h3><div class="lbl">Combien de soirs la faim a gêné ton sommeil ?</div>' + n8('hunger', 7) + '<div class="lbl">Ton énergie sur la semaine (10 = en pleine forme)</div>' + n8('energy', 10) + '</div>';
  h += '<div class="card"><h3>4. Ton genou cette semaine</h3><div class="seg mt" style="flex-direction:column">' + [['ok', 'Rien à signaler, ou douleur de 0 à 2 qui passe dans l\'heure'], ['orange', 'Douleur de 3-4/10, ou gêne encore là le lendemain matin'], ['red', 'Gonflement, douleur à 5 ou plus, dérobement ou blocage']].map(([k, l]) => '<button data-a="bd" data-k="knee" data-v="' + k + '" class="' + (b.knee === k ? 'on' : '') + '" style="text-align:left">' + esc(l) + '</button>').join('') + '</div></div>';
  h += '<div class="card"><h3>5. Qu\'est-ce qui t\'a le plus freiné ?</h3><div class="seg mt">' + ['Rien', 'La fatigue', 'Le temps', 'La faim', 'La motivation', 'Le genou', 'Autre chose'].map(x => '<button data-a="bd" data-k="frein" data-v="' + esc(x) + '" class="' + (b.frein === x ? 'on' : '') + '">' + esc(x) + '</button>').join('') + '</div></div>';
  h += '<div class="card"><h3>6. Ton engagement « si…, alors… » <span class="mute" style="font-size:15px;font-weight:600">(facultatif)</span></h3><p class="mute">Une règle simple contre ton point faible de la semaine. Elle s\'affichera chaque jour sur l\'écran Aujourd\'hui.</p><div class="seg mt" style="flex-direction:column">' + IFT.map(x => '<button data-a="bd" data-k="ift" data-v="' + esc(x) + '" class="' + (b.ift === x ? 'on' : '') + '" style="text-align:left">' + esc(x) + '</button>').join('') + '</div><div class="fld mt"><label for="bd-ift">Ou écris le tien</label><input class="inp" id="bd-ift" data-f="bdt2" data-k="ift" maxlength="120" placeholder="Si…, alors…" value="' + esc(b.ift && !IFT.includes(b.ift) ? b.ift : '') + '"></div></div>';
  const ready = b.nights != null && b.hunger != null && b.energy != null && b.knee && b.frein;
  if (ready) {
    const o = computeBilan(mon, b);
    h += '<div class="card hot"><h3>Ajustements de la semaine prochaine</h3><p class="mt">' + o.lines.map(l => '<b>' + esc(l[0]) + ' :</b> ' + esc(l[1])).join('<br>') + '</p>';
    if (o.choose) h += '<div class="lbl">Un seul changement, au choix</div><div class="seg" style="flex-direction:column">' + o.choose.map(([k, l]) => '<button data-a="bd" data-k="choice" data-v="' + k + '" class="' + (b.choice === k ? 'on' : '') + '" style="text-align:left">' + esc(l) + '</button>').join('') + '</div><p class="mute mt" style="font-size:14px">Jamais : sauter un repas, réduire la viande, le poisson, les œufs ou les laitages, faire une séance punition, faire deux changements d\'un coup.</p>';
    if (b.frein && b.frein !== 'Rien') h += '<p class="mt"><b>Pour la semaine prochaine :</b> ' + esc({ 'La fatigue': 'garde le lever fixe et la routine du soir ; le check du matin choisira la bonne version.', 'Le temps': 'quand le temps manque, la version 10 minutes compte et protège ta série.', 'La faim': 'un aliment « muscle » à chaque repas, et des légumes à volonté au déjeuner.', 'La motivation': 'vise juste de commencer : la version 10 minutes suffit les mauvais jours.', 'Le genou': 'respecte les variantes sans impact, et le test décidera de la suite.', 'Autre chose': 'note ce qui t\'a gêné, et garde la règle : jamais deux ratés de suite.' }[b.frein]) + '</p>';
    h += '<button class="btn mt" data-a="bdsave"' + (o.choose && !b.choice ? ' disabled' : '') + '>Valider le bilan · +' + XPV.bilan + ' XP</button></div>';
  } else h += '<p class="mute center">Réponds aux 5 questions pour voir tes ajustements.</p>';
  return h;
}

// ================= Séance guidée =================
let actx = null;
function audioInit() { try { if (navigator.audioSession && navigator.audioSession.type !== 'ambient') navigator.audioSession.type = 'ambient'; } catch (e) { } try { if (!actx) { const A = window.AudioContext || window.webkitAudioContext; if (A) actx = new A(); } if (actx && actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
function beep(f, d, n) { if (!actx || cfg().snd === false) return; try { for (let i = 0; i < (n || 1); i++) { const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * (d + 0.08); o.frequency.value = f; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.start(t0); o.stop(t0 + d + 0.02); } } catch (e) { } }
let wakeLock = null;
async function keepAwake() { try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) { wakeLock = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && L && !ui.liveHidden) { keepAwake(); audioInit(); } });
// Flash plein écran : se voit même quand la musique couvre les bips.
function flash(txt, cls) { if (L && L.night) return; const f = document.createElement('div'); f.className = 'flash' + (cls ? ' ' + cls : ''); f.setAttribute('aria-hidden', 'true'); f.innerHTML = '<b>' + esc(txt) + '</b>'; document.body.appendChild(f); setTimeout(() => f.remove(), cls && cls.indexOf('sm') >= 0 ? 800 : 1300); }
// Métronome de corde : petits clics programmés à l'avance, seulement pendant les phases de saut.
let metNext = null;
function click(t0) { try { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 1500; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04); o.start(t0); o.stop(t0 + 0.05); } catch (e) { } }
function metro(stIv, s0) {
  const c = cfg();
  if (!actx || !c.met || c.snd === false || !stIv.rope || !L.tm || !L.tm.run || s0.done || s0.ph.k !== 'on') { metNext = null; return; }
  const iv = 60 / (c.bpm || 120), now = actx.currentTime, lim = now + Math.min(0.4, s0.left);
  if (metNext == null || metNext < now) metNext = now + 0.05;
  while (metNext < lim) { click(metNext); metNext += iv; }
}
function metBlock() { const c = cfg(); return '<div class="met"><button class="btn2" data-a="metbpm" data-d="-5" aria-label="Moins vite">−</button><button class="btn2' + (c.met ? ' on' : '') + '" data-a="mettog">' + (c.met ? 'Métronome · ' + c.bpm + '/min' : 'Métronome coupé') + '</button><button class="btn2" data-a="metbpm" data-d="5" aria-label="Plus vite">+</button></div>' + (c.met && c.snd === false ? '<p class="mute" style="font-size:14px">Les sons sont coupés dans les réglages : le métronome ne sonnera pas.</p>' : ''); }
function chime() { if (!actx || cfg().snd === false) return; try { [660, 880, 1320].forEach((f, i) => { const t0 = actx.currentTime + i * 0.11, o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22); o.start(t0); o.stop(t0 + 0.25); }); } catch (e) { } }
// Éclats néon de fin de séance (rien si « Réduire les animations » est activé sur l'iPhone).
function burst() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dp = window.devicePixelRatio || 1, c = document.createElement('canvas'); c.className = 'burst'; const W = c.width = innerWidth * dp, H = c.height = innerHeight * dp; document.body.appendChild(c);
  const x = c.getContext('2d'), cols = ['#c6ff33', '#33e7ff', '#ff3d8d', '#ffab38', '#f3f5f9'], P = [];
  for (let i = 0; i < 130; i++) { const a = Math.random() * Math.PI * 2, v = (4 + Math.random() * 10) * dp; P.push({ x: W / 2, y: H * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 7 * dp, s: (4 + Math.random() * 6) * dp, c: cols[i % cols.length], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4 }); }
  const t0 = performance.now();
  (function f(t) { const k = (t - t0) / 1700; x.clearRect(0, 0, W, H); P.forEach(p => { p.vy += 0.32 * dp; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr; x.save(); x.globalAlpha = Math.max(0, 1 - k); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.shadowColor = p.c; x.shadowBlur = 10 * dp; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }); if (k < 1) requestAnimationFrame(f); else c.remove(); })(t0);
}

function ctxFor(s, slot, ver, ni, chk) {
  const p = planDay(s)[slot] || {}, w = p.c && PRE[s] ? 0 : weekNo(s), gap = lastGap();
  return { date: s, slot, ver, ni, w: w || 0, knee: chk ? chk.k : null, extraUni: gap != null && gap > 10, rirPlus: !!prevNext(monday(s)).rirPlus };
}
function startSession(s, slot, ver, ni, code) {
  audioInit(); keepAwake();
  const p = Object.assign({}, planDay(s)[slot] || {}), c = code || p.c;
  const chk = day(s).chk || null;
  const steps = buildSteps(c, p, ctxFor(s, slot, ver, ni, chk));
  steps.push({ k: 'end', t: 'Fin de séance' });
  L = { date: s, slot, c, ver, ni, steps, i: 0, logs: {}, start: Date.now(), rope: 0, rep: {}, tm: null, rest: null, cur: null };
  ui.liveHidden = false; saveLive(); ui.sheet = null; render();
}
function stepIv(st) { return st && (st.k === 'iv'); }
function tmElapsed() { const t = L.tm; if (!t) return 0; return t.acc + (t.run ? Date.now() - t.start : 0); }
function ivState(st) {
  const e = tmElapsed() / 1000; let c = 0;
  for (let i = 0; i < st.ph.length; i++) { if (e < c + st.ph[i].s) return { i, left: c + st.ph[i].s - e, ph: st.ph[i], done: false, e }; c += st.ph[i].s; }
  return { i: st.ph.length - 1, left: 0, ph: st.ph[st.ph.length - 1], done: true, e };
}
function ropeSecDone(st, e) { let c = 0, on = 0; st.ph.forEach(p => { const x = Math.max(0, Math.min(p.s, e - c)); if (p.k === 'on') on += x; c += p.s; }); return on; }
function totalSec(st) { return st.ph.reduce((n, p) => n + p.s, 0); }
const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const setsTxt = sets => sets.map(x => (x.r || 0) + (x.kg ? ' × ' + fmt(x.kg, 1).replace(',0', '') + ' kg' : '')).join(' · ');
function suggestKg(st) {
  const name = L.rep[st.id] || st.t, here = L.logs[name];
  if (here && here.length) return { kg: here[here.length - 1].kg, here, txt: 'Série précédente : ' + setsTxt(here) + '.' };
  const l = lastSets(name, L.date), e = EX[st.id], fix = e && e.fix && !L.rep[st.id] ? e.fix : null, noLoad = !!fix || (e && e.eq === 'bw');
  if (!l) return { kg: fix, txt: noLoad ? (st.unit === 's' ? 'Tiens en gardant de la marge.' : 'Arrête-toi quand il te reste ' + st.rir + ' répétitions.') : 'Trouve une charge où il te reste ' + st.rir + ' répétitions.' };
  const top = Math.max(...l.sets.map(x => x.kg || 0)), allTop = l.sets.length && l.sets.every(x => (x.r || 0) >= topRep(st.r));
  const inc = fix ? 0 : INC[e ? e.eq : 'h'];
  const up = allTop && inc ? '▲ +' + inc + ' kg aujourd\'hui : tu étais en haut de fourchette partout.' : allTop && fix ? 'Haut de fourchette partout : cette fois, descends en 3 s.' : 'Objectif : égaler ou battre ta dernière fois.';
  return { kg: fix || (allTop && inc ? top + inc : top), last: l, up, txt: 'Dernière fois (' + fShort(l.date) + ') : ' + setsTxt(l.sets) + '.' };
}
function lastCard(sg) {
  if (sg.here) return '<div class="last"><span class="k">Série précédente</span><b>' + esc(setsTxt(sg.here)) + '</b></div>';
  if (!sg.last) return '<div class="last"><span class="k">Première fois</span><span>' + esc(sg.txt) + '</span></div>';
  return '<div class="last"><span class="k">La dernière fois · ' + esc(fShort(sg.last.date)) + '</span><b>' + esc(setsTxt(sg.last.sets)) + '</b><span class="up">' + esc(sg.up) + '</span></div>';
}
function curLift(st) {
  const key = L.i;
  if (!L.cur || L.cur.i !== key) {
    const name = L.rep[st.id] || st.t, done = L.logs[name] || [];
    const sg = suggestKg(st), lastHere = done[done.length - 1];
    L.cur = { i: key, kg: lastHere ? lastHere.kg : sg.kg, r: lastHere ? lastHere.r : topRep(st.r) };
  }
  return L.cur;
}
function renderOv() {
  const ov = $('ov');
  if (ui.set) { ov.innerHTML = '<div class="ov" role="dialog" aria-label="Réglages"><div class="in">' + vSettings() + '</div></div>'; document.body.style.overflow = 'hidden'; return; }
  if (!L || ui.liveHidden) { ov.innerHTML = ''; document.body.style.overflow = ''; $('tabs').style.display = ''; return; }
  document.body.style.overflow = 'hidden'; $('tabs').style.display = 'none';
  const st = L.steps[L.i], n = L.steps.length;
  let body = '', foot = '';
  const head = '<div class="row sp"><button class="ib" data-a="quit" aria-label="Quitter la séance">' + ICON.x + '</button><div class="center grow"><b>' + esc(SES[L.c] ? SES[L.c].n : L.c === 'MOB' ? 'Mobilité du soir' : L.c === 'ROU' && ROUT[L.rid] ? ROUT[L.rid].n : 'Test') + '</b>' + (SES[L.c] ? '<br><small class="mute">version ' + esc(VERN[L.ver]) + (L.ni && L.ver !== 'recup' && L.ver !== 'stop' ? ' · sans impact' : '') + '</small>' : '') + '</div><button class="ib" data-a="prev" aria-label="Étape précédente"' + (L.i ? '' : ' disabled') + '>' + ICON.l + '</button></div><div class="prog"><i style="width:' + (L.i / (n - 1) * 100) + '%"></i></div>';
  if (L.rest) {
    const left = Math.max(0, (L.rest.end - Date.now()) / 1000), tot = Math.max(L.rest.tot || 60, left, 1);
    body = '<div class="center" style="margin-top:3vh"><div class="lbl">Repos</div><div class="ring' + (left <= 3.2 ? ' hot' : '') + '" id="rg"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="bg" cx="60" cy="60" r="54"/><circle class="fg" id="rr" cx="60" cy="60" r="54" stroke-dasharray="339.3" stroke-dashoffset="' + (339.3 * (1 - left / tot)).toFixed(1) + '"/></svg><div class="big-t c" id="tv">' + mmss(left) + '</div></div>' + (L.rest.last ? '<p class="mute mt">Série notée : ' + esc(L.rest.last) + '</p>' : '') + '<p class="mt">Ensuite : <b>' + esc(L.rest.next || '') + '</b></p></div>';
    foot = '<div class="grid3"><button class="btn2" data-a="restm15">−15 s</button><button class="btn2" data-a="rest15">+15 s</button><button class="btn2 cyan" data-a="restskip">Passer</button></div>';
  } else if (st.k === 'info') {
    body = '<div class="row sp"><h2 class="grow">' + esc(st.t) + '</h2>' + exoPill(exoKey(st.t), st.t) + '</div>' + (st.sub ? '<p class="mute">' + esc(st.sub) + '</p>' : '') + '<ul class="l">' + st.lines.map(x => '<li>' + exoLine(x) + '</li>').join('') + '</ul>' + (st.sec ? ivBlock({ ph: [P(st.t, st.sec, 'on')] }, true) : '');
    foot = '<button class="btn" data-a="next">C\'est fait</button>';
  } else if (st.k === 'weigh') {
    const w = day(L.date).w;
    body = '<h2>' + esc(st.t) + '</h2><ul class="l">' + st.lines.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><div class="fld mt"><label for="in-wr">Ton poids ce matin (kg)</label><input class="inp" id="in-wr" inputmode="decimal" type="text" placeholder="ex. 67,8" value="' + (w != null ? fmt(w, 1) : '') + '"></div><p class="mute" style="font-size:14px">Tu peux aussi le noter plus tard dans « Ce matin ».</p>';
    foot = '<button class="btn" data-a="next">C\'est fait</button>';
  } else if (st.k === 'breath') {
    const started = L.tm && L.tm.i === L.i, done = started && !L.tm.run && L.tm.acc >= st.sec * 1000;
    body = '<h2>' + esc(st.t) + '</h2>' + (st.sub ? '<p class="mute">' + esc(st.sub) + '</p>' : '') + '<div class="breath"><div class="bc" id="bc"></div><div class="bl" id="bl">' + (done ? 'Terminé' : started ? '' : fSec(st.sec)) + '</div></div><div class="center"><div class="mute" id="tv2"></div>' + (!started ? '<button class="btn2 cyan mt" data-a="tmgo">Démarrer</button>' : done ? '<button class="btn2 mt" data-a="breathplus">Encore 1 min</button>' : '<div class="grid2 mt"><button class="btn2 cyan" data-a="tmtog" id="tmtog">' + (L.tm.run ? 'Pause' : 'Reprendre') + '</button><button class="btn2" data-a="breathplus">+1 min</button></div>') + '</div>';
    foot = '<button class="btn" data-a="next">' + (done ? 'Continuer' : 'C\'est fait') + '</button>';
  } else if (st.k === 'iv') {
    if (st.kg && (!L.cur || L.cur.i !== L.i)) { const ls = lastSets(st.kg, L.date); L.cur = { i: L.i, kg: ls ? ls.sets[0].kg : (st.kgDef || null), r: st.kgReps }; }
    const kgIn = st.kg ? '<div class="lbl">Kettlebell utilisée (kg)</div>' + stepper('kg', L.cur.kg != null ? L.cur.kg : '', 4) : '';
    body = '<div class="row sp"><h2 class="grow">' + esc(L.rep['s' + L.i] || st.t) + '</h2>' + exoPill(exoKey(L.rep['s' + L.i] || st.t), L.rep['s' + L.i] || st.t) + '</div>' + (st.sub ? '<p class="mute">' + esc(st.sub) + '</p>' : '') + ivBlock(st) + (st.rope ? metBlock() : '') + exoPhases(st) + kgIn + (st.mob && !st.short ? '<button class="lnk" data-a="mobshort">Soir difficile : passer à la version 5 min</button>' : '') + (st.alt ? '<button class="lnk" data-a="altcardio">' + (st.alt === 'cordeM' || st.alt === 'marche' ? 'Remplacer (marche)' : 'Remplacer (autre machine)') + '</button>' : '');
    foot = '<button class="btn" data-a="next">Terminé</button>';
  } else if (st.k === 'lift') {
    const c = curLift(st), name = L.rep[st.id] || st.t, e = EX[st.id], sg = suggestKg(st), leg = cfg().leg, xk = L.rep[st.id] ? exoKey(L.rep[st.id]) : exoKey(st.t) || exoKey(e.n);
    body = '<div class="kick" style="color:var(--cyan);font-family:var(--cond);font-weight:700;font-size:18px">' + (st.bonus ? 'Série en plus · jambe opérée seule' : 'Série ' + st.set + ' sur ' + st.of) + '</div><div class="row sp"><h2 class="grow">' + esc(name) + '</h2>' + exoPill(xk, name) + '</div><p><b>' + esc(st.r) + ' ' + (st.unit === 's' ? 's' : 'répétitions') + (st.side && !st.bonus ? ' ' + esc(st.side) : '') + '</b> · réserve ' + esc(st.rir) + (st.rest ? ' · repos ' + fSec(st.rest) : ' · enchaîne avec l\'exercice suivant') + '</p>' + (e.uni ? '<p class="wa">Jambe opérée' + (leg ? ' (' + (leg === 'G' ? 'gauche' : 'droite') + ')' : '') + ' d\'abord.</p>' : '') + lastCard(sg) + (e.fix && !L.rep[st.id] ? '<p class="mt">Charge : <b>kettlebell ' + e.fix + ' kg</b></p>' : e.eq !== 'bw' ? '<div class="lbl">Charge (kg)</div>' + stepper('kg', c.kg, e.eq === 'kb' ? 4 : e.eq === 'm' ? 2.5 : 2) : '') + '<div class="lbl">' + (st.unit === 's' ? 'Secondes tenues' : 'Répétitions faites') + (st.side && !st.bonus ? ' (' + esc(st.side) + ')' : '') + '</div>' + stepper('r', c.r, st.unit === 's' ? 5 : 1) + '<div class="grid2 mt"><button class="btn2" data-a="replace">Remplacer cet exercice</button><button class="btn2" data-a="easy">Variante facile</button></div>';
    foot = '<button class="btn" data-a="setdone">Série faite</button>';
  } else if (st.k === 'rounds') {
    if (!L.cur || L.cur.i !== L.i) { const ls = st.kg ? lastSets(st.kg, L.date) : null; L.cur = { i: L.i, round: 0, kg: ls ? ls.sets[0].kg : (st.kgDef || null) }; }
    const r = L.cur.round || 0;
    body = '<div class="kick" style="color:var(--cyan);font-family:var(--cond);font-weight:700;font-size:18px">Tour ' + Math.min(r + 1, st.n) + ' sur ' + st.n + '</div><h2>' + esc(st.t) + '</h2>' + (st.sub ? '<p class="mute">' + esc(st.sub) + '</p>' : '') + '<div class="mt">' + st.items.map((x, j) => { const lab = L.rep['c' + L.i + '-' + j] || x; const ik = exoKey(lab); return '<div class="chip"><span class="x">' + esc(lab) + '</span>' + (ik ? '<button class="lnk" data-a="exo" data-k="' + ik + '" data-f="' + esc(lab) + '">Schéma</button>' : '') + ((CIRCUIT_REP[x] || x.indexOf('Swing') >= 0) ? '<button class="lnk" data-a="repitem" data-j="' + j + '">Remplacer</button>' : '') + '</div>'; }).join('') + '</div>' + (st.kg ? '<div class="lbl">Kettlebell utilisée (kg)</div>' + stepper('kg', L.cur.kg || '', 4) : '');
    foot = '<button class="btn" data-a="round">Tour fait' + (r + 1 >= st.n ? ' · fin' : '') + '</button>';
  } else if (st.k === 'knee') body = kneeForm(st), foot = '<button class="btn" data-a="kneesave">Enregistrer le test</button><button class="lnk center" style="width:100%" data-a="next">Passer ce test</button>';
  else if (st.k === 'mobt') body = mobForm(), foot = '<button class="btn" data-a="mobsave">Enregistrer les tests</button><button class="lnk center" style="width:100%" data-a="next">Passer ces tests</button>';
  else if (st.k === 'ropet') { body = '<h2>' + esc(st.t) + '</h2><p class="mute">Environ 2 sauts par seconde. Lance le chrono, saute, et arrête-le au premier accroc.</p>' + swBlock(); foot = '<button class="btn" data-a="ropesave">Enregistrer ce temps</button><button class="lnk center" style="width:100%" data-a="next">Passer</button>'; }
  else if (st.k === 'boss30') { body = '<h2>' + esc(st.t) + '</h2><p class="mute">30 min de corde, 2 pauses de 30 s autorisées. À ton rythme, sauts bas.</p>' + ivBlock({ ph: [P('Corde', 1800, 'on')] }) + metBlock() + '<button class="btn2 mt" data-a="bosspause"' + ((L.bp || 0) >= 2 ? ' disabled' : '') + '>Pause de 30 s (' + (2 - (L.bp || 0)) + ' restantes)</button>'; foot = '<div class="grid2"><button class="btn" data-a="bossres" data-v="1">Réussi</button><button class="btn2" data-a="bossres" data-v="0">Pas cette fois</button></div>'; }
  else if (st.k === 'end' && (L.c === 'ROU' || L.c === 'MOB')) {
    body = '<div class="center" style="margin-top:8vh"><div class="kick" style="color:var(--lime)">Routine terminée</div><h2 class="mt">' + esc(L.c === 'MOB' ? L.steps[0].t.replace(/ · .*/, '') : ROUT[L.rid].n) + '</h2><p class="mt">' + esc(routEndText(L)) + '</p><p class="mute">' + Math.max(1, Math.round((Date.now() - L.start) / 60000)) + ' min</p></div>';
    foot = '<button class="btn" data-a="finish">Valider</button>';
  }
  else if (st.k === 'end') {
    const min = Math.round((Date.now() - L.start) / 60000), nsets = Object.values(L.logs).reduce((n, l) => n + l.length, 0);
    body = '<h2>Séance terminée</h2><div class="stat mt"><div><b>' + min + '</b><span>minutes</span></div><div><b>' + nsets + '</b><span>séries notées</span></div><div><b>' + (L.rope ? Math.round(L.rope / 60) : 0) + '</b><span>min de corde</span></div></div><div class="lbl">Effort ressenti, de 1 à 10 (facultatif)</div><div class="n11">' + Array.from({ length: 10 }, (_, i) => '<button data-a="rpe" data-v="' + (i + 1) + '" class="' + (L.rpe === i + 1 ? 'on' : '') + '">' + (i + 1) + '</button>').join('') + '</div><div class="fld mt"><label for="in-note">Une note pour toi (facultatif)</label><textarea class="inp" id="in-note" data-f="note">' + esc(L.note || '') + '</textarea></div>';
    foot = '<button class="btn" data-a="finish">Enregistrer la séance</button>';
  }
  ov.innerHTML = '<div class="ov' + (L.night ? ' nuit' : '') + '" role="dialog" aria-label="' + (L.c === 'ROU' || L.c === 'MOB' ? 'Routine guidée' : 'Séance guidée') + '"><div class="in">' + head + '<div class="body">' + body + '</div><div class="foot">' + foot + '</div></div></div>';
  tick();
}
function stepper(k, v, d) { return '<div class="stepper"><button data-a="stp" data-k="' + k + '" data-d="-' + d + '" aria-label="Moins">−</button><input id="st-' + k + '" data-f="stp" data-k="' + k + '" inputmode="decimal" type="text" value="' + (v != null && v !== '' ? fmt(v, v % 1 ? 1 : 0) : '') + '" aria-label="' + (k === 'kg' ? 'Charge en kg' : 'Répétitions') + '"><button data-a="stp" data-k="' + k + '" data-d="' + d + '" aria-label="Plus">+</button></div>'; }
function ivBlock(st, small) {
  const run = L.tm && L.tm.run, started = L.tm && L.tm.i === L.i;
  if (!started) return '<div class="center mt"><div class="big-t' + (small ? ' c' : '') + '" id="tv" style="' + (small ? 'font-size:72px' : '') + '">' + mmss(st.ph[0].s === 5 && st.ph.length > 1 ? totalSec(st) : st.ph[0].s) + '</div><div class="phase" id="tl">' + (st.ph.length > 2 ? fSec(totalSec(st)) + ' au total' : '') + '</div><button class="btn2 cyan mt" data-a="tmgo">Démarrer le chrono</button></div>';
  if (ivState(st).done) return '<div class="center mt"><div class="phase" id="tl">Terminé</div><div class="big-t c" id="tv">0:00</div><button class="btn2 mt" data-a="tmgo">Relancer le chrono</button></div>';
  return '<div class="center mt"><div class="phase" id="tl"></div><div class="big-t" id="tv">0:00</div><div id="tt" style="min-height:1.4em"></div><div class="mute" id="tn" style="font-size:14px"></div><div class="grid2 mt"><button class="btn2 cyan" data-a="tmtog" id="tmtog">' + (run ? 'Pause' : 'Reprendre') + '</button><button class="btn2" data-a="tmskip">Phase suivante</button></div></div>';
}
function swBlock() { const started = L.tm && L.tm.i === L.i; return '<div class="center mt"><div class="big-t" id="tv">' + (started ? '' : '0:00') + '</div><button class="btn2 cyan mt" data-a="swtog" id="tmtog">' + (started && L.tm.run ? 'Stop' : started ? 'Reprendre' : 'Démarrer') + '</button><div class="fld mt"><label for="in-rsec">Ou note le temps en secondes</label><input class="inp" id="in-rsec" inputmode="numeric" type="text" value="' + (L.rsec || '') + '"></div></div>'; }
let tickT = 0;
function tick() {
  clearInterval(tickT);
  if (!L) return;
  tickT = setInterval(() => {
    if (!L) { clearInterval(tickT); return; }
    const tv = $('tv');
    if (L.rest) { const left = (L.rest.end - Date.now()) / 1000, tot = Math.max(L.rest.tot || 60, left, 1); if (tv) tv.textContent = mmss(left); const rr = $('rr'); if (rr) rr.setAttribute('stroke-dashoffset', (339.3 * (1 - Math.max(0, left) / tot)).toFixed(1)); const rg = $('rg'); if (rg) rg.classList.toggle('hot', left <= 3.2); if (left <= 3.2 && left > 0 && L.rest.b !== Math.ceil(left)) { L.rest.b = Math.ceil(left); beep(660, 0.08); } if (left <= 0) { beep(990, 0.35); flash('C\'est reparti'); L.rest = null; const sb = L.steps[L.i]; if (sb && sb.k === 'boss30' && L.tm && !L.tm.run) { L.tm.start = Date.now(); L.tm.run = true; } saveLive(); renderOv(); } return; }
    const st = L.steps[L.i]; if (!st || !L.tm || L.tm.i !== L.i) return;
    if (st.k === 'ropet') { if (tv) tv.textContent = mmss(tmElapsed() / 1000); return; }
    if (st.k === 'breath') { breathTick(st); return; }
    const stIv = st.k === 'iv' ? st : st.k === 'boss30' ? { ph: [P('Corde', 1800, 'on')], rope: 1 } : { ph: [P(st.t, st.sec || 0, 'on')] };
    const s0 = ivState(stIv);
    metro(stIv, s0);
    if (tv) { tv.textContent = mmss(s0.left); tv.className = 'big-t' + (s0.ph.k === 'off' ? ' c' : s0.ph.k === 'prep' ? ' p' : ''); }
    const tl = $('tl'); if (tl) tl.textContent = s0.done ? 'Terminé' : s0.ph.l + (s0.ph.n ? ' · ' + s0.ph.n : '');
    const tt = $('tt'); if (tt) tt.textContent = s0.done ? '' : (s0.ph.t || '');
    const tn = $('tn'); if (tn) { const nx = stIv.ph[s0.i + 1]; tn.textContent = s0.done ? '' : (nx ? 'Ensuite : ' + nx.l + ' · ' : '') + 'reste ' + mmss(totalSec(stIv) - s0.e); }
    if (L.tm.run) {
      if (L.tm.li !== s0.i) { if (L.tm.li != null) { if (L.night) beep(392, 0.2); else { beep(s0.ph.k === 'on' ? 990 : 520, 0.2, s0.ph.k === 'on' ? 2 : 1); flash(s0.ph.l, 'sm' + (s0.ph.k === 'on' ? '' : ' c')); } } L.tm.li = s0.i; L.tm.lb = null; }
      const sec = Math.ceil(s0.left); if (!L.night && !s0.done && sec <= 3 && sec > 0 && L.tm.lb !== sec) { L.tm.lb = sec; beep(700, 0.07); }
      if (s0.done) { L.tm.acc = totalSec(stIv) * 1000; L.tm.run = false; metNext = null; if (L.night) beep(392, 0.4); else { beep(990, 0.5); flash('Terminé'); } saveLive(); renderOv(); }
    }
  }, 250);
}
function goNext() {
  const st = L.steps[L.i];
  if (st && st.k === 'weigh') { const el = $('in-wr'); if (el && el.value.trim()) { const v = num(el.value); if (v != null && v >= 30 && v <= 200) updDay(L.date, d => { d.w = Math.round(v * 10) / 10; }); else { toast('Ce poids semble faux.'); return; } } }
  if (st && st.k === 'iv' && st.rope && L.tm && L.tm.i === L.i) L.rope += ropeSecDone(st, tmElapsed() / 1000);
  if (st && st.k === 'iv' && st.kg && L.cur && L.cur.i === L.i) { const kI = $('st-kg'), kg = kI ? num(kI.value) : L.cur.kg; if (kg) L.logs[st.kg] = [{ kg, r: st.kgReps }]; }
  L.i = Math.min(L.i + 1, L.steps.length - 1); L.tm = null; L.cur = null; saveLive(); renderOv(); window.scrollTo(0, 0); const o = document.querySelector('.ov'); if (o) o.scrollTop = 0;
}
function stepLabel(i) { const s = L.steps[i]; if (!s) return ''; return s.k === 'lift' ? (L.rep[s.id] || s.t) + (s.bonus ? ' · série en plus' : ' · série ' + s.set + '/' + s.of) : s.t; }
function kneeForm(st) {
  const kt = KNEE_TESTS.find(x => x.id === st.id) || { tests: st.tests || [1, 2, 3, 4, 5, 6, 7, 8], n: 'Test libre' }, v = L.kv || {};
  return '<h2>' + esc(kt.n) + ' du genou</h2><p class="mute">Commence toujours par la jambe saine. Écart = 100 − (opérée ÷ saine × 100). Objectif : moins de 10 %.</p>' + kt.tests.map(i => '<div class="card" style="padding:12px"><b>' + i + '. ' + esc(KT[i].n) + '</b><br><small class="mute">' + esc(KT[i].m) + ' (' + KT[i].u + ')</small><div class="grid2 mt"><div class="fld"><label for="kt' + i + 'h">Saine</label><input class="inp" id="kt' + i + 'h" data-f="kt" data-i="' + i + '" data-j="0" inputmode="decimal" type="text" value="' + (v[i] && v[i][0] != null ? v[i][0] : '') + '"></div><div class="fld"><label for="kt' + i + 'o">Opérée</label><input class="inp" id="kt' + i + 'o" data-f="kt" data-i="' + i + '" data-j="1" inputmode="decimal" type="text" value="' + (v[i] && v[i][1] != null ? v[i][1] : '') + '"></div></div></div>').join('') + '<div class="lbl">Douleur la plus forte pendant ou après (0 à 10)</div><div class="n11">' + Array.from({ length: 11 }, (_, i) => '<button data-a="kpain" data-v="' + i + '" class="' + (L.kpain === i ? 'on' : '') + '">' + i + '</button>').join('') + '</div><button class="hab mt' + (L.kinst ? ' on' : '') + '" data-a="kinst"><span class="ck"></span><span class="tx"><b>J\'ai eu une sensation d\'instabilité</b></span></button>';
}
function mobForm() { const v = L.mv || {}; return '<h2>Tests de mobilité</h2><p class="mute">Avec un mètre ruban, 10 min. Repères : chevilles 10 cm ou plus, doigts-orteils 0 cm ou plus, épaules 0 cm ou plus.</p>' + MOB_T.map(m => '<div class="fld"><label for="mt-' + m.id + '">' + esc(m.n) + ' (cm)</label><input class="inp" id="mt-' + m.id + '" data-f="mt" data-k="' + m.id + '" inputmode="decimal" type="text" value="' + (v[m.id] != null ? v[m.id] : '') + '"></div>').join(''); }
function saveTest(kind, obj) { const s = L ? L.date : today(); updDay(s, d => { d.tests = d.tests || {}; d.tests[kind] = obj; }); }

// ================= Feuilles (dialogues) =================
function sheetWrap(h, full) { return '<div class="sheetbg' + (full ? ' full' : '') + '" data-a="sheetbg"><div class="sheet' + (full ? ' full' : '') + '" role="dialog" aria-modal="true">' + h + '</div></div>'; }
function renderSheet() {
  const sh = $('sh'), x = ui.sheet;
  if (!x) { sh.innerHTML = ''; return; }
  if (SHEETS[x.k]) { sh.innerHTML = sheetWrap(SHEETS[x.k](x), x.full); if (x.k === 'onb' && x.step === 3) setTimeout(sigInit, 30); return; }
  let h = '';
  if (x.k === 'check') {
    const v = x.v, f = x.f, g = (k, lab) => '<div class="lbl">' + lab + '</div><div class="n11">' + Array.from({ length: 11 }, (_, i) => '<button data-a="ck" data-k="' + k + '" data-v="' + i + '" class="' + (v[k] === i ? 'on' : '') + '">' + i + '</button>').join('') + '</div>';
    h = '<h2>Check avant séance</h2><p class="mute">30 secondes. 10 est toujours le mieux.</p>' + g('s', 'Sommeil (ta nuit)') + g('e', 'Énergie') + g('k', 'Genou (10 = aucune gêne)') + '<div class="mt">' + [['sw', 'Mon genou est gonflé'], ['gv', 'Mon genou s\'est dérobé'], ['pn', 'J\'ai une douleur forte au genou']].map(([k, l]) => '<button class="hab' + (f[k] ? ' on' : '') + '" data-a="ckf" data-k="' + k + '"><span class="ck"></span><span class="tx"><b>' + l + '</b></span></button>').join('') + '</div><button class="btn mt" data-a="ckgo"' + (v.s == null || v.e == null || v.k == null ? ' disabled' : '') + '>Voir ma version du jour</button><button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'verdict') {
    const r = x.r, opts = [];
    if (r.ver === 'full') opts.push(['light', 'Allégée'], ['recup', 'Récupération']);
    if (r.ver === 'light') opts.push(['recup', 'Récupération']);
    h = '<span class="tag ' + (r.ver === 'full' ? 'l' : r.ver === 'light' ? 'o' : 'p') + '">' + esc(VERN[x.forced || r.ver]) + (r.ni && r.ver !== 'stop' && r.ver !== 'recup' ? ' · sans impact' : '') + '</span><h2 style="margin-top:8px">Ta séance du jour</h2><ul class="l">' + r.why.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' + (r.ver === 'stop' ? '<p class="ko mt"><b>Consulte un médecin ou un kiné avant de reprendre l\'impact.</b></p>' : '') + '<button class="btn mt" data-a="go" data-v="' + esc(x.forced || r.ver) + '">C\'est parti</button>' + (opts.length && !x.forced ? '<div class="lbl">Ou plus léger</div><div class="seg">' + opts.map(([k, l]) => '<button data-a="go" data-v="' + k + '">' + l + '</button>').join('') + '</div>' : '') + (x.forced || r.ver === 'recup' || r.ver === 'stop' ? '' : '<button class="btn2 mt" data-a="go" data-v="min10">Version 10 minutes</button>') + '<button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'cant') {
    const p = planDay(x.s)[x.sl], gym = ['A', 'K', 'C'].includes(p.c);
    h = '<h2>Pas possible aujourd\'hui ?</h2><p class="mute">Pas de culpabilité : on choisit ce qui passe.</p><button class="btn mt" data-a="start10" data-s="' + x.s + '" data-sl="' + x.sl + '">Faire la version 10 minutes</button>' + (gym ? '<button class="btn2 mt" data-a="startsans" data-s="' + x.s + '" data-sl="' + x.sl + '">Pas de salle : version sans salle (50 min)</button>' : '') + '<button class="btn2 mt" data-a="movefrom" data-s="' + x.s + '" data-sl="' + x.sl + '">Déplacer à un autre jour de la semaine</button><button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'preview') {
    const p = planDay(x.s)[x.sl] || x.p, steps = buildSteps(p.c, p, ctxFor(x.s, x.sl, p.light ? 'light' : 'full', false, null)), m10 = buildSteps(p.c, p, ctxFor(x.s, x.sl, 'min10', false, null));
    const seen = new Set(), lines = [];
    steps.forEach(s => { if (s.k === 'lift') { if (seen.has(s.id)) return; seen.add(s.id); lines.push(s.t + ' · ' + s.of + ' × ' + s.r + (s.side ? ' ' + s.side : '') + ', réserve ' + s.rir + (s.rest ? ', repos ' + fSec(s.rest) : ', enchaîné')); } else if (s.k === 'rounds') lines.push(s.t + ' · ' + s.n + ' tours : ' + s.items.join(', ')); else lines.push(s.t + (s.k === 'iv' ? ' · ' + fSec(totalSec(s)) : '')); });
    h = '<span class="tag l">' + esc(fDate(x.s, true)) + '</span><h2 style="margin-top:8px">' + esc(SES[p.c].n) + '</h2><p class="mute">' + esc(SES[p.c].dur) + ' · ' + esc(SES[p.c].int) + '</p><ol class="l">' + lines.map(l => '<li>' + esc(l) + '</li>').join('') + '</ol>' + (exoKeysOf(steps).length ? '<h3 class="mt">Schémas de la séance</h3><div class="pills">' + exoKeysOf(steps).map(k => '<button class="pill" data-a="exo" data-k="' + k + '">' + esc(EXO[k].n) + '</button>').join('') + '</div>' : '') + '<p class="mt"><b>Version 10 minutes :</b> ' + esc(m10.map(s => s.k === 'rounds' ? s.n + ' tours de ' + s.items.join(', ') : s.t + ' (' + fSec(totalSec(s)) + ')').join(' ; ')) + '</p>' + (x.fromPlan && x.s >= today() && !DONE(slotStatus(x.s, x.sl, p)) && !isTest(p) ? '<button class="btn2 mt" data-a="movefrom" data-s="' + x.s + '" data-sl="' + x.sl + '">Déplacer cette séance</button>' : '') + (x.fromPlan && slotStatus(x.s, x.sl, p) === 'miss' && x.sl === 'am' && jokers().held && x.s >= addD(today(), -7) ? '<button class="btn2 mt" data-a="joker" data-s="' + x.s + '">Utiliser un joker pour ce jour</button>' : '') + (x.s === today() && !DONE(slotStatus(x.s, x.sl, p)) ? '<button class="btn mt" data-a="start" data-s="' + x.s + '" data-sl="' + x.sl + '">Commencer</button>' : '') + '<button class="lnk center" style="width:100%" data-a="sheetclose">Fermer</button>';
  } else if (x.k === 'quit' && (L.c === 'MOB' || L.c === 'TEST' || L.c === 'ROU')) {
    h = '<h2>Arrêter ?</h2><button class="btn2 pink mt" data-a="quitdrop">Arrêter sans enregistrer</button><button class="lnk center" style="width:100%" data-a="sheetclose">Continuer</button>';
  } else if (x.k === 'quit') {
    const min = Math.round((Date.now() - L.start) / 60000);
    h = '<h2>Quitter la séance ?</h2><p class="mute">' + min + ' min depuis le début.</p><button class="btn mt" data-a="quitkeep">Reprendre plus tard</button>' + (min >= 10 ? '<button class="btn2 mt" data-a="quitsave">Terminer et compter la séance (version 10 min)</button>' : '<p class="mute mt">La version 10 minutes compte à partir de 10 minutes.</p>') + '<button class="btn2 pink mt" data-a="quitdrop">Abandonner sans enregistrer</button><button class="lnk center" style="width:100%" data-a="sheetclose">Continuer la séance</button>';
  } else if (x.k === 'replace') {
    const st = L.steps[L.i], e = EX[st.id];
    h = '<h2>Remplacer</h2><p class="mute">' + esc(e.n) + '</p>' + [e.n].concat(e.rep).map(r => '<button class="btn2 mt" data-a="repl" data-v="' + esc(r) + '">' + esc(r) + (r === e.n ? ' (d\'origine)' : '') + '</button>').join('') + '<button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'repitem') {
    const st = L.steps[L.i], it = st.items[x.j], key = it.indexOf('Swing') >= 0 ? 'Swing' : it;
    h = '<h2>Remplacer</h2><p class="mute">' + esc(it) + '</p>' + [it].concat(CIRCUIT_REP[key] || []).map(r => '<button class="btn2 mt" data-a="replitem" data-j="' + x.j + '" data-v="' + esc(r) + '">' + esc(r) + '</button>').join('') + '<button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'alt') {
    const st = L.steps[L.i], list = CARDIO_REP[st.alt];
    h = '<h2>Remplacer</h2>' + [st.t].concat(list).map(r => '<button class="btn2 mt" data-a="altset" data-v="' + esc(r) + '">' + esc(r) + '</button>').join('') + '<button class="lnk center" style="width:100%" data-a="sheetclose">Annuler</button>';
  } else if (x.k === 'exo') {
    const E = EXO[x.key];
    h = '<span class="tag c">' + esc(E.g) + '</span><h2 style="margin-top:8px">' + esc(E.n) + '</h2>' + (x.from && x.from !== E.n ? '<p class="mute">Dans ta séance : ' + esc(x.from) + '</p>' : '') + '<div class="exo">' + exoSvg(x.key) + '</div><p class="mute" style="font-size:13px">Vert vif : la jambe qui travaille. Orange : la kettlebell.</p><h3 class="mt">Points clés</h3><ul class="l">' + E.c.map(l => '<li>' + esc(l) + '</li>').join('') + '</ul><p class="mt"><b class="wa">Erreur fréquente :</b> ' + esc(E.e) + '</p><a class="btn2 mt" href="https://www.youtube.com/results?search_query=' + encodeURIComponent(E.yt) + '" target="_blank" rel="noopener">Voir des vidéos d\'exemple</a><p class="mute" style="font-size:13px;margin-top:6px">Ouvre une recherche sur YouTube, en dehors de l\'appli.</p><button class="lnk center" style="width:100%" data-a="exoback">' + (x.back ? 'Retour' : 'Fermer') + '</button>';
  } else if (x.k === 'won') {
    h = wonSheet(x);
  } else if (x.k === 'msg') {
    h = '<h2>' + esc(x.t) + '</h2>' + x.lines.map(l => '<p>' + esc(l) + '</p>').join('') + (x.exo ? '<button class="btn2 mt" data-a="exo" data-k="' + x.exo + '">' + ICON.book + 'Voir le schéma de la variante</button>' : '') + (x.ok ? '<button class="btn mt" data-a="' + x.ok + '">' + esc(x.okl || 'Confirmer') + '</button>' : '') + '<button class="lnk center" style="width:100%" data-a="sheetclose">' + (x.ok ? 'Annuler' : 'Fermer') + '</button>';
  }
  sh.innerHTML = sheetWrap(h);
}
function verdict(v, f, s, p) {
  const why = []; let ver = 'full', ni = false; const c = cfg(), pn = prevNext(monday(s));
  if (f.sw || f.gv || f.pn || c.kneeAlert) { why.push(c.kneeAlert && !(f.sw || f.gv || f.pn) ? 'Alerte genou en cours : récupération seulement, sans impact, jusqu\'à ce que tu aies consulté.' : 'Genou gonflé, qui se dérobe ou douleur forte : stop à tout impact, récupération seulement.'); return { ver: 'stop', ni: true, why }; }
  if (v.k <= 5) { ver = 'recup'; ni = true; why.push('Genou à ' + v.k + ' : récupération, sans impact.'); }
  else if (v.k <= 7) { ni = true; why.push('Genou à ' + v.k + ' : séance prévue en variante sans impact.'); }
  if (v.s <= 3 || v.e <= 3) { ver = 'recup'; why.push((v.s <= 3 ? 'Sommeil' : 'Énergie') + ' à 3 ou moins : récupération de 20-30 min. On n\'annule pas.'); }
  else if ((v.s <= 5 || v.e <= 5) && ver === 'full') { ver = 'light'; why.push('Sommeil ou énergie à 4 ou 5 : version allégée (1 série de moins, réserve d\'au moins 3, corde et sauts divisés par 2).'); }
  if (pn.niUntil && s <= pn.niUntil && !ni) { ni = true; why.push('Décision du bilan : pas de sauts ni de corde jusqu\'au ' + fDate(pn.niUntil, true) + '.'); }
  if (p && p.light && ver === 'full') { ver = 'light'; why.push('Version allégée prévue au programme aujourd\'hui.'); }
  if (!why.length) why.push('Tout est au vert : version complète.');
  return { ver, ni, why };
}

// ================= Réglages =================
function vSettings() {
  const c = cfg(), t = today();
  return '<div class="row sp mb"><h2 style="margin:0">Réglages</h2><button class="ib" data-a="setclose" aria-label="Fermer">' + ICON.x + '</button></div>' + setupCard() + motivCard() +
    '<div class="card"><h3>Changement de balance</h3><p class="mute">Deux balances n\'affichent pas le même poids. Si tu changes de balance, pèse-toi ce matin sur la nouvelle, puis appuie ici : la ligne de route est décalée de l\'écart avec ta moyenne d\'hier.</p>' + (c.scale ? '<p class="mt">Décalage en cours : <b>' + (c.scale.off > 0 ? '+' : '') + fmt(c.scale.off) + ' kg</b> depuis le ' + esc(fDate(c.scale.date, true)) + '.</p>' : '') + '<button class="btn2 mt" data-a="scale">J\'ai changé de balance ce matin</button>' + (c.scale ? '<button class="lnk" data-a="scaleoff">Annuler le décalage</button>' : '') + '</div>' +
    '<div class="card"><h3>Sons pendant la séance</h3><p class="mute">Bips de fin de repos, de changement de phase, et métronome de corde. Ils se mélangent à ta musique sans la couper. En mode silencieux, ils ne sonnent pas : l\'écran clignote quand même à chaque fin de repos.</p><div class="seg mt"><button data-a="snd" data-v="1" class="' + (c.snd !== false ? 'on' : '') + '">Activés</button><button data-a="snd" data-v="0" class="' + (c.snd === false ? 'on' : '') + '">Coupés</button></div></div>' +
    notifCard() + '<div class="card"><h3>Rappels dans ton agenda</h3><p class="mute">Une autre solution : un fichier d\'agenda à ouvrir sur ton iPhone, avec des rappels jusqu\'au 25 avril. Si tes rappels sont déjà dans Google Agenda, ou si tu actives les notifications, n\'importe pas ce fichier : tu les aurais en double.</p><button class="btn2 mt" data-a="ics">Télécharger les rappels (.ics)</button><p class="mute mt" style="font-size:14px" id="ics-msg"></p></div>' +
    '<div class="card"><h3>Sauvegarde</h3><p class="mute">Exporte une copie de toutes tes données, et réimporte-la si besoin. À l\'import, la version la plus récente de chaque jour l\'emporte.</p>' + (HOSTED ? '' : '<p class="' + (saveAge() >= 8 ? 'wa' : 'ok') + '">' + esc(saveLine()) + '</p>') + '<div class="grid2 mt"><button class="btn2" data-a="export">Exporter (.json)</button><button class="btn2" data-a="copy">Copier les données</button></div><div class="fld mt"><label for="in-imp">Importer un fichier de sauvegarde</label><input class="inp" id="in-imp" type="file" accept=".json,application/json" style="padding-top:10px"></div><details><summary>Ou coller le texte d\'une sauvegarde</summary><textarea class="inp" id="in-paste" placeholder="{ … }"></textarea><button class="btn2 mt" data-a="paste">Importer ce texte</button></details><p class="mute mt" style="font-size:14px" id="exp-msg"></p></div>' +
    '<div class="card"><h3>Où sont tes données ?</h3>' + (S.mode === 'db' ? '<p>Dans le <b>stockage de ton compte Claude</b> lié à cette appli, dans un espace privé : personne d\'autre ne peut le lire, même si tu partages l\'appli. Une copie reste aussi dans le navigateur de cet appareil. Tu retrouves tout sur tes autres appareils connectés à ton compte.</p><p class="mute">État : ' + (S.synced ? 'synchronisé' : 'connexion en cours') + (S.dirty.size ? ', ' + S.dirty.size + ' modification(s) en attente' : '') + '.</p>' : HOSTED ? '<p><b>Sur cet appareil seulement</b>, dans le navigateur. Le stockage de ton compte Claude n\'est pas disponible ici (par exemple si tu n\'es pas connecté).</p>' : '<p><b>Sur ce téléphone seulement</b>, dans l\'app. Elles ne sont envoyées nulle part : personne d\'autre ne peut les lire.</p>') + (HOSTED ? '<p class="mute">Limites : sans connexion, l\'appli enregistre sur l\'appareil et synchronise plus tard. Si tu effaces les données du navigateur alors que le stockage en ligne n\'est pas joignable, la copie locale est perdue. Exporte une copie chaque dimanche.</p>' : '<p class="mute">Ouvre toujours l\'appli depuis son icône : ouverte dans Safari, elle a une mémoire séparée. Limites : tes données ne passent pas d\'un appareil à l\'autre, et elles peuvent être perdues si tu supprimes l\'app de l\'écran d\'accueil ou si tu effaces les données des sites dans les réglages de Safari. Exporte une copie chaque dimanche et garde-la dans Fichiers ou iCloud Drive.</p>') + '</div>' +
    '<div class="card"><h3>Le programme</h3><p class="mute">Du lundi 21 décembre 2026 au dimanche 25 avril 2027. Objectif : 58 kg, avec 0,5 à 1 % de perte par semaine au maximum. Les points ne récompensent jamais la vitesse de perte de poids, les repas sautés ni les séances en trop.</p>' + (c.kneeAlert ? '<button class="btn2 pink mt" data-a="kneeok">Lever l\'alerte genou (j\'ai consulté)</button>' : '') + '</div>';
}
function icsText() {
  const c = cfg(), [hh, mm] = (c.wake || '07:30').split(':'), now = new Date();
  const stamp = now.getUTCFullYear() + String(now.getUTCMonth() + 1).padStart(2, '0') + String(now.getUTCDate()).padStart(2, '0') + 'T' + String(now.getUTCHours()).padStart(2, '0') + String(now.getUTCMinutes()).padStart(2, '0') + '00Z';
  const tx = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const L0 = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Programme sport 2027//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const until = 'UNTIL=20270425T235900';
  const ev = (uid, start, dur, sum, desc, rr) => L0.push('BEGIN:VEVENT', 'UID:' + uid + '-sport2027@programme', 'DTSTAMP:' + stamp, 'DTSTART:' + start, 'DURATION:' + dur, 'SUMMARY:' + tx(sum), 'DESCRIPTION:' + tx(desc), 'RRULE:' + rr, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + tx(sum), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  ev('lever', '20261221T' + hh + mm + '00', 'PT15M', 'Lever, lumière et pesée', 'Lever à heure fixe, 10 min dehors à la lumière, pesée avant de boire ou de manger.', 'FREQ=DAILY;' + until);
  ev('seance', '20261221T100000', 'PT60M', 'Séance du jour', 'Ouvre l\'appli : check de 30 s, puis la séance guidée.', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;' + until);
  ev('cafeine', '20261221T123000', 'PT5M', 'Dernière caféine avant 13 h', 'Après 13 h : verveine, infusion de menthe sans thé, eau.', 'FREQ=DAILY;' + until);
  ev('corde', '20270111T173000', 'PT30M', 'Séance du soir (si prévue)', 'Regarde l\'appli : corde modérée ou marche, jamais à fond le soir. Collation à 16 h.', 'FREQ=WEEKLY;BYDAY=MO,FR;' + until);
  ev('routine', '20261221T221500', 'PT30M', 'Routine du soir', 'Écrans coupés à 22 h 30, mobilité 12 min, respiration. Au lit vers 23 h quand tu as sommeil.', 'FREQ=DAILY;' + until);
  ev('bilan', '20261227T100000', 'PT20M', 'Bilan du dimanche', 'Tour de taille, tour de hanches, puis les 5 questions dans l\'appli. Exporte une sauvegarde.', 'FREQ=WEEKLY;BYDAY=SU;' + until);
  L0.push('END:VCALENDAR');
  const enc = new TextEncoder(), bytes = x => enc.encode(x).length;
  const fold = l => { const out = []; let cur = ''; for (const ch of l) { if (bytes(cur + ch) > 73) { out.push(cur); cur = ' ' + ch; } else cur += ch; } out.push(cur); return out.join('\r\n'); };
  return L0.map(fold).join('\r\n') + '\r\n';
}
function exportText() { return JSON.stringify({ app: 'programme-sport-2027', version: 1, exportedAt: new Date().toISOString(), docs }, null, 1); }
function importText(txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return 'Ce fichier n\'est pas une sauvegarde lisible.'; }
  if (!o || o.app !== 'programme-sport-2027' || !o.docs || typeof o.docs !== 'object') return 'Ce fichier n\'est pas une sauvegarde de cette appli.';
  let n = 0;
  for (const id in o.docs) { if (!/^(cfg|d-\d{4}-\d\d-\d\d|w-\d{4}-\d\d-\d\d)$/.test(id)) continue; const r = o.docs[id]; if (!r || typeof r !== 'object') continue; if (!docs[id] || (r.t || 0) > (docs[id].t || 0)) { docs[id] = r; n++; queue(id); } }
  memo = {}; persist(); render();
  return n ? n + ' élément(s) importé(s).' : 'Rien de nouveau : tes données étaient déjà à jour.';
}

// ================= Lots 2 à 7 : rappels, journée, jeu, progrès, apparence, sauvegarde =================
const APP_VER = '2026-12-18-lots';
const WHATS_NEW = [
  ['Rappels', 'De vraies notifications sur ton iPhone, même app fermée. Le message s\'adapte à ce que tu as déjà fait (Réglages > Notifications).'],
  ['Aujourd\'hui', 'Ta journée en frise, 3 anneaux à fermer, la pesée en 2 touches, l\'eau au verre et le mot du coach.'],
  ['Jeu', 'Course contre ton fantôme, boss avec barre de vie, 45 badges, des thèmes à débloquer et tes propres récompenses.'],
  ['Progrès', 'Date d\'arrivée à 58 kg au rythme réel, photos avant/après, victoires hors balance, figures de corde, arbre du genou.'],
  ['Motivation', 'Ton pourquoi, ton contrat signé du doigt, une lettre à ouvrir le 25 avril et le bouton « Pas envie aujourd\'hui ? ».'],
  ['Sauvegarde', 'En une touche, avec un rappel quand la dernière a plus d\'une semaine.'],
];
XPV.parf = 20;
const hm = m => Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : '');
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const realToday = () => K(new Date());
ICON.trophy = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';
ICON.ghost = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a8 8 0 0 0-8 8v12l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2L20 22V10a8 8 0 0 0-8-8zm-3 7.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>';
ICON.bolt = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>';
ICON.lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
ICON.bell = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>';

// ---------- Lot 2 : notifications ----------
// L'envoi est fait par un service planifié (dépôt GitHub, dossier push/). L'appli s'abonne, affiche un code
// à transmettre une fois, et recopie l'état de ta journée pour que le message s'adapte (voir sw.js).
const PUSH_PUB = 'BNze3-Fx_41tsRLaf0MTqHzZ2y_8X3aO6AlMTGsLtOc6W-B1QFBR7lfWqcYwYMNtAMaEZi8P9Kc8Gar0iGqSRDc';
const PUSH_KINDS = [['lev', 'Lever et pesée', '7 h 30'], ['am', 'Séance du matin', '9 h, puis 10 h au Maroc'], ['caf', 'Dernière caféine', '12 h 30'], ['col', 'Collation', '16 h, les jours à double séance'], ['pm', 'Séance du soir', '19 h, puis 17 h 30 au Maroc'], ['rout', 'Routine du soir', '22 h 15'], ['bilan', 'Bilan et sauvegarde', 'le dimanche à 10 h']];
const PS = { st: '', code: '', last: null };
const pushOk = () => !HOSTED && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64u = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function u8(b) { const p = '='.repeat((4 - b.length % 4) % 4), r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); }
function pushCode(sub) { const j = sub.toJSON(); return 'S27-' + b64u(JSON.stringify({ e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth, o: (cfg().push || {}).off || [] })); }
const etatUrl = n => new URL('./' + n, document.baseURI).href;
async function pushRefresh(re) {
  if (!pushOk()) PS.st = 'na';
  else if (Notification.permission === 'denied') PS.st = 'denied';
  else {
    try {
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('sw')), 4000))]);
      const sub = await Promise.race([reg.pushManager.getSubscription(), new Promise((_, rej) => setTimeout(() => rej(new Error('sub')), 6000))]);
      PS.st = sub && Notification.permission === 'granted' ? 'on' : 'off'; PS.code = sub ? pushCode(sub) : '';
    } catch (e) { PS.st = 'off'; }
  }
  try { if ('caches' in window) { const c = await caches.open('sport27-etat'), r = await c.match(etatUrl('push-last.json')); PS.last = r ? await r.json() : null; } } catch (e) { }
  if (re !== false) softRender();
}
function pushState() {
  const s = today(), d = day(s), p = inProg(s) ? planDay(s) : { am: null, pm: null }, c = cfg(), h = d.hab || {};
  const sl = (k, x) => x && SES[x.c] && !SES[x.c].opt && x.c !== 'TRV' ? { n: SES[x.c].n, h: routHour(s, k), done: DONE(slotStatus(s, k, x)) } : null;
  const am = sl('am', p.am), pm = sl('pm', p.pm), bmon = dow(s) === 6 && s >= addD(PROG_START, 6) ? monday(s) : null, bdone = !!(bmon && wk(bmon).bilan);
  const todo = (d.w == null ? 1 : 0) + (am && !am.done ? 1 : 0) + (pm && !pm.done ? 1 : 0) + (h.rout || !inProg(s) ? 0 : 1) + (bmon && !bdone ? 1 : 0);
  return { v: 1, d: s, at: Date.now(), wake: fWake(c.wake), w: d.w != null, am, pm, hab: { rout: !!h.rout, caf: !!h.caf, lev: !!h.lev }, bdone, saveOld: saveAge() >= 6, streak: streakCalc().cur, todo, done: todo === 0 };
}
let pushT = 0;
function syncPush() {
  clearTimeout(pushT);
  pushT = setTimeout(async () => {
    try {
      const st = pushState();
      if (!HOSTED && 'caches' in window) { const c = await caches.open('sport27-etat'); await c.put(etatUrl('etat.json'), new Response(JSON.stringify(st), { headers: { 'content-type': 'application/json' } })); }
      if (STANDALONE && navigator.setAppBadge && 'Notification' in window && Notification.permission === 'granted') { if (st.todo) await navigator.setAppBadge(st.todo); else await navigator.clearAppBadge(); }
    } catch (e) { }
  }, 400);
}
function notifCard() {
  const c = cfg(), off = (c.push || {}).off || [];
  let h = '<div class="card" id="notif"><h3>Notifications</h3>';
  if (HOSTED) return h + '<p class="mute">Elles marchent seulement dans l\'app installée sur ton iPhone (dadoumss.github.io/sport27).</p></div>';
  if (IOS && !STANDALONE) return h + '<p class="mute">Ouvre l\'app depuis son icône, sur l\'écran d\'accueil : c\'est là que les notifications s\'activent.</p></div>';
  if (PS.st === 'na') return h + '<p class="mute">Ce navigateur ne gère pas les notifications.</p></div>';
  if (PS.st === 'denied') return h + '<p>Les notifications sont refusées pour cette app.</p><p class="mute">Pour les autoriser : Réglages de l\'iPhone > Notifications > Sport 27.</p></div>';
  if (PS.st !== 'on') return h + '<p class="mute">De vrais rappels sur ton iPhone, même app fermée : lever, séances, dernière caféine, collation, routine du soir et bilan. Le message s\'adapte à ce que tu as déjà fait, et une pastille sur l\'icône compte ce qui reste à faire.</p><button class="btn mt" data-a="notifon">Activer les notifications</button></div>';
  const sent = c.push && c.push.shared === PS.code;
  h += '<p class="ok"><b>Activées sur ce téléphone.</b></p><div class="lbl">Les rappels (touche pour couper ou rallumer)</div>' + PUSH_KINDS.map(([k, n, w]) => '<button class="hab' + (off.includes(k) ? '' : ' on') + '" data-a="notifk" data-k="' + k + '"><span class="ck"></span><span class="tx"><b>' + esc(n) + '</b><small class="mute">' + esc(w) + '</small></span></button>').join('');
  h += '<div class="lbl">Ton code d\'activation</div><div class="code">' + esc(PS.code.slice(0, 34)) + '…</div><p class="' + (sent ? 'mute' : 'wa') + '" style="font-size:14px">' + (sent ? 'Code copié. Colle-le sur ton Mac quand le script de mise en route le demande.' : 'Copie ce code, puis colle-le sur ton Mac quand le script de mise en route le demande (une seule fois). Si tu coupes ou rallumes un rappel, le code change : relance le script.') + '</p><div class="grid2"><button class="btn2 cyan" data-a="notifcopy">Copier le code</button><button class="btn2" data-a="notifshare">Partager</button></div><button class="btn2 mt" data-a="notiftest">Tester l\'affichage</button>';
  h += '<p class="mute mt" style="font-size:14px">' + (PS.last ? 'Dernier rappel reçu : ' + esc(new Date(PS.last.at).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + ' (« ' + esc(PS.last.t || '') + ' »).' : 'Aucun rappel reçu pour l\'instant.') + ' Un rappel peut arriver avec quelques minutes de retard.</p>';
  return h + '</div>';
}
function notifPrompt() {
  if (HOSTED || !STANDALONE || !pushOk()) return '';
  const c = cfg();
  if (PS.st === 'on' && !(c.push && c.push.shared)) return '<div class="card info"><h3>Dernière étape des rappels</h3><p class="mute">Copie ton code d\'activation, puis colle-le sur ton Mac quand le script de mise en route le demande.</p><button class="btn2 cyan mt" data-a="notifcopy">Copier le code</button></div>';
  if (PS.st !== 'off' || Notification.permission !== 'default' || (c.pushLater && today() < c.pushLater)) return '';
  return '<div class="card info"><h3>Active tes rappels</h3><p class="mute">Ton iPhone sonnera aux bons moments : lever, séance, routine du soir. Le message s\'adapte à ce que tu as déjà fait.</p><button class="btn2 cyan mt" data-a="notifon">Activer les notifications</button><button class="lnk center" style="width:100%" data-a="notiflater">Plus tard</button></div>';
}

// ---------- Lot 3 : ta journée en un coup d'œil ----------
function lastW(s) { for (let i = 1; i <= 21; i++) { const w = day(addD(s, -i)).w; if (w) return { w, s: addD(s, -i) }; } return null; }
function dayItems(s) {
  const d = day(s), h = d.hab || {}, p = inProg(s) ? planDay(s) : { am: null, pm: null }, c = cfg(), pre = s < MAROC, out = [];
  const [wh, wm] = (c.wake || '07:30').split(':').map(Number);
  const ses = (sl, x) => x && SES[x.c] && x.c !== 'TRV' ? { k: sl, m: sl === 'am' ? (pre ? 540 : 600) : (pre ? 1140 : 1050), n: SES[x.c].n, opt: !!SES[x.c].opt, done: DONE(slotStatus(s, sl, x)), act: 'start', sl } : null;
  out.push({ k: 'lev', m: wh * 60 + wm, n: 'Lever, pesée, lumière', done: d.w != null && !!h.lum, act: 'rout', r: 'matin' });
  const a = ses('am', p.am), pm = ses('pm', p.pm);
  if (a) out.push(a);
  if (dow(s) === 6 && s >= addD(PROG_START, 6)) out.push({ k: 'bil', m: 600, n: 'Bilan du dimanche', done: !!wk(monday(s)).bilan, act: 'tab', t: 'bilan' });
  out.push({ k: 'caf', m: 750, n: 'Dernière caféine', sub: 'touche si c\'est bon', done: !!h.caf, act: 'hab', h: 'caf' });
  if (a && pm && !a.opt && !pm.opt) out.push({ k: 'col', m: 960, n: 'Collation', sub: '« muscle » + fruit', act: null });
  if (pm) out.push(pm);
  out.push({ k: 'rout', m: 1335, n: 'Routine du soir', done: !!h.rout, act: 'rout', r: 'soir' });
  out.push({ k: 'lit', m: 1380, n: 'Au lit, quand le sommeil vient', act: null });
  return out.sort((x, y) => x.m - y.m);
}
function timelineHtml(s) {
  const it = dayItems(s), isT = s === today(), now = nowMin();
  let focus = -1; if (isT) it.forEach((x, i) => { if (focus < 0 && x.act && !x.done && x.m + 90 >= now) focus = i; });
  return '<div class="tl mt">' + it.map((x, i) => {
    const st = x.done ? 'done' : !isT ? '' : i === focus ? 'now' : x.m < now ? 'past' : '';
    return '<button class="tli ' + st + '"' + (x.act ? ' data-a="tl" data-i="' + i + '"' : ' disabled') + '><span class="tt">' + hm(x.m) + '</span><span class="dot"></span><span class="tn">' + esc(x.n) + (x.sub && !x.done ? '<small> · ' + esc(x.sub) + '</small>' : '') + '</span>' + (x.done ? '<span class="ok tk">✓</span>' : st === 'now' && x.act ? ICON.r : '') + '</button>';
  }).join('') + '</div>';
}
function ringsOf(s) {
  const d = day(s), h = d.hab || {}, p = inProg(s) ? planDay(s) : { am: null, pm: null };
  const sl = ['am', 'pm'].map(k => p[k] && SES[p[k].c] && !SES[p[k].c].opt ? DONE(slotStatus(s, k, p[k])) : null).filter(x => x !== null);
  const pas = Math.min(1, (h.pas || 0) / stepGoal(s));
  const move = sl.length ? sl.filter(Boolean).length / sl.length * 0.7 + pas * 0.3 : (dow(s) === 6 ? (h.rep ? 0.7 : 0) + pas * 0.3 : pas);
  const rec = [h.lev, h.rout || d.mobDone, d.sl != null].filter(Boolean).length / 3;
  const eau = Math.min(1, Math.max(h.eau ? 1 : 0, (d.eau || 0) / 10));
  const fuel = ((h.ass ? 1 : 0) + eau + (h.caf ? 1 : 0)) / 3;
  return { move, rec, fuel, perfect: move > 0.999 && rec > 0.999 && fuel > 0.999 };
}
function ringsSvg(r, big) {
  const R = [[44, r.move, 'var(--lime)'], [34, r.rec, 'var(--cyan)'], [24, r.fuel, 'var(--orange)']];
  return '<svg viewBox="0 0 100 100" class="rings' + (big ? ' big' : '') + '" aria-hidden="true">' + R.map(([rr, v, col]) => { const C = 2 * Math.PI * rr; return '<circle cx="50" cy="50" r="' + rr + '" stroke="' + col + '" opacity=".16"/><circle class="rg" cx="50" cy="50" r="' + rr + '" stroke="' + col + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - Math.min(1, v))).toFixed(1) + '" style="--c:' + C.toFixed(1) + '"/>'; }).join('') + '</svg>';
}
function eveningLine(s) {
  if (s !== today()) return '';
  const n = nowMin(), rout = !!(day(s).hab || {}).rout;
  if (n >= 1080 && n < 1335 && !rout) return '<p class="eve mt">Routine du soir dans <b>' + hm(1335 - n).replace(' h', ' h').replace(/^0 h /, '') + (1335 - n < 60 ? ' min' : '') + '</b> · au lit vers 23 h</p>';
  if (n >= 1335 && n < 1440 && !rout) return '<p class="eve mt"><b>C\'est l\'heure de la routine du soir.</b> Écrans coupés à 22 h 30.</p>';
  return '';
}
function dayCard(s) {
  const r = ringsOf(s);
  return '<div class="card"><div class="row sp"><h3>Ta journée</h3>' + (r.perfect ? '<span class="tag l">Journée parfaite · +' + XPV.parf + ' XP</span>' : '<span class="mute" style="font-size:14px">ferme les 3 anneaux</span>') + '</div><div class="rw mt">' + ringsSvg(r) + '<div class="rl">' + [['Bouger', r.move, 'l', 'séance et pas'], ['Récupérer', r.rec, 'c', 'lever, routine, note de nuit'], ['Carburant', r.fuel, 'o', 'assiette, eau, caféine']].map(([n, v, cl, w]) => '<div><b class="rc ' + cl + '">' + n + ' <span class="num">' + Math.round(v * 100) + ' %</span></b><small class="mute">' + w + '</small></div>').join('') + '</div></div>' + eveningLine(s) + timelineHtml(s) + '</div>';
}
function coachLine(s) {
  const d = day(s), p = inProg(s) ? planDay(s) : {}, sk = streakCalc(), n = diffD(PROG_START, s), bn = { 4: 1, 8: 2, 12: 3, 15: 4 }[weekNo(s)];
  if (s < PROG_START) return 'J-' + diffD(s, PROG_START) + ' : pèse-toi chaque matin, et prépare ta tenue et ta kettlebell pour lundi 9 h.';
  if (s === PROG_START) return 'Jour 1. Le seul objectif d\'aujourd\'hui : faire la séance, même imparfaite.';
  if (d.sl != null && d.sl <= 4) return 'Nuit difficile : le check choisira une version plus légère. On n\'annule pas, on adapte.';
  if (p.am && (p.am.boss || p.am.ropeTest)) return 'Jour de tests : vise ton meilleur, pas la perfection. Le boss se bat contre ton toi d\'avant.';
  if (p.am && p.am.knee) return 'Test du genou aujourd\'hui : échauffe-toi bien, et sois honnête sur les sensations.';
  if (inProg(s) && prevMissed(s) && p.am) return 'La dernière séance n\'a pas eu lieu ? Aujourd\'hui compte double : même 10 minutes, et la série repart.';
  if (inProg(s) && !p.am && !p.pm) return 'Repos complet : il fait partie du programme. Marche, bilan, et c\'est tout.';
  if (sk.cur >= 7 && sk.cur % 7 === 0) return sk.cur + ' séances d\'affilée. C\'est exactement comme ça qu\'on arrive au 25 avril.';
  if (bn) return 'Semaine de boss : chaque séance lui retire des points de vie.';
  const a = avg7(s), a10 = avg7(addD(s, -10));
  if (n > 21 && a != null && a10 != null && a >= a10 - 0.1) return 'La balance stagne ? C\'est normal par moments. Regarde ta taille et tes photos, garde le cap : elle finit par suivre.';
  const L0 = ['Commence. Les 5 premières minutes sont les plus dures, la suite vient toute seule.', 'Pas besoin d\'envie, juste de commencer : la motivation suit l\'action.', 'Ton seul adversaire : toi, la semaine dernière.', 'Une séance moyenne faite vaut mieux qu\'une séance parfaite ratée.', 'Dors, bouge un peu chaque jour, mange simple : c\'est tout le secret.', 'Chaque séance faite te rapproche du toi du 25 avril.', 'Le 25 avril arrivera de toute façon. Autant y arriver fier.', 'Jamais deux ratés de suite : c\'est la seule règle qui compte vraiment.'];
  return L0[((n % L0.length) + L0.length) % L0.length];
}
function coachCard(s) {
  const c = cfg();
  return '<div class="coach"><span class="cav">' + ICON.bolt + '</span><div class="grow"><p>' + esc(coachLine(s)) + '</p>' + (c.why ? '<button class="why" data-a="whyopen">Ton pourquoi : « ' + esc(c.why.length > 64 ? c.why.slice(0, 62) + '…' : c.why) + ' »</button>' : '<button class="why" data-a="whyopen">Écris ton pourquoi : il te servira les jours sans envie ›</button>') + '</div></div>';
}
function engageCard(s) {
  const pb = wk(addD(monday(s), -7)).bilan;
  return pb && pb.ift ? '<div class="card info"><div class="lbl" style="margin-top:0">Ton engagement de la semaine</div><p><b>« ' + esc(pb.ift) + ' »</b></p></div>' : '';
}
function saveAge() { const c = cfg(); if (c.lastExport) return Math.max(0, diffD(c.lastExport.slice(0, 10), today())); return Math.max(0, diffD(PROG_START, today())); }
function saveLine() { const c = cfg(), n = saveAge(); return c.lastExport ? 'Dernière sauvegarde : ' + (n === 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : 'il y a ' + n + ' jours') + '.' : 'Aucune sauvegarde pour l\'instant.'; }
function saveCard(s) {
  if (HOSTED || s < addD(PROG_START, 7) || saveAge() < 8) return '';
  return '<div class="card warn"><h3>Sauvegarde</h3><p class="mute">' + esc(saveLine()) + ' Tes données ne vivent que sur ce téléphone : une copie dans Fichiers ou iCloud Drive les protège.</p><button class="btn2 mt" data-a="backup">Sauvegarder maintenant</button></div>';
}

// ---------- Lot 4 : le jeu ----------
const BADGES = [
  ['Régularité', 'first', 'Premier pas', 'Ta première séance faite', o => o.ses >= 1],
  ['Régularité', 's7', '7 séances', 'Une semaine de travail', o => o.ses >= 7],
  ['Régularité', 's14', '14 séances', 'Deux semaines de travail', o => o.ses >= 14],
  ['Régularité', 's30', '30 séances', 'L\'habitude est là', o => o.ses >= 30],
  ['Régularité', 's60', '60 séances', 'Plus rien ne t\'arrête', o => o.ses >= 60],
  ['Régularité', 's100', '100 séances', 'Machine', o => o.ses >= 100],
  ['Régularité', 'sk7', 'Série de 7', '7 séances d\'affilée sans raté', o => o.best >= 7],
  ['Régularité', 'sk21', 'Série de 21', '21 séances d\'affilée', o => o.best >= 21],
  ['Régularité', 'sk50', 'Série de 50', '50 séances d\'affilée', o => o.best >= 50],
  ['Régularité', 'back', 'Retour gagnant', 'Une séance faite juste après un raté', o => o.back >= 1],
  ['Régularité', 'm10', 'Le minimum qui compte', 'Une version 10 minutes plutôt que rien', o => o.m10 >= 1],
  ['Régularité', 'wk', 'Semaine complète', 'Toutes les séances prévues d\'une semaine', o => o.weekAll >= 1],
  ['Régularité', 'wk4', '4 semaines complètes', 'Quatre semaines sans trou', o => o.weekAll >= 4],
  ['Corde', 'r1', 'Première corde', 'Tes premières minutes de corde', o => o.rope > 0],
  ['Corde', 'r60', '1 h de corde', 'Au total', o => o.rope >= 3600],
  ['Corde', 'r300', '5 h de corde', 'Au total', o => o.rope >= 18000],
  ['Corde', 'r600', '10 h de corde', 'Au total', o => o.rope >= 36000],
  ['Corde', 'u5', '5 min sans pause', 'Au test de corde', o => o.unb >= 300],
  ['Corde', 'u10', '10 min sans pause', 'Au test de corde', o => o.unb >= 600],
  ['Corde', 'u20', '20 min sans pause', 'Au test de corde', o => o.unb >= 1200],
  ['Corde', 'u30', '30 min : boss final', 'Les 30 minutes du 23 avril', o => o.r30],
  ['Genou', 'k1', 'Premier test du genou', 'Ta référence est posée', o => o.k >= 1],
  ['Genou', 'kg', 'Feu vert', 'Moins de 10 % d\'écart entre les jambes', o => o.kg],
  ['Genou', 'kp1', 'Pivots lents', 'Étape 1 débloquée', o => o.stage >= 1],
  ['Genou', 'kp2', 'Pivots rapides', 'Étape 2 débloquée', o => o.stage >= 2],
  ['Genou', 'kp3', 'Retour au jeu', 'Étape 3 débloquée', o => o.stage >= 3],
  ['Genou', 'kp4', 'Matchs complets', 'Étape 4 débloquée', o => o.stage >= 4],
  ['Récupération', 'mob1', 'Souple', 'Première mobilité guidée', o => o.mob >= 1],
  ['Récupération', 'mob30', '30 mobilités', 'Hanches, chevilles, dos : merci', o => o.mob >= 30],
  ['Récupération', 'nuit7', 'Gardien du sommeil', '7 nuits protégées (lever, caféine, routine)', o => o.nuit >= 7],
  ['Récupération', 'nuit30', '30 nuits protégées', 'Le sommeil comme pilier', o => o.nuit >= 30],
  ['Récupération', 'lev14', 'Lève-tôt', '14 levers à heure fixe', o => o.lev >= 14],
  ['Récupération', 'eau7', 'Hydraté', '7 jours à 2,5 L d\'eau', o => o.eau >= 7],
  ['Récupération', 'pas10', 'Marcheur', '10 jours à l\'objectif de pas', o => o.pas >= 10],
  ['Récupération', 'parf', 'Journée parfaite', 'Les 3 anneaux fermés', o => o.parf >= 1],
  ['Récupération', 'parf7', '7 journées parfaites', 'Les 3 anneaux, 7 fois', o => o.parf >= 7],
  ['Bilans et boss', 'b1', 'Premier bilan', 'Le rendez-vous du dimanche', o => o.bil >= 1],
  ['Bilans et boss', 'b8', '8 bilans', 'La moitié du chemin', o => o.bil >= 8],
  ['Bilans et boss', 'boss1', 'Boss 1 battu', 'Phase 1 · Réveil', o => o.boss[0]],
  ['Bilans et boss', 'boss2', 'Boss 2 battu', 'Phase 2 · Accélération', o => o.boss[1]],
  ['Bilans et boss', 'boss3', 'Boss 3 battu', 'Phase 3 · Intensité', o => o.boss[2]],
  ['Bilans et boss', 'boss4', 'Boss final battu', 'Phase 4 · Sprint final', o => o.boss[3]],
  ['Secrets', 'x_rep', 'Le repos aussi', '4 dimanches de repos respectés', o => o.rep >= 4, 1],
  ['Secrets', 'x_dur', 'Increvable', 'Une séance faite après une nuit à 3/10 ou moins', o => o.dur >= 1, 1],
  ['Secrets', 'x_ph', 'Miroir', 'Ta première photo de progression', o => o.photos >= 1, 1],
  ['Secrets', 'x_vic', 'Ça se voit', '5 victoires hors balance', o => o.vic >= 5, 1],
].map(([g, id, n, d, t, sec]) => ({ g, id, n, d, t, sec: !!sec }));
function bctx() {
  return mem('bctx', () => {
    const t = today(), o = { ses: 0, m10: 0, rope: 0, mob: 0, nuit: 0, lev: 0, eau: 0, pas: 0, parf: 0, rep: 0, dur: 0, back: 0, vic: 0, weekAll: 0 };
    for (let s = PROG_START; s <= t && s <= PROG_END; s = addD(s, 1)) {
      const d = day(s), h = d.hab || {}, z = d.ses || {};
      ['am', 'pm'].forEach(sl => { const x = z[sl]; if (x && x.done) { o.ses++; if (x.v === 'min10') o.m10++; o.rope += x.rope || 0; if (d.sl != null && d.sl <= 3) o.dur++; } });
      if (z.am && z.am.done && prevMissed(s)) o.back++;
      if (d.mobDone) o.mob++; if (h.lev && h.caf && h.rout) o.nuit++; if (h.lev) o.lev++;
      if (habOn(s, 'eau')) o.eau++; if (habOn(s, 'pas')) o.pas++; if (ringsOf(s).perfect) o.parf++; if (dow(s) === 6 && h.rep) o.rep++;
      o.vic += (d.vic || []).length;
    }
    WEEKS.forEach(m => { if (addD(m, 6) <= t) { const c = challenges(m)[0]; if (c && c.done) o.weekAll++; } });
    const rt = allTests('rope'); o.unb = rt.reduce((m, x) => Math.max(m, x.sec || 0), 0); o.r30 = rt.some(x => x.boss);
    const kt = allTests('knee'); o.k = kt.length; o.kg = kt.some(x => x.max != null && x.max < 10); o.stage = kneeStage(t).stage;
    o.bil = WEEKS.filter(m => wk(m).bilan).length; o.boss = [1, 2, 3, 4].map(n => boss(n).beaten);
    o.best = streakCalc().best; o.photos = PH.list ? PH.list.length : 0;
    return o;
  });
}
function badgesOn() { return mem('bdg', () => { const o = bctx(); return BADGES.filter(b => { try { return !!b.t(o); } catch (e) { return false; } }).map(b => b.id); }); }
const THEMES = [['neon', 'Néon', 1], ['rose', 'Rose', 3], ['cyan', 'Glace', 6], ['or', 'Or « Légende »', 12]];
function themeOf() { const c = cfg(), lv = level(xpTotal()).n, t = THEMES.find(x => x[0] === c.theme); return t && lv >= t[2] ? t[0] : 'neon'; }
function bossHp(n) {
  const ph = PHASES.find(p => p.boss === n); let tot = 0, done = 0;
  for (let s = ph.from; s <= ph.to; s = addD(s, 1)) { const p = planDay(s); ['am', 'pm'].forEach(sl => { const x = p[sl]; if (!x || SES[x.c].opt) return; tot++; if (DONE(slotStatus(s, sl, x))) done++; }); }
  const b = boss(n), hp = Math.max(0, Math.round(100 - (tot ? done / tot * 50 : 0) - b.wins / 6 * 50));
  return { hp: b.beaten ? 0 : hp, done, tot, b, ph };
}
function rewardsHtml() {
  const c = cfg(), rw = c.rewards || [], n = bctx().ses;
  return '<h3 class="mt">Tes récompenses</h3><p class="mute" style="font-size:14px">Des vraies récompenses, liées à ta régularité (jamais au poids). Par exemple : 20 séances = un nouveau short de beach.</p>' + (rw.length ? rw.map((r, i) => '<div class="rwd' + (n >= r.k ? ' on' : '') + '"><div class="row sp"><b>' + esc(r.n) + '</b><span class="' + (n >= r.k ? 'ok' : 'mute') + '">' + (n >= r.k ? 'Débloquée !' : Math.min(n, r.k) + ' / ' + r.k + ' séances') + '</span></div><div class="bar mt"><i style="width:' + Math.min(100, n / r.k * 100) + '%"></i></div><button class="lnk sm" data-a="rwdel" data-i="' + i + '">Retirer</button></div>').join('') : '') + '<div class="fld mt"><label for="in-rw">Nouvelle récompense</label><input class="inp" id="in-rw" maxlength="60" placeholder="Ex. : un nouveau short de beach"></div><div class="seg">' + [10, 20, 30, 45, 60, 80].map(k => '<button data-a="rwadd" data-k="' + k + '">' + k + ' séances</button>').join('') + '</div>';
}
function trophSheet() {
  const x = xpTotal(), lv = level(x), on = badgesOn(), c = cfg(), th = themeOf();
  let h = '<div class="row sp"><h2 style="margin:0">Trophées</h2><span class="tag l">' + on.length + ' / ' + BADGES.length + '</span></div><p class="mute">Niveau ' + lv.n + ' · ' + esc(lv.rank) + ' · ' + fmtN(x) + ' XP</p>';
  h += '<h3 class="mt">Thèmes de couleur</h3><div class="seg mt">' + THEMES.map(([id, n, need]) => '<button data-a="theme" data-v="' + id + '" class="' + (th === id ? 'on' : '') + '"' + (lv.n < need ? ' disabled' : '') + '>' + (lv.n < need ? ICON.lock.replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"') + ' ' : '') + esc(n) + (lv.n < need ? ' · niv. ' + need : '') + '</button>').join('') + '</div>';
  h += rewardsHtml();
  let g0 = '';
  h += '<h3 class="mt">Badges</h3><p class="mute" style="font-size:14px">Touche un badge gagné pour l\'afficher comme titre sous ton rang.</p>';
  BADGES.forEach(b => {
    if (b.g !== g0) { if (g0) h += '</div>'; h += '<div class="lbl">' + esc(b.g) + '</div><div class="bdg">'; g0 = b.g; }
    const got = on.includes(b.id), hide = b.sec && !got;
    h += '<button class="bd' + (got ? ' on' : '') + (c.title === b.id ? ' sel' : '') + '"' + (got ? ' data-a="title" data-v="' + b.id + '"' : ' disabled') + '><span class="bi">' + (got ? ICON.trophy : hide ? '?' : ICON.lock) + '</span><b>' + esc(hide ? 'Badge secret' : b.n) + '</b><small>' + esc(hide ? 'À découvrir' : b.d) + '</small></button>';
  });
  return h + '</div><button class="btn mt" data-a="sheetclose">Fermer</button>';
}
function seasonSheet(x) {
  const ph = PHASES.find(p => p.id === x.id), i = PHASES.indexOf(ph), prev = PHASES[i - 1];
  let h = '<div class="season"><div class="kick">Nouvelle saison</div><h2 style="font-size:40px">' + esc(ph.n) + '</h2><p class="mute">' + esc(fDate(ph.from, true)) + ' → ' + esc(fDate(ph.to, true)) + '</p><p class="mt">' + esc(ph.goal) + '</p>';
  if (ph.boss) h += '<p class="mt"><b>Boss de fin de phase :</b> semaine du ' + esc(fDate(monday(ph.to), true)) + '. Tes séances lui retirent la moitié de ses points de vie, les épreuves de fin de phase font le reste.</p>';
  if (prev && prev.to < today()) {
    let dn = 0, pl = 0, xp = 0; for (let s = prev.from; s <= prev.to; s = addD(s, 1)) { xp += xpDay(s); const p = planDay(s); ['am', 'pm'].forEach(sl => { const z = p[sl]; if (!z || SES[z.c].opt) return; pl++; if (DONE(slotStatus(s, sl, z))) dn++; }); }
    h += '<div class="card mt" style="margin-bottom:0"><div class="lbl" style="margin-top:0">Ta saison précédente · ' + esc(prev.n) + '</div><div class="stat" style="margin-bottom:0"><div><b>' + dn + ' / ' + pl + '</b><span>séances</span></div><div><b>' + fmtN(xp) + '</b><span>XP gagnés</span></div><div><b>' + streakCalc().best + '</b><span>meilleure série à ce jour</span></div></div></div>';
  }
  return h + '<button class="btn mt" data-a="sheetclose">C\'est parti</button></div>';
}

// ---------- Lot 5 : des progrès qui motivent ----------
function projection(s) {
  const pts = []; for (let i = 0; i <= 21; i++) { const x = addD(s, -i), a = avg7(x); if (a != null && x >= PROG_START) pts.push([-i, a]); }
  if (pts.length < 14) return null;
  const n = pts.length, sx = pts.reduce((m, p) => m + p[0], 0), sy = pts.reduce((m, p) => m + p[1], 0), sxx = pts.reduce((m, p) => m + p[0] * p[0], 0), sxy = pts.reduce((m, p) => m + p[0] * p[1], 0);
  const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx), a = avg7(s);
  if (a <= TARGET) return { reached: 1 };
  if (!(slope < -0.01)) return { flat: 1 };
  const d = (a - TARGET) / -slope;
  return { wk: -slope * 7, date: addD(s, Math.round(d)), lo: addD(s, Math.round(d / 1.3)), hi: addD(s, Math.round(d / 0.75)) };
}
function projHtml(s) {
  const p = projection(s);
  if (!p) return '<p class="mute mt" style="font-size:14px">La date d\'arrivée à 58 kg apparaît après 3 semaines de pesées.</p>';
  if (p.reached) return '<p class="mt ok"><b>Ta moyenne est à 58 kg ou moins.</b> Objectif atteint.</p>';
  if (p.flat) return '<p class="mt" style="font-size:15px">Sur 3 semaines, ta moyenne est stable : pas de projection fiable. C\'est normal par moments. Regarde ta taille, et garde le cap.</p>';
  return '<p class="mt" style="font-size:15px">Au rythme des 3 dernières semaines (<b>−' + fmt(p.wk, 2) + ' kg par semaine</b>), tu atteins 58 kg vers le <b>' + esc(fDate(p.date, true)) + '</b> (entre le ' + esc(fShort(p.lo)) + ' et le ' + esc(fShort(p.hi)) + ').</p><p class="mute" style="font-size:13px">Une projection, pas une promesse : la perte ralentit souvent vers la fin. Aucun point n\'est lié à cette vitesse.</p>';
}
function waistCard() {
  const c = cfg(), ms = (c.m0 ? [{ m: 'Départ', b: c.m0 }] : []).concat(WEEKS.filter(m => wk(m).bilan && wk(m).bilan.waist).map(m => ({ m, b: wk(m).bilan })));
  if (!ms.length) return '<div class="card"><h3>Tour de taille</h3><p class="mute mt">Le meilleur juge de la perte de gras, bien plus que la balance. Tu le mesures le 21 décembre, puis chaque dimanche dans le bilan.</p></div>';
  const f = ms[0].b, l = ms[ms.length - 1].b, dw = (l.waist || 0) - (f.waist || 0), dh = l.hips && f.hips ? l.hips - f.hips : null, one = ms.length < 2;
  return '<div class="card hot"><div class="row sp"><h3>Tour de taille</h3><span class="mute" style="font-size:14px">le meilleur juge</span></div><div class="stat mt" style="margin-bottom:0"><div><b>' + fmt(l.waist) + '<small style="font-size:15px"> cm</small></b><span>dernière mesure</span></div><div><b class="' + (!one && dw < 0 ? 'ok' : '') + '">' + (one ? '—' : (dw > 0 ? '+' : '') + fmt(dw)) + '</b><span>cm depuis le départ</span></div><div><b class="' + (!one && dh < 0 ? 'ok' : '') + '">' + (one || dh == null ? '—' : (dh > 0 ? '+' : '') + fmt(dh)) + '</b><span>cm de hanches</span></div></div></div>';
}
// Photos : dans la base de données du téléphone (IndexedDB), jamais envoyées ailleurs.
const PH = { list: null, urls: {}, side: 'f', cmp: 50, db: null };
function phDb() { return PH.db || (PH.db = new Promise((res, rej) => { const r = indexedDB.open('sport27-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); }
async function phTx(mode, fn) { const db = await phDb(); return new Promise((res, rej) => { const t = db.transaction('p', mode), q = fn(t.objectStore('p')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); }
async function phLoad() { try { PH.list = (await phTx('readonly', s => s.getAll())) || []; } catch (e) { PH.list = []; PH.err = 1; } memo = {}; softRender(); }
const phUrl = p => PH.urls[p.id] || (PH.urls[p.id] = URL.createObjectURL(p.blob));
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image illisible')); i.src = url; });
    const sc = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82)); if (!blob) throw new Error('compression impossible');
    return { blob, w: c.width, h: c.height };
  } finally { URL.revokeObjectURL(url); }
}
async function addPhoto(file, side) {
  try {
    const r = await shrink(file), s = today(), o = { id: s + '-' + side, date: s, side, blob: r.blob, w: r.w, h: r.h, at: Date.now() };
    await phTx('readwrite', st => st.put(o));
    if (PH.urls[o.id]) { URL.revokeObjectURL(PH.urls[o.id]); delete PH.urls[o.id]; }
    PH.list = (PH.list || []).filter(p => p.id !== o.id).concat([o]); PH.side = side; memo = {};
    toast('Photo enregistrée sur ce téléphone.'); render();
  } catch (e) { toast('Photo impossible : ' + (e && e.message || e)); }
}
function photoCard() {
  const all = PH.list;
  let h = '<div class="card"><div class="row sp"><h3>Photos de progression</h3><span class="mute" style="font-size:13px">sur ce téléphone</span></div>';
  if (all === null) return h + '<p class="mute mt">Chargement…</p></div>';
  const mine = all.filter(p => p.side === PH.side).sort((a, b) => a.date < b.date ? -1 : 1), last = all.reduce((m, p) => p.date > m ? p.date : m, ''), next = last ? addD(last, 14) : null;
  h += '<p class="mute mt" style="font-size:14px">De face et de profil, toutes les 2 semaines : même lumière, même tenue, même heure. ' + (!last ? 'Commence par tes photos de départ.' : next <= today() ? '<b class="wa">C\'est le moment d\'en prendre de nouvelles.</b>' : 'Prochaines photos : ' + esc(fDate(next, true)) + '.') + '</p>';
  h += '<div class="grid2 mt"><label class="btn2 cyan file">Photo de face<input type="file" accept="image/*" data-ph="f"></label><label class="btn2 cyan file">Photo de profil<input type="file" accept="image/*" data-ph="p"></label></div>';
  if (all.length) {
    h += '<div class="seg mt"><button data-a="phside" data-v="f" class="' + (PH.side === 'f' ? 'on' : '') + '">Face</button><button data-a="phside" data-v="p" class="' + (PH.side === 'p' ? 'on' : '') + '">Profil</button></div>';
    if (mine.length >= 2) { const a = mine[0], b = mine[mine.length - 1]; h += '<div class="cmpph mt"><img src="' + phUrl(a) + '" alt="Photo du ' + esc(fShort(a.date)) + '"><div class="top" id="phtop" style="clip-path:inset(0 0 0 ' + PH.cmp + '%)"><img src="' + phUrl(b) + '" alt="Photo du ' + esc(fShort(b.date)) + '"></div><span class="l">' + esc(fShort(a.date)) + '</span><span class="r">' + esc(fShort(b.date)) + '</span></div><input type="range" class="rng" id="phrng" min="0" max="100" value="' + PH.cmp + '" aria-label="Glisse pour comparer avant et après">'; }
    else if (mine.length === 1) h += '<p class="mute mt" style="font-size:14px">La comparaison avant/après apparaît dès ta 2e photo ' + (PH.side === 'f' ? 'de face' : 'de profil') + '.</p>';
    h += '<div class="phs mt">' + mine.map(p => '<button data-a="phopen" data-id="' + p.id + '"><img src="' + phUrl(p) + '" alt="Photo du ' + esc(fShort(p.date)) + '"><span>' + esc(fShort(p.date)) + '</span></button>').join('') + '</div><button class="lnk" data-a="phsave">Enregistrer toutes mes photos dans Photos</button>';
  }
  if (PH.err) h += '<p class="wa mt" style="font-size:14px">Le stockage des photos n\'est pas disponible dans ce navigateur.</p>';
  return h + '</div>';
}
const VIC = ['Ceinture un cran plus serrée', 'Un vêtement plus large', 'Escaliers sans souffler', 'Plus d\'énergie', 'Mieux dormi', 'Moins de grignotage', 'Genou plus solide', 'Un compliment reçu', 'Plus souple'];
function vicCard() {
  const all = []; for (const id in docs) if (id.startsWith('d-') && docs[id].vic) docs[id].vic.forEach(v => all.push([id.slice(2), v]));
  all.sort((a, b) => a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0);
  return '<div class="card"><div class="row sp"><h3>Victoires hors balance</h3><b class="ok num" style="font-size:24px">' + all.length + '</b></div><p class="mute" style="font-size:14px">Ce que la balance ne montre pas. Touche pour noter une victoire d\'aujourd\'hui.</p><div class="pills">' + VIC.map(v => '<button class="pill" data-a="vic" data-v="' + esc(v) + '">+ ' + esc(v) + '</button>').join('') + '</div><div class="row mt"><input class="inp" id="in-vic" maxlength="80" placeholder="Autre victoire…" aria-label="Autre victoire"><button class="btn2" style="width:auto;flex:none" data-a="vic">Ajouter</button></div>' + (all.length ? '<ul class="l mt">' + all.slice(0, 6).map(([d, v]) => '<li>' + esc(v) + ' <span class="mute">· ' + esc(fShort(d)) + '</span></li>').join('') + '</ul>' + (all.length > 6 ? '<p class="mute">… et ' + (all.length - 6) + ' de plus.</p>' : '') : '') + '</div>';
}
const FIGS = [['base', 'Saut de base, pieds joints', null, ''], ['alt', 'Pas alternés (jogging)', null, ''], ['boxer', 'Pas de boxeur', '2027-01-11', 'à partir de la phase 1'], ['knees', 'Montées de genoux', '2027-02-08', 'à partir de la phase 2'], ['side', 'Sauts latéraux (ski)', 'k1', 'après le test 1 du genou (pivots lents)'], ['cross', 'Croisés (bras croisés)', '2027-03-08', 'à partir de la phase 3'], ['du', 'Double sauts', 'k2', 'phase 3 et test du genou des pivots rapides réussi']];
function figOpen(f, t) { const g = f[2]; if (!g) return true; if (g === 'k1') return kneeStage(t).stage >= 1; if (g === 'k2') return kneeStage(t).stage >= 2 && t >= '2027-03-08'; return t >= g; }
function figsHtml() {
  const t = today(), got = cfg().figs || {};
  return '<div class="lbl">Figures à débloquer</div>' + FIGS.map(f => { const op = figOpen(f, t), g = got[f[0]]; return '<div class="fig' + (g ? ' on' : op ? '' : ' off') + '"><span class="fi">' + (g ? '✓' : op ? '' : ICON.lock) + '</span><span class="tx"><b>' + esc(f[1]) + '</b><small class="mute">' + (g ? 'acquise le ' + esc(fShort(g)) : op ? 'débloquée : essaie-la en fin de séance, 3 × 20 s' : esc(f[3])) + '</small></span>' + (op && !g ? '<button class="btn2" style="width:auto;flex:none;min-height:40px" data-a="fig" data-k="' + f[0] + '">Je l\'ai</button>' : '') + '</div>'; }).join('');
}
function ropeTotals() { let sec = 0; for (const k in docs) { if (!k.startsWith('d-')) continue; const z = docs[k].ses || {}; ['am', 'pm'].forEach(sl => { if (z[sl] && z[sl].rope) sec += z[sl].rope; }); } const u = allTests('rope').reduce((m, x) => Math.max(m, x.sec || 0), 0); return { sec, u }; }
function kneeTree(t) {
  const st = kneeStage(t).stage, res = allTests('knee');
  const steps = [[0, 'Sans pivot', 'Force, réceptions, sauts en ligne droite', null], [1, 'Pivots lents', 'Déplacements latéraux lents, échanges à deux', 'k1'], [2, 'Pivots rapides', 'Déplacements rapides prévus, attaques en exercice', 'km'], [3, 'Pivots en jeu', '2 contre 2 sur demi-terrain, puis 1 à 2 sets', 'k2'], [4, 'Matchs complets', 'Volley et beach-volley sans restriction', 'k3']];
  return '<div class="tree mt">' + steps.map(([n, nm, d, tid]) => { const kt = tid && KNEE_TESTS.find(k => k.id === tid), on = st >= n, cur = st + 1 === n, fail = tid ? res.filter(r => r.id === tid && !r.pass).length : 0; return '<div class="node' + (on ? ' on' : cur ? ' cur' : '') + '"><span class="nd">' + (on ? '✓' : n) + '</span><div class="grow"><b>' + esc(nm) + '</b><small class="mute">' + esc(d) + (kt && !on ? ' · ' + esc(kt.n) + ', le ' + esc(fShort(kt.date)) + ' au plus tôt' + (fail ? ' (à repasser 2 semaines après)' : '') : '') + '</small></div></div>'; }).join('') + '</div>';
}
function insights() {
  const t = today(), days = []; for (let s = PROG_START; s < t && s <= PROG_END; s = addD(s, 1)) days.push(s);
  if (days.length < 14) return null;
  const out = [];
  const g = [0, 0], b = [0, 0];
  days.forEach(s => { const d = day(s), z = d.ses && d.ses.am; if (d.sl == null || !z || !z.done) return; const full = z.v === 'full', x = d.sl >= 7 ? g : b; x[1]++; if (full) x[0]++; });
  if (g[1] >= 4 && b[1] >= 3) out.push('Les jours où ta nuit vaut 7/10 ou plus, tu fais la version complète ' + g[0] + ' fois sur ' + g[1] + ', contre ' + b[0] + ' sur ' + b[1] + ' après une nuit moyenne. Ton sommeil, c\'est ta séance d\'avant.');
  const miss = [0, 0, 0, 0, 0, 0, 0], plan = [0, 0, 0, 0, 0, 0, 0];
  days.forEach(s => { const p = planDay(s); if (!p.am || SES[p.am.c].opt) return; const st = slotStatus(s, 'am', p.am); plan[dow(s)]++; if (st === 'miss' || st === 'joker') miss[dow(s)]++; });
  const wi = miss.indexOf(Math.max(...miss)); if (miss[wi] >= 2) out.push('Le ' + JOURS[wi] + ' est ton point faible : ' + miss[wi] + ' séances ratées sur ' + plan[wi] + '. Prépare ce jour-là dès la veille (tenue, horaire), ou décide d\'avance de faire la version 10 min.');
  const r1 = [0, 0], r0 = [0, 0]; days.forEach(s => { const n = day(addD(s, 1)).sl; if (n == null) return; const x = (day(s).hab || {}).rout ? r1 : r0; x[0] += n; x[1]++; });
  if (r1[1] >= 4 && r0[1] >= 3) { const a = r1[0] / r1[1], c = r0[0] / r0[1]; if (Math.abs(a - c) >= 0.5) out.push('Après une routine du soir, ta nuit vaut en moyenne ' + fmt(a) + '/10, contre ' + fmt(c) + '/10 sans. ' + (a > c ? 'Elle marche pour toi : garde-la.' : 'Pour l\'instant elle change peu de choses : garde surtout le lever fixe.')); }
  const nm = {}; habList(t).forEach(h => nm[h.id] = h.n);
  const rate = ['lev', 'lum', 'ass', 'pas', 'eau', 'caf', 'rout'].map(id => [id, days.filter(s => habOn(s, id)).length / days.length]).sort((x, y) => x[1] - y[1]);
  const lo = rate[0], hi = rate[rate.length - 1];
  const lc = x => /^[A-Z][a-zà-ÿ]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x;
  if (hi[1] > lo[1]) out.push('Ton habitude la plus solide : ' + lc(nm[hi[0]]) + ' (' + Math.round(hi[1] * 100) + ' % des jours). La plus fragile : ' + lc(nm[lo[0]]) + ' (' + Math.round(lo[1] * 100) + ' %). C\'est elle qui rapporte le plus à travailler.');
  return out.slice(0, 3);
}
function insightCard() {
  const l = insights();
  return '<div class="card info"><h3>Ce qui marche pour toi</h3>' + (l && l.length ? '<ul class="l mt">' + l.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '<p class="mute mt">' + (l ? 'Pas encore de tendance nette : continue à noter tes nuits et tes habitudes.' : 'Reviens après 2 semaines : il faut un peu de données pour voir ce qui marche pour toi.') + '</p>') + '</div>';
}
function weekSummary(mon) {
  const end = addD(mon, 6), sc = sessCount(mon, end), a = avg7(end), xw = xpWeek(mon), xp = mon > PROG_START ? xpWeek(addD(mon, -7)) : null;
  let bd = null, bx = -1, rope = 0; const names = new Set(), nope = {};
  for (let i = 0; i < 7; i++) { const s = addD(mon, i), x = xpDay(s), d = day(s), z = d.ses || {}; if (x > bx) { bx = x; bd = s; } ['am', 'pm'].forEach(sl => { const q = z[sl]; if (q && q.done) { rope += q.rope || 0; Object.keys(q.sets || {}).forEach(n => names.add(n)); } }); (d.nope || []).forEach(r => nope[r.r] = (nope[r.r] || 0) + 1); }
  const recs = []; names.forEach(n => { const now = bestKg(n, mon, end), old = bestKg(n, '2026-12-01', addD(mon, -1)); if (old && now > old) recs.push(n + ' : ' + fmt(now, 1).replace(',0', '') + ' kg'); });
  let h = '<div class="card info"><h3>Ta semaine en bref</h3><div class="stat mt" style="margin-bottom:8px"><div><b>' + sc.done + ' / ' + sc.plan + '</b><span>séances</span></div><div><b>' + habCount(mon) + '</b><span>habitudes</span></div><div><b>' + fmtN(xw) + '</b><span>XP' + (xp != null ? ' (avant ' + fmtN(xp) + ')' : '') + '</span></div></div>';
  h += '<p>Moyenne de poids : <b>' + fmt(a) + ' kg</b>' + (rope ? ' · corde : <b>' + Math.round(rope / 60) + ' min</b>' : '') + '.</p>';
  h += '<p><b>Ton meilleur moment :</b> ' + (recs.length ? 'record battu, ' + esc(recs[0]) + '.' : bx > 0 ? esc(fDate(bd, true)) + ', ta meilleure journée (' + bx + ' XP).' : 'la semaine prochaine sera la bonne.') + '</p>';
  const nk = Object.keys(nope); if (nk.length) h += '<p class="mute" style="font-size:14px">« Pas envie » cette semaine : ' + esc(nk.map(k => k.toLowerCase() + (nope[k] > 1 ? ' ×' + nope[k] : '')).join(', ')) + '.</p>';
  return h + '</div>';
}
function ropeExtra() { const r = ropeTotals(), g = cfg().figs || {}; return '<div class="lbl">Au total</div><div class="stat" style="margin-bottom:0"><div><b>' + Math.round(r.sec / 60) + '</b><span>min de corde</span></div><div><b>' + (r.u ? fSec(r.u) : '—') + '</b><span>record sans pause</span></div><div><b>' + Object.keys(g).length + ' / ' + FIGS.length + '</b><span>figures</span></div></div>' + figsHtml(); }
function motivCard() { const c = cfg(); return '<div class="card"><h3>Motivation</h3><p class="mute">' + (c.why ? 'Ton pourquoi : « ' + esc(c.why) + ' »' : 'Pas encore de pourquoi.') + (c.sign ? ' Contrat signé le ' + esc(fDate(c.sign.date, true)) + '.' : '') + (c.letter ? ' Lettre au 25 avril scellée.' : '') + '</p><div class="grid2 mt"><button class="btn2" data-a="whyopen">Pourquoi, contrat, lettre</button><button class="btn2" data-a="trophees">Trophées et thèmes</button></div><button class="lnk" data-a="onbagain">Revoir l\'accueil</button></div>'; }
function letterCard(s) { const c = cfg(); return c.letter && s >= PROG_END ? '<div class="card hot"><h3>Ta lettre est ouverte</h3><p class="mute">Écrite le ' + esc(fDate(c.letter.date, true)) + ', pour le toi d\'aujourd\'hui.</p><button class="btn2 mt" data-a="whyopen">La lire</button></div>' : ''; }
const IFT = ['Si je rentre tard, alors je fais la version 10 min', 'Si j\'ai mal dormi, alors je fais la version allégée au lieu d\'annuler', 'Si j\'ai faim le soir, alors je prends un laitage vers 18 h 30', 'Si je n\'ai pas envie, alors je mets ma tenue et je fais juste l\'échauffement'];

// ---------- Lot 6 : pourquoi, contrat, lettre, « pas envie », accueil ----------
const WHY_IDEAS = ['Retrouver mon niveau d\'avant l\'opération', 'Rejouer au beach sans penser à mon genou', 'Me sentir bien dans mes vêtements', 'Être fier de moi le 25 avril'];
const CONTRAT = ['faire ma séance, même en version 10 minutes les mauvais jours ;', 'ne jamais rater deux fois de suite ;', 'protéger mon sommeil : lever fixe et routine du soir ;', 'respecter mon jour de repos et mon genou ;', 'juger mes progrès sur ma moyenne et ma taille, pas sur la balance du jour.'];
const NOPE = ['Fatigue', 'Pas le temps', 'Pas motivé', 'Une douleur', 'Stress', 'Autre chose'];
const NOPE_TIP = { 'Fatigue': 'Le check choisira une version allégée ou une récupération : on adapte, on n\'annule pas.', 'Pas le temps': 'La version 10 minutes suffit à protéger ta série.', 'Pas motivé': 'Mets ta tenue et fais juste l\'échauffement. Si après 5 minutes tu veux arrêter, tu arrêtes : c\'est permis.', 'Une douleur': 'Si c\'est le genou (gonflement, dérobement, forte douleur) : pas d\'impact, et consulte. Sinon, la version récupération.', 'Stress': 'Une séance modérée fait baisser le stress. Commence doucement, la suite viendra.', 'Autre chose': 'Note-le, on en reparle au bilan de dimanche.' };
function contratHtml(c) { return '<div class="contrat"><p>Du lundi 21 décembre au dimanche 25 avril, je m\'engage à :</p><ol>' + CONTRAT.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' + (c.sign ? '<img class="sig" src="' + c.sign.img + '" alt="Ta signature"><p class="mute" style="font-size:13px">Signé le ' + esc(fDate(c.sign.date, true)) + '.</p>' : '') + '</div>'; }
function onbSheet(x) {
  const c = cfg(), dots = '<div class="dots">' + [1, 2, 3].map(i => '<i class="' + (i === x.step ? 'on' : '') + '"></i>').join('') + '</div>';
  if (x.step === 1) return dots + '<div class="kick">Avant de commencer</div><h2 style="font-size:36px">Ton pourquoi</h2><p class="mute">Pourquoi tu fais tout ça ? Une ou deux phrases, avec tes mots. Les jours sans envie, l\'app te les rappellera.</p><textarea class="inp mt" id="onb-why" maxlength="240" placeholder="Je le fais pour…">' + esc(x.why || c.why || '') + '</textarea><div class="pills">' + WHY_IDEAS.map(w => '<button class="pill" data-a="onbidea" data-v="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div><button class="btn mt" data-a="onbnext">Suivant</button><button class="lnk center" style="width:100%" data-a="onbskip">Plus tard</button>';
  if (x.step === 2) { const n = (PH.list || []).filter(p => p.date === today()).length; return dots + '<div class="kick">Facultatif</div><h2 style="font-size:36px">Ta photo de départ</h2><p class="mute">De face et de profil. Elles restent sur ce téléphone, personne d\'autre ne les voit. Dans quelques semaines, tu seras content de les avoir.</p><div class="grid2 mt"><label class="btn2 cyan file">Photo de face<input type="file" accept="image/*" data-ph="f"></label><label class="btn2 cyan file">Photo de profil<input type="file" accept="image/*" data-ph="p"></label></div>' + (n ? '<p class="ok mt">' + plural(n, 'photo enregistrée', 'photos enregistrées') + '.</p>' : '') + '<button class="btn mt" data-a="onbnext">' + (n ? 'Suivant' : 'Passer cette étape') + '</button>'; }
  return dots + '<div class="kick">Dernière étape</div><h2 style="font-size:36px">Ton contrat</h2>' + contratHtml({}) + '<div class="lbl">Signe du doigt</div><canvas id="sig" class="sigpad" aria-label="Zone de signature"></canvas><div class="row sp"><button class="lnk" data-a="sigclear">Effacer</button><span class="mute" style="font-size:13px">' + esc(fDate(today(), true)) + '</span></div><button class="btn mt" data-a="onbsign">Je signe</button><button class="lnk center" style="width:100%" data-a="onbdone">Signer plus tard</button>';
}
function whySheet() {
  const c = cfg(), t = today(), open = t >= PROG_END;
  let h = '<h2>Ton pourquoi</h2><textarea class="inp" id="why-txt" maxlength="240" placeholder="Je le fais pour…">' + esc(c.why || '') + '</textarea><button class="btn2 mt" data-a="whysave">Enregistrer</button>';
  h += '<h3 class="mt">Ton contrat</h3>' + contratHtml(c) + (c.sign ? '' : '<button class="btn2 cyan mt" data-a="signnow">Signer mon contrat</button>');
  h += '<h3 class="mt">Lettre à ton toi du 25 avril</h3>';
  if (c.letter && !open) h += '<p class="mute">Écrite le ' + esc(fDate(c.letter.date, true)) + ' et scellée. Elle s\'ouvrira le dimanche 25 avril.</p>';
  else if (c.letter) h += '<div class="contrat"><p class="mute" style="font-size:13px">Écrite le ' + esc(fDate(c.letter.date, true)) + '</p><p style="white-space:pre-wrap">' + esc(c.letter.txt) + '</p></div>';
  else h += '<p class="mute">Écris au toi qui terminera le programme : ce que tu espères, ce que tu veux lui dire. Une fois scellée, elle ne s\'ouvre que le 25 avril.</p><textarea class="inp" id="let-txt" maxlength="2000" placeholder="Cher moi du 25 avril…"></textarea><button class="btn2 mt" data-a="letseal">Sceller la lettre</button>';
  return h + '<button class="lnk center" style="width:100%" data-a="sheetclose">Fermer</button>';
}
function nopeSheet(x) {
  const c = cfg();
  return '<h2>Pas envie aujourd\'hui ?</h2><p class="mute">C\'est normal, ça arrive à tout le monde. Rappelle-toi pourquoi tu fais ça :</p>' + (c.why ? '<blockquote class="whyq">« ' + esc(c.why) + ' »</blockquote>' : '<p><button class="lnk" data-a="whyopen">Écrire ton pourquoi</button></p>') + '<div class="lbl">Qu\'est-ce qui bloque ? (noté pour ton bilan)</div><div class="seg">' + NOPE.map(r => '<button data-a="noper" data-v="' + esc(r) + '" class="' + (x.r === r ? 'on' : '') + '">' + esc(r) + '</button>').join('') + '</div>' + (x.r ? '<p class="mt">' + esc(NOPE_TIP[x.r]) + '</p>' : '') + '<button class="btn mt" data-a="nope10">Faire juste la version 10 min</button><button class="btn2 mt" data-a="nopego">Finalement, je fais la séance</button><button class="lnk center" style="width:100%" data-a="sheetclose">Fermer</button>';
}
function newsSheet() { return '<div class="kick" style="color:var(--lime);font-family:var(--cond);font-weight:800;text-transform:uppercase;letter-spacing:.06em">Nouvelle version</div><h2>Quoi de neuf</h2>' + WHATS_NEW.map(([t, d]) => '<div class="news"><b>' + esc(t) + '</b><p class="mute">' + esc(d) + '</p></div>').join('') + '<p class="mute" style="font-size:14px">Tes données (jambe, poids, séances) sont conservées.</p><button class="btn mt" data-a="sheetclose">Découvrir</button>'; }
function photoSheet(x) {
  const p = (PH.list || []).find(q => q.id === x.id); if (!p) return '<p>Photo introuvable.</p><button class="btn2 mt" data-a="sheetclose">Fermer</button>';
  return '<span class="tag c">' + (p.side === 'f' ? 'Face' : 'Profil') + '</span><h2 style="margin-top:8px">' + esc(fDate(p.date, true)) + '</h2><img class="phbig" src="' + phUrl(p) + '" alt="Photo du ' + esc(fShort(p.date)) + '"><button class="btn2 mt" data-a="phshare" data-id="' + p.id + '">Enregistrer dans Photos ou partager</button><button class="btn2 pink mt" data-a="phdel" data-id="' + p.id + '">' + (x.confirm ? 'Confirmer : supprimer définitivement' : 'Supprimer') + '</button><button class="lnk center" style="width:100%" data-a="sheetclose">Fermer</button>';
}
const SHEETS = { onb: onbSheet, why: whySheet, nope: nopeSheet, news: newsSheet, troph: trophSheet, season: seasonSheet, photo: photoSheet };
let sigStrokes = 0;
function sigInit() {
  const cv = $('sig'); if (!cv || cv.dataset.ok) return; cv.dataset.ok = 1; sigStrokes = 0;
  const r = cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#c6ff33';
  let on = false, lx = 0, ly = 0; const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  cv.addEventListener('pointerdown', e => { on = true; [lx, ly] = pt(e); cv.setPointerCapture(e.pointerId); g.beginPath(); g.arc(lx, ly, 1.2, 0, 7); g.fillStyle = '#c6ff33'; g.fill(); sigStrokes++; e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if (!on) return; const [x, y] = pt(e); g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); lx = x; ly = y; e.preventDefault(); });
  const end = () => { on = false; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
function sigData() { const cv = $('sig'); if (!cv) return null; const w = 360, h = Math.round(cv.height / cv.width * w), o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d').drawImage(cv, 0, 0, w, h); return o.toDataURL('image/png'); }
function sfx(k) { if (!actx || cfg().snd === false) return; if (k === 'ok') beep(1175, 0.05); else chime(); }
function afterRender() {
  const de = document.documentElement, hr = new Date().getHours();
  de.dataset.acc = themeOf(); de.classList.toggle('soir', hr >= 21 || hr < 5);
  if (ui.tab !== ui.prevTab) { const a = $('app'); a.classList.remove('enter'); void a.offsetWidth; a.classList.add('enter'); clearTimeout(ui.enterT); ui.enterT = setTimeout(() => a.classList.remove('enter'), 1400); ui.prevTab = ui.tab; }
  syncPush();
  clearTimeout(ui.bdgT); ui.bdgT = setTimeout(() => { try { rewardsCheck(); badgeCheck(); } catch (e) { console.error(e); } }, 700);
}
function badgeCheck() {
  const c = cfg(), on = badgesOn(), lv = level(xpTotal()).n;
  if (!c.badges) { updCfg(x => { x.badges = on; x.lvSeen = lv; }); return; }
  const nw = on.filter(id => !c.badges.includes(id)), up = lv > (c.lvSeen || 1);
  if (!nw.length && !up) return;
  if ((L && !ui.liveHidden) || (ui.sheet && (ui.sheet.k === 'won' || ui.sheet.k === 'onb'))) return;
  updCfg(x => { x.badges = on; x.lvSeen = Math.max(lv, x.lvSeen || 1); });
  const b = nw.length ? BADGES.find(z => z.id === nw[0]) : null;
  setTimeout(() => { if (up) toast('Nouveau rang : ' + RANKS[lv - 1] + ' !' + (b ? ' Et le badge « ' + b.n + ' ».' : '')); else if (b) toast('Badge débloqué : « ' + b.n + ' »' + (nw.length > 1 ? ' (+' + (nw.length - 1) + ')' : '') + '. Retrouve-le dans tes trophées.'); burst(); sfx('lvl'); }, 350);
}
function rewardsCheck() {
  const c = cfg(), rw = c.rewards || [], n = bctx().ses, i = rw.findIndex(r => !r.ok && n >= r.k);
  if (i < 0) return;
  updCfg(x => { x.rewards[i].ok = today(); });
  setTimeout(() => toast('Récompense débloquée : « ' + rw[i].n + ' ». Offre-la-toi, tu l\'as gagnée.'), 900);
}
function startup() {
  if (ui.sheet || (L && !ui.liveHidden)) return;
  const c = cfg();
  if (!c.onb) { ui.sheet = { k: 'onb', step: 1, full: 1 }; renderSheet(); setTimeout(sigInit, 30); return; }
  if (c.ver !== APP_VER) { updCfg(x => x.ver = APP_VER); ui.sheet = { k: 'news' }; renderSheet(); return; }
  const ph = phaseOf(today()); if (ph && c.season !== ph.id) { updCfg(x => x.season = ph.id); ui.sheet = { k: 'season', id: ph.id }; renderSheet(); }
}

// ---------- Actions des lots ----------
async function shareFiles(files, title) { if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title }); return true; } return false; }
const ACT2 = {
  // notifications
  notifon: () => {
    audioInit(); if (!pushOk()) return;
    let pr; try { pr = Notification.requestPermission(); } catch (e) { pr = new Promise(r => Notification.requestPermission(r)); }
    Promise.resolve(pr).then(async perm => {
      if (perm !== 'granted') { toast('Notifications refusées.'); pushRefresh(); return; }
      toast('Activation en cours…');
      const wait = (p, ms, m) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(m)), ms))]);
      const reg = await wait(navigator.serviceWorker.ready, 8000, 'l\'app n\'est pas encore prête'); let sub = await wait(reg.pushManager.getSubscription(), 8000, 'le service de notifications ne répond pas');
      if (!sub) sub = await wait(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(PUSH_PUB) }), 20000, 'pas de réponse du service de notifications d\'Apple');
      updCfg(c => { c.push = Object.assign({ off: [] }, c.push || {}, { at: Date.now() }); });
      await pushRefresh(false); syncPush(); ui.set = true; render();
      setTimeout(() => { const n = $('notif'); if (n) n.scrollIntoView({ block: 'start' }); }, 60);
      toast('Notifications activées. Dernière étape : copier ton code.');
    }).catch(e => { ui.sheet = { k: 'msg', t: 'Activation impossible', lines: ['Raison : ' + (e && e.message || e) + '.', 'Vérifie ta connexion, puis réessaie. En attendant, tes rappels Google Agenda restent actifs.'] }; renderSheet(); pushRefresh(); });
  },
  notiflater: () => { updCfg(c => c.pushLater = addD(today(), 3)); render(); },
  notifk: d => { updCfg(c => { c.push = c.push || { off: [] }; const o = c.push.off || []; c.push.off = o.includes(d.k) ? o.filter(x => x !== d.k) : o.concat([d.k]); }); pushRefresh(); },
  notifcopy: async () => {
    if (!PS.code) await pushRefresh(false); if (!PS.code) { toast('Active d\'abord les notifications.'); return; }
    const code = PS.code;
    try { await navigator.clipboard.writeText(code); updCfg(c => { c.push = c.push || { off: [] }; c.push.shared = code; }); toast('Code copié : colle-le sur ton Mac quand le script le demande.'); render(); }
    catch (e) { ui.sheet = { k: 'msg', t: 'Ton code d\'activation', lines: ['Sélectionne-le et copie-le, puis colle-le sur ton Mac quand le script de mise en route le demande :', code] }; renderSheet(); }
  },
  notifshare: async () => { if (!PS.code) await pushRefresh(false); const code = PS.code; if (!code) return; try { await navigator.share({ text: code }); updCfg(c => { c.push = c.push || { off: [] }; c.push.shared = code; }); render(); } catch (e) { } },
  notiftest: async () => { try { const reg = await navigator.serviceWorker.ready; await reg.showNotification('Sport 27', { body: 'Les notifications s\'affichent bien sur ce téléphone.', icon: 'icons/icon-192.png', tag: 'test' }); toast('Notification affichée : regarde en haut de l\'écran.'); } catch (e) { toast('Échec : ' + (e && e.message || e)); } },
  // journée
  tl: d => {
    const s = today(), x = dayItems(s)[+d.i]; if (!x || !x.act) return;
    if (x.act === 'start') { const p = planDay(s)[x.sl]; if (x.done) ACT.preview({ s, sl: x.sl }); else if (L && L.date === s && L.slot === x.sl) ACT.resume(); else ACT.start({ s, sl: x.sl }); }
    else if (x.act === 'rout') ACT.rout({ r: x.r });
    else if (x.act === 'hab') ACT.hab({ h: x.h });
    else if (x.act === 'tab') ACT.tab({ t: x.t });
  },
  wstep: d => { const i = $('in-w'); if (!i) return; const v = Math.round(((num(i.value) || (lastW(today()) || {}).w || cfg().w0) + (+d.d)) * 10) / 10; i.value = fmt(v); if (day(today()).w != null) CHG.w(i); },
  wsave: () => { const i = $('in-w'); if (i) { audioInit(); CHG.w(i); sfx('ok'); } },
  eau: d => { const s = today(); updDay(s, x => { x.eau = Math.max(0, Math.min(20, (x.eau || 0) + (+d.d))); }); if (+d.d > 0) { audioInit(); sfx('ok'); } render(); },
  // jeu
  trophees: () => { ui.sheet = { k: 'troph' }; renderSheet(); },
  theme: d => { updCfg(c => c.theme = d.v); render(); },
  title: d => { updCfg(c => c.title = c.title === d.v ? null : d.v); renderSheet(); render(); },
  rwadd: d => { const i = $('in-rw'), n = i && i.value.trim(); if (!n) { toast('Écris d\'abord ta récompense.'); return; } updCfg(c => { c.rewards = (c.rewards || []).concat([{ n: n.slice(0, 60), k: +d.k }]); }); toast('Récompense ajoutée.'); renderSheet(); },
  rwdel: d => { updCfg(c => { c.rewards = (c.rewards || []).filter((_, j) => j !== +d.i); }); renderSheet(); },
  // progrès
  phside: d => { PH.side = d.v; render(); },
  phopen: d => { ui.sheet = { k: 'photo', id: d.id }; renderSheet(); },
  phdel: async d => {
    if (!ui.sheet.confirm) { ui.sheet.confirm = 1; renderSheet(); return; }
    try { await phTx('readwrite', s => s.delete(d.id)); if (PH.urls[d.id]) { URL.revokeObjectURL(PH.urls[d.id]); delete PH.urls[d.id]; } PH.list = (PH.list || []).filter(p => p.id !== d.id); memo = {}; ui.sheet = null; render(); toast('Photo supprimée.'); } catch (e) { toast('Suppression impossible.'); }
  },
  phshare: async d => { const p = (PH.list || []).find(q => q.id === d.id); if (!p) return; try { const ok = await shareFiles([new File([p.blob], 'sport27-' + p.id + '.jpg', { type: 'image/jpeg' })], 'Photo de progression'); if (!ok) toast('Le partage de photos n\'est pas disponible ici.'); } catch (e) { } },
  phsave: async () => { const l = PH.list || []; if (!l.length) return; try { const ok = await shareFiles(l.map(p => new File([p.blob], 'sport27-' + p.id + '.jpg', { type: 'image/jpeg' })), 'Photos de progression'); if (!ok) toast('Le partage de photos n\'est pas disponible ici.'); } catch (e) { } },
  vic: d => { const i = $('in-vic'), t = (d.v || (i && i.value) || '').trim(); if (!t) { toast('Écris ta victoire, ou touche une des idées.'); return; } updDay(today(), x => { x.vic = (x.vic || []).concat([t.slice(0, 80)]); }); audioInit(); sfx('ok'); toast('Victoire notée.'); render(); },
  fig: d => { updCfg(c => { c.figs = c.figs || {}; c.figs[d.k] = today(); }); audioInit(); sfx('ok'); render(); },
  // pourquoi, contrat, lettre, pas envie
  whyopen: () => { ui.sheet = { k: 'why' }; renderSheet(); },
  whysave: () => { const t = $('why-txt'); updCfg(c => c.why = (t && t.value || '').trim().slice(0, 240)); toast('Pourquoi enregistré.'); render(); },
  signnow: () => { ui.sheet = { k: 'onb', step: 3, full: 1, only: 1 }; renderSheet(); setTimeout(sigInit, 30); },
  letseal: () => { const t = $('let-txt'), v = t && t.value.trim(); if (!v) { toast('Écris d\'abord ta lettre.'); return; } updCfg(c => c.letter = { txt: v.slice(0, 2000), date: today() }); toast('Lettre scellée jusqu\'au 25 avril.'); renderSheet(); },
  onbidea: d => { const t = $('onb-why'); if (t) t.value = d.v; },
  onbnext: () => { const x = ui.sheet; if (x.step === 1) { const t = $('onb-why'), v = t ? t.value.trim() : ''; if (!v) { toast('Écris une phrase, ou touche une des idées.'); return; } updCfg(c => c.why = v.slice(0, 240)); x.step = 2; if (PH.list === null) phLoad(); } else x.step = 3; renderSheet(); setTimeout(sigInit, 30); },
  onbskip: () => { updCfg(c => { c.onb = 'skip'; c.ver = APP_VER; }); ui.sheet = null; render(); },
  sigclear: () => { const cv = $('sig'); if (cv) { delete cv.dataset.ok; const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); sigInit(); } },
  onbsign: () => { if (sigStrokes < 1) { toast('Signe du doigt dans le cadre.'); return; } const img = sigData(); updCfg(c => { c.sign = { img, date: today() }; c.onb = c.onb || 'ok'; c.ver = APP_VER; }); const only = ui.sheet && ui.sheet.only; ui.sheet = only ? { k: 'why' } : null; render(); audioInit(); burst(); sfx('lvl'); toast('Contrat signé. On se retrouve le 25 avril.'); },
  onbdone: () => { updCfg(c => { c.onb = c.onb || 'ok'; c.ver = APP_VER; }); const only = ui.sheet && ui.sheet.only; ui.sheet = only ? { k: 'why' } : null; render(); },
  nope: d => { ui.sheet = { k: 'nope', s: d.s, sl: d.sl, r: null }; renderSheet(); },
  noper: d => { const x = ui.sheet; x.r = d.v; updDay(x.s, z => { z.nope = (z.nope || []).filter(q => q.sl !== x.sl).concat([{ sl: x.sl, r: d.v }]); }); renderSheet(); },
  nope10: () => { const x = ui.sheet; ACT.start10({ s: x.s, sl: x.sl }); },
  nopego: () => { const x = ui.sheet; ACT.start({ s: x.s, sl: x.sl }); },
  onbagain: () => { ui.set = false; ui.sheet = { k: 'onb', step: 1, full: 1 }; render(); },
  // sauvegarde
  backup: async () => { try { const r = await saveFile('programme-sport-2027-sauvegarde-' + today() + '.json', exportText(), 'application/json'); updCfg(c => c.lastExport = new Date().toISOString()); render(); toast(r === 'shared' ? 'Sauvegarde partagée. Garde-la dans Fichiers ou iCloud Drive.' : 'Sauvegarde enregistrée.'); } catch (e) { toast(e && e.code === 'declined' ? 'Sauvegarde annulée.' : 'Sauvegarde impossible ici : utilise « Copier les données » dans les réglages.'); } },
};
const CHG2 = {
  bdt2: el => { ui.bd[el.dataset.k] = el.value.slice(0, 120); },
};
document.addEventListener('change', e => { const el = e.target; if (el && el.dataset && el.dataset.ph && el.files && el.files[0]) { const f = el.files[0]; el.value = ''; addPhoto(f, el.dataset.ph).then(() => { if (ui.sheet && ui.sheet.k === 'onb') renderSheet(); }); } });
document.addEventListener('input', e => { const el = e.target; if (el && el.id === 'phrng') { PH.cmp = +el.value; const t = $('phtop'); if (t) t.style.clipPath = 'inset(0 0 0 ' + PH.cmp + '%)'; } else if (el && el.dataset && el.dataset.f === 'bdt2') CHG2.bdt2(el); });

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { pushRefresh(); checkUpdate(); } });
// Mise à jour automatique : l'iPhone garde l'app en mémoire et la rouvre telle quelle. À chaque retour au premier
// plan, on compare avec version.json ; si une nouvelle version est en ligne et que rien n'est en cours, on recharge.
const BUILD = '2026-12-18c';
async function checkUpdate() {
  if (HOSTED || !navigator.onLine) return false;
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return false;
    const v = (await r.json()).b; if (!v || v === BUILD || sessionStorage.getItem('sport27-maj') === v) return false;
    const busy = L || ui.sheet || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (busy) return false;
    sessionStorage.setItem('sport27-maj', v);
    try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) { }
    location.reload(); return true;
  } catch (e) { return false; }
}

// ================= Actions =================
const ACT = {
  tab: d => { ui.tab = d.t; ui.move = null; ui.set = false; render(); window.scrollTo(0, 0); },
  settings: () => { ui.set = true; render(); },
  setclose: () => { ui.set = false; render(); },
  leg: d => { updCfg(c => c.leg = d.v); render(); },
  mat: d => { updCfg(c => { c.mat = c.mat || {}; c.mat[d.i] = !c.mat[d.i]; }); render(); },
  sl: d => { const s = today(); updDay(s, x => x.sl = +d.v); render(); },
  hab: d => { const s = today(); updDay(s, x => { x.hab = x.hab || {}; x.hab[d.h] = !x.hab[d.h]; }); if ((day(s).hab || {})[d.h]) { audioInit(); sfx('ok'); } render(); },
  start: d => { if (L) { ui.sheet = { k: 'msg', t: 'Une séance est déjà en cours', lines: ['Termine-la ou abandonne-la depuis la croix en haut à gauche avant d\'en commencer une autre.'], ok: 'resume', okl: 'La reprendre' }; renderSheet(); return; } ui.sheet = { k: 'check', s: d.s, sl: d.sl, v: { s: day(d.s).sl != null ? day(d.s).sl : null, e: null, k: null }, f: {} }; render(); },
  start10: d => { if (L) { ACT.start(d); return; } ui.sheet = { k: 'check', s: d.s, sl: d.sl, v: { s: day(d.s).sl != null ? day(d.s).sl : null, e: null, k: null }, f: {}, forced: 'min10' }; render(); },
  startsans: d => { if (L) { ACT.start(d); return; } ui.sheet = { k: 'check', s: d.s, sl: d.sl, v: { s: day(d.s).sl != null ? day(d.s).sl : null, e: null, k: null }, f: {}, code: 'SANS' }; render(); },
  resume: () => { ui.liveHidden = false; ui.sheet = null; audioInit(); keepAwake(); render(); },
  preview: d => { ui.sheet = { k: 'preview', s: d.s, sl: d.sl }; renderSheet(); },
  cant: d => { ui.sheet = { k: 'cant', s: d.s, sl: d.sl }; renderSheet(); },
  sheetclose: () => { ui.sheet = null; renderSheet(); },
  sheetbg: (d, el, e) => { if (e.target === el) { ui.sheet = null; renderSheet(); } },
  ck: d => { ui.sheet.v[d.k] = +d.v; renderSheet(); },
  ckf: d => { ui.sheet.f[d.k] = !ui.sheet.f[d.k]; renderSheet(); },
  ckgo: () => {
    const x = ui.sheet, p = planDay(x.s)[x.sl], r = verdict(x.v, x.f, x.s, p);
    updDay(x.s, d => { d.chk = Object.assign({}, x.v, x.f, { v: r.ver, ni: r.ni, at: Date.now() }); if (d.sl == null) d.sl = x.v.s; });
    if (r.ver === 'stop' && (x.f.sw || x.f.gv || x.f.pn) && !cfg().kneeAlert) updCfg(c => c.kneeAlert = { since: x.s });
    let forced = x.forced || null; if (forced === 'min10' && (r.ver === 'stop' || r.ver === 'recup')) forced = null;
    ui.sheet = { k: 'verdict', s: x.s, sl: x.sl, r, forced, code: x.code }; render();
  },
  go: d => { const x = ui.sheet; startSession(x.s, x.sl, d.v, x.r.ni || x.r.ver === 'stop', x.code); },
  movefrom: d => { const mon = monday(d.s); ui.tab = 'plan'; ui.wkSel = mon; const p = planDay(d.s)[d.sl]; ui.move = { mon, i: dow(d.s), slot: d.sl, c: p.c }; ui.sheet = null; render(); },
  movecancel: () => { ui.move = null; render(); },
  moveto: d => {
    const m = ui.move, j = +d.i; if (!m) return;
    if (j === m.i) { ui.move = null; render(); return; }
    const r = validateMove(m.mon, m.slot, m.i, j);
    if (r.err.length) { ui.sheet = { k: 'msg', t: 'Déplacement impossible', lines: r.err }; renderSheet(); return; }
    updWk(m.mon, w => w.mv = r.nv); ui.move = null; render();
    if (r.warn.length) { ui.sheet = { k: 'msg', t: 'C\'est fait, avec un avertissement', lines: r.warn }; renderSheet(); } else toast('Séance déplacée au ' + JOURS[j] + '.');
  },
  movereset: () => { updWk(ui.wkSel, w => { delete w.mv; }); render(); },
  chip: d => { const mon = ui.wkSel, s = addD(mon, +d.i); ui.sheet = { k: 'preview', s, sl: d.sl, fromPlan: 1 }; renderSheet(); },
  wk: d => { ui.wkSel = addD(ui.wkSel, +d.d); ui.move = null; render(); },
  joker: d => { if (!jokers().held) return; updDay(d.s, x => x.jok = 1); ui.sheet = null; render(); toast('Joker utilisé : ta série est protégée.'); },
  kneeok: () => { updCfg(c => { c.kneeAlertHist = (c.kneeAlertHist || []).concat([{ since: c.kneeAlert && c.kneeAlert.since, cleared: today() }]); c.kneeAlert = null; }); render(); },
  mobility: d => { if (L) { ACT.start({}); return; } const sh = d && d.v === 'short'; audioInit(); keepAwake(); L = { date: today(), slot: 'mob', c: 'MOB', night: 1, ver: 'full', ni: false, steps: [ivStep(sh ? 'Mobilité courte · 5 min' : 'Mobilité du soir', mobPh(sh), 'Lentement, en respirant par le nez. Elle sert à la souplesse et au sommeil.', sh ? { short: 1 } : { mob: 1 }), { k: 'end', t: 'Fin' }], i: 0, logs: {}, start: Date.now(), rope: 0, rep: {} }; ui.sheet = null; saveLive(); render(); },
  rout: d => { const r = ROUT[d.r]; if (!r) return; if (r.act) { ACT[r.act](d); return; } if (L) { ACT.start({}); return; } audioInit(); keepAwake(); L = { date: today(), slot: 'rou', c: 'ROU', rid: d.r, night: r.night ? 1 : 0, ver: 'full', ni: false, steps: r.steps().concat([{ k: 'end', t: 'Fin' }]), i: 0, logs: {}, start: Date.now(), rope: 0, rep: {} }; ui.sheet = null; saveLive(); render(); },
  mobshort: () => { const st = L.steps[L.i]; st.ph = mobPh(true); st.t = 'Mobilité courte · 5 min'; st.short = 1; L.tm = null; saveLive(); renderOv(); },
  breathplus: () => { const st = L.steps[L.i]; st.sec += 60; if (L.tm && L.tm.i === L.i && !L.tm.run) { L.tm.start = Date.now(); L.tm.run = true; } saveLive(); renderOv(); },
  fiche: d => { const f = FICHES[d.r]; if (!f) return; ui.sheet = { k: 'msg', t: f.n, lines: f.lines }; renderSheet(); },
  // séance
  quit: () => { ui.sheet = { k: 'quit' }; renderSheet(); },
  quitkeep: () => { ui.sheet = null; ui.liveHidden = true; saveLive(); render(); },
  quitdrop: () => { ui.sheet = null; L = null; ui.liveHidden = false; saveLive(); render(); },
  quitsave: () => { ui.sheet = null; L.ver = 'min10'; finishSession(true); },
  prev: () => { if (L.rest) { L.rest = null; } else if (L.i > 0) { L.i--; L.tm = null; L.cur = null; } saveLive(); renderOv(); },
  next: () => goNext(),
  tmgo: () => { audioInit(); L.tm = { i: L.i, acc: 0, start: Date.now(), run: true, li: null }; saveLive(); renderOv(); },
  tmtog: () => { const t = L.tm; if (!t) return; if (t.run) { t.acc += Date.now() - t.start; t.run = false; } else { t.start = Date.now(); t.run = true; } saveLive(); const b = $('tmtog'); if (b) b.textContent = t.run ? 'Pause' : 'Reprendre'; },
  tmskip: () => { const st = L.steps[L.i], s0 = ivState(st.k === 'iv' ? st : { ph: [P('', st.sec || 1800, 'on')] }); L.tm.acc = (s0.e + s0.left) * 1000 + 50; if (L.tm.run) L.tm.start = Date.now(); saveLive(); },
  swtog: () => { audioInit(); if (!L.tm || L.tm.i !== L.i) { L.tm = { i: L.i, acc: 0, start: Date.now(), run: true }; } else if (L.tm.run) { L.tm.acc += Date.now() - L.tm.start; L.tm.run = false; L.rsec = Math.round(L.tm.acc / 1000); } else { L.tm.start = Date.now(); L.tm.run = true; } saveLive(); renderOv(); },
  stp: d => { const k = d.k, inp = $('st-' + k); let v = num(inp && inp.value); v = Math.max(0, (v || 0) + (+d.d)); L.cur = L.cur || { i: L.i }; L.cur[k] = v; if (inp) inp.value = fmt(v, v % 1 ? 1 : 0); saveLive(); },
  setdone: () => {
    const st = L.steps[L.i], c = L.cur || {}, name = L.rep[st.id] || st.t;
    const kgI = $('st-kg'), rI = $('st-r'); const fx = EX[st.id] && EX[st.id].fix && !L.rep[st.id] ? EX[st.id].fix : null, kg = kgI ? num(kgI.value) : fx, r = rI ? num(rI.value) : null;
    (L.logs[name] = L.logs[name] || []).push({ kg: kg || 0, r: r || 0, b: st.bonus ? 1 : 0 });
    const rest = st.rest, nxt = stepLabel(L.i + 1);
    L.i = Math.min(L.i + 1, L.steps.length - 1); L.cur = null; L.tm = null;
    const ns = L.steps[L.i]; if (ns && ns.k === 'lift' && ns.id === st.id) L.cur = { i: L.i, kg: kg, r: r };
    if (rest) L.rest = { end: Date.now() + rest * 1000, tot: rest, next: nxt, last: (r || 0) + (kg ? ' × ' + fmt(kg, 1).replace(',0', '') + ' kg' : '') };
    saveLive(); renderOv();
  },
  rest15: () => { if (L.rest) { L.rest.end += 15000; L.rest.tot = (L.rest.tot || 60) + 15; saveLive(); } },
  restm15: () => { if (!L.rest) return; L.rest.end -= 15000; if (L.rest.end <= Date.now() + 500) L.rest = null; saveLive(); renderOv(); },
  mettog: () => { audioInit(); updCfg(c => c.met = !c.met); metNext = null; renderOv(); },
  metbpm: d => { audioInit(); updCfg(c => { c.bpm = Math.max(90, Math.min(160, (c.bpm || 120) + (+d.d))); c.met = true; }); renderOv(); },
  snd: d => { updCfg(c => c.snd = d.v === '1'); render(); },
  wonclose: () => { ui.sheet = null; renderSheet(); },
  restskip: () => { L.rest = null; saveLive(); renderOv(); },
  replace: () => { ui.sheet = { k: 'replace' }; renderSheet(); },
  repl: d => { const st = L.steps[L.i]; if (d.v === EX[st.id].n) delete L.rep[st.id]; else L.rep[st.id] = d.v; L.cur = null; ui.sheet = null; saveLive(); renderSheet(); renderOv(); },
  repitem: d => { ui.sheet = { k: 'repitem', j: +d.j }; renderSheet(); },
  replitem: d => { L.rep['c' + L.i + '-' + d.j] = d.v; ui.sheet = null; saveLive(); renderSheet(); renderOv(); },
  altcardio: () => { ui.sheet = { k: 'alt' }; renderSheet(); },
  altset: d => { const st = L.steps[L.i]; if (d.v === st.t) delete L.rep['s' + L.i]; else L.rep['s' + L.i] = d.v + ' · ' + st.t.replace(/^(Corde|Vélo|Corde découverte)( · )?/, ''); if (st.rope && d.v !== st.t) st.rope = 0; ui.sheet = null; saveLive(); renderSheet(); renderOv(); },
  easy: () => { const st = L.steps[L.i]; ui.sheet = { k: 'msg', t: 'Variante facile', lines: [EX[st.id].easy + '.', 'Tu peux aussi utiliser « Remplacer cet exercice ».'], exo: exoKey(EX[st.id].easy) }; renderSheet(); },
  exo: d => { if (!EXO[d.k]) return; const prev = ui.sheet; ui.sheet = { k: 'exo', key: d.k, from: d.f || null, back: prev ? (prev.k === 'exo' ? prev.back : prev) : null }; renderSheet(); },
  exoback: () => { ui.sheet = ui.sheet && ui.sheet.back || null; renderSheet(); },
  round: () => { const st = L.steps[L.i]; const kgI = $('st-kg'); if (st.kg && kgI) { const kg = num(kgI.value); L.cur.kg = kg; if (kg) L.logs[st.kg] = [{ kg, r: st.n }]; } L.cur.round = (L.cur.round || 0) + 1; if (L.cur.round >= st.n) { goNext(); return; } if (st.rest) L.rest = { end: Date.now() + st.rest * 1000, tot: st.rest, next: st.t + ' · tour ' + (L.cur.round + 1) }; saveLive(); renderOv(); },
  kpain: d => { L.kpain = +d.v; saveLive(); renderOv(); },
  kinst: () => { L.kinst = !L.kinst; saveLive(); renderOv(); },
  kneesave: () => {
    const st = L.steps[L.i], kt = KNEE_TESTS.find(x => x.id === st.id) || { tests: st.tests || [1, 2, 3, 4, 5, 6, 7, 8] }, v = {}, gaps = {}; let mx = null;
    kt.tests.forEach(i => { const a = L.kv && L.kv[i]; if (a && a[0] > 0 && a[1] != null) { v[i] = [a[0], a[1]]; gaps[i] = Math.max(0, 100 - a[1] / a[0] * 100); mx = Math.max(mx == null ? 0 : mx, gaps[i]); } });
    if (!Object.keys(v).length) { ui.sheet = { k: 'msg', t: 'Rien à enregistrer', lines: ['Note au moins un test, jambe saine et jambe opérée.'] }; renderSheet(); return; }
    const pain = L.kpain == null ? 0 : L.kpain, t = today();
    const pass = !!kt.gate && mx < 10 && pain <= 2 && !L.kinst && !kneeAlertSince(addD(t, -14), t);
    const res = { id: st.id, v, gaps, max: mx, pain, inst: !!L.kinst, pass, at: Date.now() };
    saveTest('knee', res);
    const lines = ['Écart maximal : ' + fmt(mx, 0) + ' %.'];
    if (kt.gate) lines.push(pass ? 'Test réussi : les ' + kt.opens + ' s\'ouvrent.' : 'Pas encore : tu restes à la même étape 2 semaines, avec 1 série de plus pour la jambe opérée, puis tu refais le test. Le reste du programme continue.');
    if (pain >= 5 || L.kinst) lines.push('Douleur à 5 ou plus ou instabilité : stop à l\'impact et consulte avant de reprendre.');
    if (pain >= 5 || L.kinst) updCfg(c => { if (!c.kneeAlert) c.kneeAlert = { since: t }; });
    L.kv = null; L.kpain = null; L.kinst = false;
    ui.sheet = { k: 'msg', t: 'Test enregistré', lines }; goNext(); renderSheet();
  },
  mobsave: () => {
    const v = L.mv || {}; if (!Object.keys(v).length) { ui.sheet = { k: 'msg', t: 'Rien à enregistrer', lines: ['Note au moins une mesure.'] }; renderSheet(); return; }
    const prev = allTests('mob').filter(x => x.date < L.date).pop();
    saveTest('mob', { v, at: Date.now() }); const sc = mobScore({ v }, prev);
    L.mv = null; ui.sheet = { k: 'msg', t: 'Tests de mobilité enregistrés', lines: [sc == null ? 'C\'est ta référence de départ.' : 'Score : ' + sc + ' mesures sur 8 en progrès depuis le dernier test.'] }; goNext(); renderSheet();
  },
  ropesave: () => {
    const inp = $('in-rsec'); let sec = num(inp && inp.value);
    if (!sec && L.tm && L.tm.i === L.i) sec = Math.round(tmElapsed() / 1000);
    if (!sec) { ui.sheet = { k: 'msg', t: 'Pas de temps', lines: ['Lance le chrono ou note le temps en secondes.'] }; renderSheet(); return; }
    const prev = allTests('rope').filter(x => !x.boss).reduce((m, x) => Math.max(m, x.sec || 0), 0);
    saveTest('rope', { sec, at: Date.now() }); L.rope += sec;
    ui.sheet = { k: 'msg', t: sec > prev && prev ? 'Nouveau record !' : 'Test enregistré', lines: [fSec(sec) + ' sans pause' + (prev ? ' (record précédent : ' + fSec(prev) + ').' : '.')] }; goNext(); renderSheet();
  },
  bosspause: () => { L.bp = (L.bp || 0) + 1; const t = L.tm; if (t && t.run) { t.acc += Date.now() - t.start; t.run = false; } L.rest = { end: Date.now() + 30000, next: 'Reprise de la corde' }; saveLive(); renderOv(); },
  bossres: d => { const ok = d.v === '1'; saveTest('rope', { boss: ok ? 1 : 0, sec: Math.round(tmElapsed() / 1000), at: Date.now() }); L.rope += Math.round(tmElapsed() / 1000); ui.sheet = { k: 'msg', t: ok ? 'Boss battu' : 'Bien tenté', lines: [ok ? '30 minutes de corde : tu l\'as fait.' : 'Le temps tenu est enregistré. Le reste du boss se joue sur les autres épreuves.'] }; goNext(); renderSheet(); },
  test: d => {
    if (L) { ACT.start(d); return; }
    audioInit();
    const t = today(), stg = kneeStage(t).stage;
    const st = d.k === 'knee' ? { k: 'knee', id: 'kx', t: 'Test libre', tests: t < '2027-02-01' && stg < 1 ? [1, 2, 3, 4] : stg >= 1 ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 4, 5, 6] } : d.k === 'mobt' ? { k: 'mobt', t: 'Tests de mobilité' } : { k: 'ropet', t: 'Test de corde : durée maximale sans pause' };
    L = { date: t, slot: 'test', c: 'TEST', ver: 'full', ni: false, steps: [st, { k: 'end', t: 'Fin' }], i: 0, logs: {}, start: Date.now(), rope: 0, rep: {} };
    ui.liveHidden = false; saveLive(); render();
  },
  rpe: d => { L.rpe = +d.v; saveLive(); renderOv(); },
  finish: () => finishSession(false),
  // bilan
  bd: d => { ui.bd[d.k] = /^\d+$/.test(d.v) ? +d.v : d.v; render(); },
  bdt: d => { ui.bd[d.k] = !ui.bd[d.k]; render(); },
  bdedit: () => { ui.bdEdit = true; ui.bd = null; render(); },
  bdsave: () => {
    const b = ui.bd, mon = b.mon, o = computeBilan(mon, b), nextMon = addD(mon, 7);
    if (o.choose && !b.choice) return;
    const nx = Object.assign({}, o.next);
    if (b.choice === 'carb') { nx.carb = carried(mon, 'carb', 0) - 0.5; o.lines.push(['Changement choisi', '½ poing de carburant en moins au déjeuner.']); }
    if (b.choice === 'steps') { nx.steps = carried(mon, 'steps', 0) + 2000; o.lines.push(['Changement choisi', '2 000 pas de plus par jour.']); }
    updWk(mon, w => { w.bilan = { waist: b.waist, hips: b.hips, nights: b.nights, snore: !!b.snore, hunger: b.hunger, energy: b.energy, knee: b.knee, frein: b.frein, choice: b.choice || null, ift: b.ift ? String(b.ift).slice(0, 120) : null, at: Date.now() }; w.feu = o.feu; w.next = nx; w.out = o.lines; });
    if (b.knee === 'red') updCfg(c => { if (!c.kneeAlert) c.kneeAlert = { since: addD(mon, 6) }; });
    ui.bdEdit = false; ui.bd = null; render(); window.scrollTo(0, 0); toast('Bilan validé : +' + XPV.bilan + ' XP.');
  },
  // réglages
  scale: () => {
    const t = today(), w = day(t).w, a = avg7(addD(t, -1));
    if (!w || a == null) { ui.sheet = { k: 'msg', t: 'Il manque une pesée', lines: ['Pèse-toi d\'abord ce matin sur la nouvelle balance (écran Aujourd\'hui). Il faut aussi au moins 3 pesées sur l\'ancienne pendant les 7 derniers jours.'] }; renderSheet(); return; }
    const off = Math.round((w - a) * 10) / 10;
    updCfg(c => c.scale = { date: t, off }); render(); toast('Ligne de route décalée de ' + (off > 0 ? '+' : '') + fmt(off) + ' kg.');
  },
  m0: () => { const a = num($('m0-w').value), b = num($('m0-h').value); if (!a || !b) { toast('Note les deux mesures en cm.'); return; } updCfg(c => c.m0 = { waist: a, hips: b, date: today() }); render(); toast('Mesures de départ enregistrées.'); },
  scaleoff: () => { updCfg(c => { delete c.scale; }); render(); },
  ics: async () => { const m = $('ics-msg'); if (m) m.textContent = ''; try { const r = await saveFile('rappels-programme-sport-2027.ics', icsText(), 'text/calendar'); if (m) m.textContent = r === 'shared' ? 'Fichier partagé. Enregistre-le dans Fichiers, ouvre-le, puis « Tout ajouter » pour l\'ajouter à ton calendrier.' : 'Fichier proposé. Sur iPhone, ouvre-le puis « Tout ajouter » pour l\'ajouter à ton calendrier.'; } catch (e) { if (m) m.textContent = e && e.code === 'declined' ? (HOSTED ? 'Téléchargement annulé.' : 'Partage annulé.') : (HOSTED ? 'Le téléchargement n\'est pas disponible dans cette vue. Ouvre l\'appli dans un navigateur, ou demande à Claude d\'ajouter ces rappels à ton agenda.' : 'Impossible d\'enregistrer le fichier ici.'); } },
  export: async () => { const m = $('exp-msg'); if (m) m.textContent = ''; try { const r = await saveFile('programme-sport-2027-sauvegarde-' + today() + '.json', exportText(), 'application/json'); updCfg(c => c.lastExport = new Date().toISOString()); if (m) m.textContent = r === 'shared' ? 'Sauvegarde partagée. Garde-la dans Fichiers ou iCloud Drive.' : r === 'downloaded' ? 'Sauvegarde téléchargée.' : 'Sauvegarde proposée au téléchargement.'; } catch (e) { if (m) m.textContent = e && e.code === 'declined' ? (HOSTED ? 'Téléchargement annulé.' : 'Partage annulé.') : 'L\'enregistrement n\'est pas disponible ici : utilise « Copier les données » et colle le texte dans une note.'; } },
  copy: async () => { const m = $('exp-msg'); try { await navigator.clipboard.writeText(exportText()); updCfg(c => c.lastExport = new Date().toISOString()); if (m) m.textContent = 'Données copiées : colle-les dans une note pour les garder.'; } catch (e) { if (m) m.textContent = 'La copie a été refusée par le navigateur.'; } },
  paste: () => { const t = $('in-paste'); const r = importText(t ? t.value : ''); const m = $('exp-msg'); if (m) m.textContent = r; else toast(r); },
};
function finishSession(early) {
  const l = L, s = l.date;
  if (l.c === 'TEST') { L = null; saveLive(); render(); toast('Test enregistré.'); return; }
  const xr0 = xpTotal(), xpTxt = () => { const dx = xpTotal() - xr0; return dx > 0 ? ' : +' + dx + ' XP.' : '.'; };
  if (l.c === 'MOB' || (l.c === 'ROU' && l.rid === 'soir')) { updDay(s, d => { d.mobDone = 1; d.hab = d.hab || {}; d.hab.rout = true; }); L = null; saveLive(); if (wakeLock) { try { wakeLock.release(); } catch (e) { } wakeLock = null; } render(); toast((l.c === 'MOB' ? 'Mobilité faite' : 'Routine du soir faite') + xpTxt() + ' Bonne nuit.'); return; }
  if (l.c === 'ROU') { if (l.rid === 'matin') { const ok = routOnTime(l); updDay(s, d => { d.hab = d.hab || {}; d.hab.lum = true; if (ok) d.hab.lev = true; }); } L = null; saveLive(); if (wakeLock) { try { wakeLock.release(); } catch (e) { } wakeLock = null; } render(); toast(l.rid === 'matin' ? 'Routine du matin faite' + xpTxt() : 'Routine faite.'); return; }
  audioInit();
  const xp0 = xpTotal(), lv0 = level(xp0), prs = [];
  Object.keys(l.logs).forEach(n => { const old = bestKg(n, '2026-12-01', addD(s, -1)), now = Math.max(...l.logs[n].map(x => x.kg || 0)); if (old && now > old) prs.push(n + ' : ' + fmt(now, 1).replace(',0', '') + ' kg (avant ' + fmt(old, 1).replace(',0', '') + ' kg)'); });
  const st = l.steps[l.i]; if (st && st.k === 'iv' && st.rope && l.tm && l.tm.i === l.i) l.rope += ropeSecDone(st, tmElapsed() / 1000);
  const ropeBest = bestRope(addD(s, -1)), ropeMin = Math.round((l.rope || 0) / 60);
  if (ropeBest && ropeMin > ropeBest) prs.push('Corde : ' + ropeMin + ' min dans une séance (avant ' + ropeBest + ' min)');
  const prev = prevSess(l.c, s), min = Math.round((Date.now() - l.start) / 60000);
  updDay(s, d => { d.ses = d.ses || {}; d.ses[l.slot] = { done: 1, c: l.c, v: early ? 'min10' : l.ver, ni: !!l.ni, at: l.start, end: Date.now(), min, sets: l.logs, rope: Math.round(l.rope || 0), rpe: l.rpe || null, note: l.note || '' }; });
  L = null; saveLive(); if (wakeLock) { try { wakeLock.release(); } catch (e) { } wakeLock = null; }
  const xp1 = xpTotal(), lv1 = level(xp1), pct = (lv, x) => lv.to ? Math.max(0, Math.min(100, (x - lv.from) / (lv.to - lv.from) * 100)) : 100;
  const vo = volOf(l.logs), pv = prev ? volOf(prev.sets) : null, cmp = [];
  if (prev) {
    if (min || prev.min) cmp.push({ n: 'Durée', a: min + ' min', b: (prev.min || 0) + ' min', up: null });
    if (vo.n || pv.n) cmp.push({ n: 'Séries notées', a: vo.n, b: pv.n, up: vo.n > pv.n });
    if (vo.v || pv.v) cmp.push({ n: 'Volume (kg × répétitions)', a: fmtN(vo.v), b: fmtN(pv.v), up: vo.v > pv.v });
    const pr = Math.round((prev.rope || 0) / 60); if (ropeMin || pr) cmp.push({ n: 'Corde', a: ropeMin + ' min', b: pr + ' min', up: ropeMin > pr });
  }
  ui.sheet = { k: 'won', early, xp: Math.max(0, xp1 - xp0), x1: xp1, lv0, lv1, p0: lv1.n > lv0.n ? 0 : pct(lv1, xp0), p1: pct(lv1, xp1), prs, cmp, prev: prev ? prev.date : null, streak: streakCalc().cur, name: SES[l.c] ? SES[l.c].n : '' };
  render();
  setTimeout(celebrate, 40);
}
function volOf(sets) { let v = 0, n = 0; for (const k in sets || {}) (sets[k] || []).forEach(x => { if (!('b' in x)) return; n++; v += (x.kg || 0) * (x.r || 0); }); return { v: Math.round(v), n }; }
function prevSess(code, s) { const ds = Object.keys(docs).filter(k => k.startsWith('d-')).map(k => k.slice(2)).filter(d => d < s).sort().reverse(); for (const d of ds) { const z = day(d).ses || {}; for (const sl of ['pm', 'am']) { const x = z[sl]; if (x && x.done && x.c === code) return Object.assign({ date: d }, x); } } return null; }
function bestRope(upto) { let m = 0; for (const k in docs) { if (!k.startsWith('d-') || k.slice(2) > upto) continue; const z = docs[k].ses || {}; ['am', 'pm'].forEach(sl => { const x = z[sl]; if (x && x.rope) m = Math.max(m, Math.round(x.rope / 60)); }); } return m; }
function wonSheet(x) {
  const lv = x.lv1, up = x.lv1.n > x.lv0.n;
  return '<div class="won"><div class="kick">' + (x.early ? 'Version 10 min validée' : 'Séance validée') + '</div><h2 class="xp">+<span id="xpn">0</span> XP</h2>' + (x.name ? '<p class="mute">' + esc(x.name) + (x.early ? ' · ta série est protégée' : '') + '</p>' : '') +
    '<div class="wlv"><div class="row sp"><b>Niveau ' + lv.n + ' · ' + esc(lv.rank) + '</b><span class="mute">' + (lv.to ? 'encore ' + fmtN(Math.max(0, lv.to - x.x1)) + ' XP' : 'rang maximum') + '</span></div><div class="bar"><i id="xpb" style="width:' + x.p0.toFixed(1) + '%"></i></div>' + (lv.to ? '<p class="mute" style="font-size:14px;margin-top:6px">Prochain rang : ' + esc(RANKS[lv.n] || '') + '</p>' : '') + '</div>' +
    (up ? '<div class="newrank">Nouveau rang : ' + esc(lv.rank) + ' !</div>' : '') +
    (x.prs.length ? '<h3 class="mt">Records battus</h3><ul class="rec">' + x.prs.map(r => '<li>' + esc(r) + '</li>').join('') + '</ul>' : '') +
    (x.cmp.length ? '<h3 class="mt">Toi contre ta dernière fois</h3><p class="mute" style="font-size:14px">Même séance, le ' + esc(fShort(x.prev)) + '</p><div class="cmp">' + x.cmp.map(c => '<span>' + esc(c.n) + '</span><b>' + esc(String(c.a)) + '</b><span class="d' + (c.up ? ' up' : '') + '">' + (c.up ? '▲ ' : '') + 'avant ' + esc(String(c.b)) + '</span>').join('') + '</div>' : '<p class="mute mt">Première fois sur cette séance : c\'est ta référence pour la prochaine.</p>') +
    (x.streak > 1 ? '<p class="streak mt">Série : <b>' + x.streak + ' séances</b> d\'affilée</p>' : '') +
    '<button class="btn mt" data-a="wonclose">Continuer</button></div>';
}
function celebrate() {
  const x = ui.sheet; if (!x || x.k !== 'won') return;
  burst(); chime();
  const el = $('xpn'), b = $('xpb'), t0 = performance.now(), D = 900;
  (function f(t) { const k = Math.min(1, (t - t0) / D); if (el) el.textContent = fmtN(Math.round(x.xp * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(f); })(t0);
  setTimeout(() => { if (b) b.style.width = x.p1.toFixed(1) + '%'; }, 60);
}
const CHG = {
  w: el => { const v = num(el.value), s = today(); if (v != null && (v < 30 || v > 200)) { toast('Ce poids semble faux.'); return; } updDay(s, d => { if (v == null) delete d.w; else d.w = Math.round(v * 10) / 10; }); softRender(); },
  pas: el => { const v = num(el.value), s = today(); updDay(s, d => { d.hab = d.hab || {}; d.hab.pas = v ? Math.round(v) : 0; }); softRender(); },
  wake: el => { if (/^\d\d:\d\d$/.test(el.value)) { updCfg(c => c.wake = el.value); softRender(); } },
  w0: el => { const v = num(el.value); if (v && v > 58 && v < 150) { updCfg(c => c.w0 = Math.round(v * 10) / 10); softRender(); } else toast('Poids de départ : entre 58 et 150 kg.'); },
  stp: el => { const v = num(el.value); L.cur = L.cur || { i: L.i }; L.cur[el.dataset.k] = v; saveLive(); },
  kt: el => { L.kv = L.kv || {}; const i = el.dataset.i; L.kv[i] = L.kv[i] || [null, null]; L.kv[i][+el.dataset.j] = num(el.value); saveLive(); },
  mt: el => { L.mv = L.mv || {}; const v = num(el.value); if (v == null) delete L.mv[el.dataset.k]; else L.mv[el.dataset.k] = v; saveLive(); },
  note: el => { L.note = el.value.slice(0, 500); saveLive(); },
  bd: el => { ui.bd[el.dataset.k] = num(el.value); },
};
Object.assign(ACT, ACT2);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const f = ACT[b.dataset.a]; if (!f) return;
  if (b.dataset.a === 'sheetbg' && e.target !== b) return;
  e.preventDefault();
  try { f(b.dataset, b, e); } catch (err) { console.error(err); toast('Oups : ' + err.message); }
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'in-imp' && el.files && el.files[0]) { const fr = new FileReader(); fr.onload = () => { const r = importText(String(fr.result)); const m = $('exp-msg'); if (m) m.textContent = r; else toast(r); }; fr.readAsText(el.files[0]); return; }
  const f = el.dataset && el.dataset.f; if (f && CHG[f]) { try { CHG[f](el); } catch (err) { console.error(err); } }
});
document.addEventListener('input', e => { const el = e.target; if (el.dataset && (el.dataset.f === 'stp' || el.dataset.f === 'kt' || el.dataset.f === 'mt' || el.dataset.f === 'note' || el.dataset.f === 'bd')) CHG[el.dataset.f](el); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && L) keepAwake(); });

// ================= Démarrage =================
function boot(data) {
  if (data && data.tab) ui.tab = data.tab;
  if (data && data.wkSel) ui.wkSel = data.wkSel;
  if (L && (L.c === 'MOB' || L.c === 'TEST' || L.c === 'ROU') && L.date !== today()) { L = null; saveLive(); }
  if (L && L.date !== today()) ui.liveHidden = true;
  if (data && data.bd) ui.bd = data.bd;
  render();
  initDb();
  pushRefresh(); phLoad(); setTimeout(() => checkUpdate().then(maj => { if (!maj) startup(); }), 400);
}
if (!HOSTED && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); } catch (e) { }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ tab: ui.tab, wkSel: ui.wkSel, bd: ui.bd }));
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data || {});
}
