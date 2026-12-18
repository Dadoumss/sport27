// Envoie les rappels du programme sport 2027 aux téléphones abonnés.
// Lancé par .github/workflows/rappels.yml à chaque horaire de schedule.json.
// Secrets : VAPID_PRIVATE (clé privée d'envoi) et PUSH_SUBS (codes « S27-… » affichés par l'appli, séparés par des espaces).
import webpush from 'web-push';
import { readFileSync } from 'node:fs';
export const PUB = 'BNze3-Fx_41tsRLaf0MTqHzZ2y_8X3aO6AlMTGsLtOc6W-B1QFBR7lfWqcYwYMNtAMaEZi8P9Kc8Gar0iGqSRDc';
const SUBJECT = 'https://dadoumss.github.io/sport27/';
const DEF = {
  lev: ['Debout, c\'est l\'heure', 'Pesée avant de boire ou de manger, puis 10 min de lumière dehors.'],
  am: ['Séance du jour', 'Check de 30 s, puis go. Pas le temps ? La version 10 min compte.'],
  caf: ['Dernière caféine', 'Après 13 h : infusion ou eau, thé à la menthe compris.'],
  col: ['Collation de 16 h', 'Un aliment « muscle » et un fruit, pour tenir jusqu\'à la séance du soir.'],
  pm: ['Séance du soir', 'Modérée, jamais à fond le soir. Même 10 min comptent.'],
  rout: ['Routine du soir', 'Écrans coupés, mobilité, respiration : ouvre la routine guidée.'],
  bilan: ['Bilan du dimanche', 'Taille, hanches, 5 questions, puis la sauvegarde.'],
  test: ['Test des rappels', 'Si tu lis ceci, les notifications arrivent bien sur ton téléphone.'],
};
export function decode(code) {
  try {
    const j = JSON.parse(Buffer.from(String(code).trim().replace(/^S27-/, ''), 'base64url').toString('utf8'));
    if (!j.e || !j.p || !j.a) return null;
    return { sub: { endpoint: j.e, keys: { p256dh: j.p, auth: j.a } }, off: Array.isArray(j.o) ? j.o : [] };
  } catch (e) { return null; }
}
export function due(sched, now, cron) {
  const [mi, ho] = String(cron || '').split(' ').map(Number);
  if (!(ho >= 0) || !(mi >= 0)) return { items: [], late: 0 };
  let inst = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), ho, mi));
  if (inst > now) inst = new Date(inst.getTime() - 864e5);
  const key = inst.toISOString().slice(0, 16) + 'Z', late = Math.round((now - inst) / 60000);
  return { items: late <= 120 ? sched.items.filter(x => x.at === key) : [], late, key };
}
export function payload(it) {
  const [t, b] = DEF[it.k] || DEF.test;
  return JSON.stringify({ k: it.k, d: it.d, h: it.h || '', n: it.n || '', todo: it.todo || 0, t: it.k === 'am' || it.k === 'pm' ? (it.n || t) + (it.h ? ' · ' + it.h : '') : t, b });
}
async function main() {
  const sched = JSON.parse(readFileSync(new URL('./schedule.json', import.meta.url), 'utf8'));
  const subs = String(process.env.PUSH_SUBS || '').split(/\s+/).filter(Boolean).map(decode).filter(Boolean);
  if (!subs.length) { console.log('Aucun abonnement enregistré (secret PUSH_SUBS vide) : rien à envoyer.'); return; }
  if (!process.env.VAPID_PRIVATE) { console.log('Clé VAPID_PRIVATE absente.'); process.exitCode = 1; return; }
  webpush.setVapidDetails(SUBJECT, PUB, process.env.VAPID_PRIVATE);
  const now = new Date();
  let list;
  if (process.env.KIND) list = [{ k: process.env.KIND, d: now.toISOString().slice(0, 10), h: '', n: '', todo: 0 }];
  else { const r = due(sched, now, process.env.SCHED); console.log('Horaire ' + (r.key || '?') + ', retard ' + r.late + ' min, ' + r.items.length + ' rappel(s).'); list = r.items; }
  let fail = 0;
  for (const it of list) for (const s of subs) {
    if (s.off.includes(it.k)) { console.log(it.k + ' : désactivé par l\'utilisateur.'); continue; }
    try { const r = await webpush.sendNotification(s.sub, payload(it), { TTL: 3600, urgency: 'high', topic: it.k }); console.log(it.k + ' ' + it.d + ' : envoyé (' + r.statusCode + ').'); }
    catch (e) { fail++; console.log(it.k + ' : échec ' + (e.statusCode || '') + ' ' + (e.body || e.message || '').toString().slice(0, 200)); }
  }
  if (fail) process.exitCode = 1;
}
if (import.meta.url === 'file://' + process.argv[1]) main();
