// Génère schedule.json : les rappels du programme, en heure UTC, à partir du planning par défaut de l'appli.
// Lancer depuis ce dossier : node gen.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const prog = readFileSync(new URL('../prog.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const a = app.indexOf('function carried('), b = app.indexOf('function planWeek(');
if (a < 0 || b < 0) throw new Error('planning introuvable dans app.js');
const ctx = { docs: {}, console };
vm.createContext(ctx);
vm.runInContext(prog + '\nconst wk = m => docs["w-" + m] || {};\n' + app.slice(a, b) + '\nthis.defaultDay = defaultDay; this.SES = SES; this.addD = addD; this.dow = dow; this.MAROC = MAROC;', ctx);
const { defaultDay, SES, addD, dow, MAROC } = ctx;
// Heure légale : France UTC+1 jusqu'au 5 janvier (pré-saison), Maroc UTC+0 ensuite (vérifié avec la base des fuseaux du Mac).
const off = s => (s < MAROC ? 1 : 0);
const utc = (s, hm) => { const [h, m] = hm.split(':').map(Number); const d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), h - off(s), m)); return d.toISOString().slice(0, 16) + 'Z'; };
const fh = hm => { const [h, m] = hm.split(':'); return (+h) + ' h' + (m === '00' ? '' : ' ' + m); };
const items = [], from = '2026-12-19', to = '2027-04-25';
const real = p => p && SES[p.c] && !SES[p.c].opt && p.c !== 'TRV';
for (let s = from; s <= to; s = addD(s, 1)) {
  const p = s >= '2026-12-21' ? defaultDay(s) : { am: null, pm: null }, am = real(p.am) ? p.am : null, pm = real(p.pm) ? p.pm : null;
  const go = s >= '2026-12-21', todo = (go ? 2 : 1) + (am ? 1 : 0) + (pm ? 1 : 0);
  const add = (k, hm, n) => items.push({ at: utc(s, hm), k, d: s, h: fh(hm), n: n || '', todo });
  add('lev', '07:30');
  if (am) add('am', s < MAROC ? '09:00' : '10:00', SES[am.c].n);
  if (s >= '2026-12-21') add('caf', '12:30');
  if (am && pm) add('col', '16:00');
  if (pm) add('pm', s < MAROC ? '19:00' : '17:30', SES[pm.c].n);
  if (go) add('rout', '22:15');
  if (dow(s) === 6 && s >= '2026-12-27') add('bilan', '10:00');
}
items.sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : 0);
const crons = [...new Set(items.map(x => x.at.slice(11, 16)))].sort().map(t => { const [h, m] = t.split(':'); return (+m) + ' ' + (+h) + ' * * *'; });
writeFileSync(new URL('./schedule.json', import.meta.url), JSON.stringify({ made: new Date().toISOString(), crons, items }, null, 0).replace(/},{/g, '},\n{'));
console.log(items.length + ' rappels, ' + crons.length + ' horaires UTC :\n' + crons.map(c => "    - cron: '" + c + "'").join('\n'));
