// Données du programme : reprises de PROGRAMME.md (version 2, 18 décembre 2026).
// Dates au format AAAA-MM-JJ, toujours en heure locale.

const PROG_START = '2026-12-21', PROG_END = '2027-04-25', S1_DATE = '2027-01-11', MAROC = '2027-01-06';
const TARGET = 58, DELOAD = [4, 8, 12];

function D(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function K(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); }
function addD(s, n) { const d = D(s); d.setDate(d.getDate() + n); return K(d); }
function diffD(a, b) { return Math.round((D(b) - D(a)) / 864e5); }
function dow(s) { return (D(s).getDay() + 6) % 7; } // 0 = lundi
function monday(s) { return addD(s, -dow(s)); }
function inProg(s) { return s >= PROG_START && s <= PROG_END; }
function weekNo(s) { const n = diffD(S1_DATE, s); return n >= 0 ? Math.floor(n / 7) + 1 : 0; }
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const JC = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MC = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
function fDate(s, long) { const d = D(s); return (long ? JOURS : JC)[dow(s)] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + (long ? MOIS : MC)[d.getMonth()]; }
function fShort(s) { const d = D(s); return d.getDate() + ' ' + MC[d.getMonth()]; }

function weekLabel(mon) {
  if (mon === '2026-12-21') return 'Pré-saison 1';
  if (mon === '2026-12-28') return 'Pré-saison 2';
  if (mon === '2027-01-04') return 'Lancement';
  const n = weekNo(mon); return n >= 1 && n <= 15 ? 'S' + n : '';
}
const WEEKS = []; for (let m = PROG_START; m <= PROG_END; m = addD(m, 7)) WEEKS.push(m);

const PHASES = [
  { id: 'pre', n: 'Pré-saison', from: '2026-12-21', to: '2027-01-05', goal: 'Lancer les habitudes (assiette, pas, sommeil), découvrir les séances, passer les fêtes sans prendre.' },
  { id: 'lan', n: 'Lancement', from: '2027-01-06', to: '2027-01-10', goal: "T'installer au Maroc et faire les tests de départ." },
  { id: 'p1', n: 'Phase 1 · Réveil', from: '2027-01-11', to: '2027-02-07', goal: 'Perte régulière, 10 000 pas, force de base, corde 3 fois par semaine. Zéro pivot.', boss: 1 },
  { id: 'p2', n: 'Phase 2 · Accélération', from: '2027-02-08', to: '2027-03-07', goal: 'Corde en blocs plus longs, charges plus lourdes pour garder le muscle.', boss: 2 },
  { id: 'p3', n: 'Phase 3 · Intensité', from: '2027-03-08', to: '2027-04-04', goal: 'Corde 15-20 min d\'affilée, fins de séance plus soutenues.', boss: 3 },
  { id: 'p4', n: 'Phase 4 · Sprint final', from: '2027-04-05', to: '2027-04-25', goal: 'Corde jusqu\'à 30 min, on tient tout, tests finaux.', boss: 4 },
];
function phaseOf(s) { return PHASES.find(p => s >= p.from && s <= p.to) || null; }

// Ligne de route : de w0 le 21 décembre à 58 kg le 25 avril, à pourcentage constant.
function routeKg(s, w0) { const n = Math.min(Math.max(diffD(PROG_START, s), 0), 125); return w0 * Math.pow(TARGET / w0, n / 125); }
function weeklyRate(w0) { return (1 - Math.pow(TARGET / w0, 7 / 125)) * 100; }

// ---------- Séances ----------
const SES = {
  A: { n: 'Force corps entier 1', dur: '60 min', int: 'intense', hard: true },
  K: { n: 'Kettlebell brûle-graisse', dur: '60 min', int: 'modéré à intense', hard: true },
  M: { n: 'Bloc genou + corde + cardio', dur: '60 min', int: 'modéré', rope: true },
  C: { n: 'Force corps entier 2', dur: '60 min', int: 'intense', hard: true },
  Z: { n: 'Cardio long + mobilité', dur: '60 min', int: 'facile' },
  P: { n: 'Plage ou plein air', dur: '60-75 min', int: 'modéré' },
  R: { n: 'Corde du soir', dur: '15-35 min', int: 'modéré', rope: true },
  W: { n: 'Marche rapide', dur: '30-40 min', int: 'facile' },
  W45: { n: 'Marche + mobilité', dur: '55 min', int: 'facile' },
  W30: { n: 'Marche libre (facultative)', dur: '30 min', int: 'facile', opt: true },
  CD1: { n: 'Corde découverte + marche', dur: '40 min', int: 'modéré', rope: true },
  CD2: { n: 'Corde + cardio sans impact', dur: '40 min', int: 'modéré', rope: true },
  TRV: { n: 'Voyage : marche', dur: '20-30 min', int: 'facile' },
  TM0: { n: 'Tests de départ + cardio', dur: '60 min', int: 'modéré', rope: true },
  SANS: { n: 'Version sans salle', dur: '50 min', int: 'modéré' },
  AH: { n: 'Force maison 1 (kettlebell 16 kg)', dur: '55 min', int: 'intense', hard: true },
  KH: { n: 'Kettlebell maison', dur: '50 min', int: 'modéré à intense', hard: true },
  CH: { n: 'Force maison 2 (kettlebell 16 kg)', dur: '55 min', int: 'intense', hard: true },
  RL: { n: 'Corde du soir · légère', dur: '30 min', int: 'modéré', rope: true },
  RP: { n: 'Corde du soir · plus', dur: '30 min', int: 'modéré', rope: true },
};
const CODE = { A: 'A', K: 'K', M: 'M', C: 'C', Z: 'Z', P: 'P', R: 'Corde', W: 'Marche', W45: 'Marche', W30: 'Marche', CD1: 'Corde', CD2: 'Corde', TRV: 'Voyage', TM0: 'Tests', SANS: 'Sans salle', AH: 'A · maison', KH: 'K · maison', CH: 'C · maison', RL: 'Corde', RP: 'Corde' };

const PRE = {
  '2026-12-21': { am: 'AH', pm: 'RL', disc: 1, note: 'Pesée, tour de taille et tour de hanches. Séance de force à la maison, en découverte. Ce soir : première corde, puis première routine du soir.' },
  '2026-12-22': { am: 'W45', pm: 'RP' },
  '2026-12-23': { am: 'KH', pm: 'RL', disc: 1, note: 'Séance kettlebell à la maison, en découverte.' },
  '2026-12-24': { am: 'W45', pm: 'RL', note: 'Réveillon : fais la corde avant de partir, ou la version 10 minutes. Règles des fêtes : une assiette, pas de resservie, un dessert.' },
  '2026-12-25': { am: 'W30', pm: 'RP', note: 'Noël : repos ou marche de 30 min le matin, corde le soir.' },
  '2026-12-26': { am: 'CH', pm: 'RL', disc: 1, note: 'Séance de force 2 à la maison, en découverte.' },
  '2026-12-27': { rest: 1 },
  '2026-12-28': { am: 'AH', pm: 'RL' },
  '2026-12-29': { am: 'W45', pm: 'RP' },
  '2026-12-30': { am: 'KH', pm: 'RL' },
  '2026-12-31': { am: 'W45', pm: 'RL', note: 'Réveillon : fais la corde avant de partir, ou la version 10 minutes. Règles des fêtes.' },
  '2027-01-01': { am: 'W30', pm: 'RP', note: 'Jour de l\'an : repos ou marche de 30 min le matin, corde le soir.' },
  '2027-01-02': { am: 'CH', pm: 'RL' },
  '2027-01-03': { rest: 1 },
  '2027-01-04': { am: 'AH', pm: 'RL', light: 1, note: 'Séance de force à la maison, en version allégée.' },
  '2027-01-05': { am: 'W45', pm: 'RP', note: 'Jour des valises. Dernière corde avant le Maroc : demain, pas de corde.' },
  '2027-01-06': { am: 'TRV', note: 'Pèse-toi sur la balance du Maroc dès que possible (Réglages > changement de balance si ce n\'est pas la tienne).' },
  '2027-01-07': { am: 'A', knee: 'k0', note: 'Tests du genou 1 à 4, puis séance A avec une réserve de 3.' },
  '2027-01-08': { am: 'TM0', note: 'Tests de mobilité, test de corde (durée maximale sans pause), puis 30 min de cardio sans impact.' },
  '2027-01-09': { am: 'P' },
  '2027-01-10': { rest: 1, note: 'Tes charges de départ en salle sont celles de la séance A de jeudi. Pour K et C, tu les trouves en S1, avec une réserve de 3.' },
};
// Tests fixes du vendredi (mobilité le matin, corde le soir)
const FRI_TESTS = { '2027-02-05': 1, '2027-03-05': 2, '2027-04-02': 3, '2027-04-23': 4 };
// Tests du genou : portes vers les étapes de pivots
const KNEE_TESTS = [
  { id: 'k0', date: '2027-01-07', n: 'Tests de départ', tests: [1, 2, 3, 4] },
  { id: 'k1', date: '2027-02-03', n: 'Test 1', tests: [1, 2, 3, 4, 5, 6], gate: 1, opens: 'pivots lents' },
  { id: 'km', date: '2027-02-17', n: 'Mini-test', tests: [5, 6, 7, 8], gate: 2, opens: 'pivots rapides' },
  { id: 'k2', date: '2027-03-03', n: 'Test 2', tests: [1, 2, 3, 4, 5, 6, 7, 8], gate: 3, opens: 'pivots en jeu' },
  { id: 'k3', date: '2027-03-31', n: 'Test 3', tests: [1, 2, 3, 4, 5, 6, 7, 8], gate: 4, opens: 'matchs complets' },
  { id: 'kf', date: '2027-04-21', n: 'Test final', tests: [1, 2, 3, 4, 5, 6, 7, 8] },
];
const KT = {
  1: { n: 'Leg extension à une jambe', m: 'charge max pour 10 répétitions propres', u: 'kg' },
  2: { n: 'Squat sur une jambe jusqu\'à un banc', m: 'répétitions propres, genou dans l\'axe', u: 'rép.' },
  3: { n: 'Mollet sur une jambe (1 s / 1 s)', m: 'répétitions', u: 'rép.' },
  4: { n: 'Portée avant en équilibre', m: 'distance', u: 'cm' },
  5: { n: 'Saut en longueur sur une jambe', m: 'meilleur de 3, réception tenue 2 s', u: 'cm' },
  6: { n: 'Triple saut sur une jambe', m: 'meilleur de 2, réception tenue', u: 'cm' },
  7: { n: 'Triple saut croisé (ligne de 15 cm)', m: 'meilleur de 2, réception tenue', u: 'cm' },
  8: { n: 'Sauts latéraux 30 s (bandes à 40 cm)', m: 'passages propres', u: 'pass.' },
};
const MOB_T = [
  { id: 'ankG', n: 'Chevilles · genou au mur, gauche', u: 'cm', up: 1 }, { id: 'ankD', n: 'Chevilles · genou au mur, droite', u: 'cm', up: 1 },
  { id: 'sr', n: 'Ischios et dos · doigts-orteils (négatif si tu ne touches pas)', u: 'cm', up: 1 },
  { id: 'bfG', n: 'Hanches · papillon, genou-sol gauche', u: 'cm', up: 0 }, { id: 'bfD', n: 'Hanches · papillon, genou-sol droit', u: 'cm', up: 0 },
  { id: 'st', n: 'Hanches · écart entre les talons', u: 'cm', up: 1 },
  { id: 'shG', n: 'Épaules · main gauche en haut (chevauchement +)', u: 'cm', up: 1 }, { id: 'shD', n: 'Épaules · main droite en haut (chevauchement +)', u: 'cm', up: 1 },
];
const VOLLEY = [
  { st: 0, ok: 'Passes, manchettes, service, attaque sur place ou avec élan en ligne droite, réception sur deux pieds', no: 'Pivots, changements de direction brusques, plongeons, matchs' },
  { st: 1, ok: 'Déplacements latéraux lents, échanges à deux', no: 'Déplacements rapides, matchs' },
  { st: 2, ok: 'Déplacements rapides prévus, attaques et contres en exercice', no: 'Jeu imprévu, matchs' },
  { st: 3, ok: 'Jeu à 2 contre 2 sur un demi-terrain, puis 1 à 2 sets', no: 'Matchs complets' },
  { st: 4, ok: 'Matchs complets', no: '—' },
];

// Exercices : eq h = haltères (+2 kg), kb = kettlebell (taille au-dessus, +4 kg), m = machine ou barre (+5 kg), bw = poids du corps
const EX = {
  bss: { n: 'Split squat bulgare (haltères)', eq: 'h', uni: 1, easy: 'Split squat, pied arrière au sol', rep: ['Fente arrière avec haltères', 'Split squat, pied arrière au sol'] },
  dch: { n: 'Développé couché haltères', eq: 'h', easy: 'Pompes, mains sur un banc', rep: ['Développé à la machine', 'Pompes'] },
  row1: { n: 'Rowing haltère à un bras', eq: 'h', side: 'par bras', easy: 'Charge plus légère', rep: ['Rowing à la poulie', 'Rowing inversé sous une barre'] },
  lext: { n: 'Leg extension à une jambe, descente en 3 s', eq: 'm', uni: 1, easy: 'Charge plus légère', rep: ['Chaise contre le mur sur une jambe (30 s)', 'Spanish squat avec élastique'] },
  plank: { n: 'Planche', eq: 'bw', unit: 's', easy: 'Sur les genoux', rep: ['Dead bug', 'Pallof press'] },
  rdl: { n: 'Soulevé de terre roumain haltères', eq: 'h', easy: 'Amplitude réduite', rep: ['Soulevé de terre roumain kettlebell', 'Hip thrust'] },
  mil: { n: 'Développé militaire haltères, assis', eq: 'h', easy: 'Charge plus légère', rep: ['Développé militaire kettlebell', 'Pompes en V (pike)'] },
  hex: { n: 'Soulevé de terre à la barre hexagonale', eq: 'm', easy: 'Soulevé de terre kettlebell', rep: ['Soulevé de terre sumo avec kettlebell', 'Hip thrust lourd'] },
  step: { n: 'Step-up sur un banc (genou à 90°), haltères', eq: 'h', uni: 1, easy: 'Banc plus bas, sans charge', rep: ['Fente avant', 'Split squat'] },
  lat: { n: 'Tirage vertical à la poulie', eq: 'm', easy: 'Charge plus légère', rep: ['Tractions avec élastique', 'Rowing à la poulie'] },
  hip: { n: 'Hip thrust (barre ou machine)', eq: 'm', easy: 'Pont fessier au sol', rep: ['Pont fessier sur une jambe', 'Soulevé de terre roumain'] },
  push: { n: 'Pompes', eq: 'bw', easy: 'Mains sur un banc', rep: ['Développé couché haltères', 'Pompes mains sur un banc'] },
  lcurl: { n: 'Leg curl à la machine', eq: 'm', easy: 'Charge plus légère', rep: ['Pont des ischios, pieds sur un banc', 'Soulevé de terre roumain'] },
  calf: { n: 'Mollets à une jambe sur une marche', eq: 'bw', uni: 1, easy: 'À deux jambes', rep: ['Mollets à la presse', 'Mollets assis'] },
  // Pré-saison à la maison : kettlebell de 16 kg, poids du corps
  hbss: { n: 'Split squat bulgare, pied arrière sur une chaise, kettlebell en goblet', eq: 'kb', fix: 16, uni: 1, easy: 'Split squat, pied arrière au sol, sans charge', rep: ['Fente arrière avec la kettlebell', 'Split squat, pied arrière au sol'] },
  hpush: { n: 'Pompes', eq: 'bw', easy: 'Mains sur une chaise ou le canapé', rep: ['Pompes mains sur une chaise', 'Développé au sol avec la kettlebell, par bras'] },
  hrow: { n: 'Rowing kettlebell à un bras, main sur une chaise', eq: 'kb', fix: 16, side: 'par bras', easy: 'Moins de répétitions', rep: ['Rowing kettlebell à deux mains, buste penché', 'Rowing inversé sous une table solide'] },
  hsl: { n: 'Soulevé de terre roumain sur une jambe, kettlebell', eq: 'kb', fix: 16, uni: 1, easy: 'Une main contre le mur, ou sur deux jambes', rep: ['Soulevé de terre roumain à deux jambes, kettlebell', 'Pont fessier sur une jambe'] },
  hpress: { n: 'Développé militaire kettlebell à un bras', eq: 'kb', fix: 16, side: 'par bras', easy: 'À genoux, ou moins de répétitions', rep: ['Pompes en V (pike)', 'Pompes mains sur une chaise'] },
  hglute: { n: 'Pont fessier sur une jambe', eq: 'bw', uni: 1, easy: 'Pont fessier à deux jambes', rep: ['Pont fessier à deux jambes, kettlebell sur les hanches', 'Hip thrust au sol, épaules sur le canapé'] },
  hplank: { n: 'Planche', eq: 'bw', unit: 's', easy: 'Sur les genoux', rep: ['Dead bug', 'Planche sur les genoux'] },
  hdl: { n: 'Soulevé de terre sumo kettlebell, descente en 3 s', eq: 'kb', fix: 16, easy: 'Kettlebell posée sur une marche (amplitude réduite)', rep: ['Soulevé de terre roumain kettlebell', 'Pont fessier, kettlebell sur les hanches'] },
  hstep: { n: 'Step-up sur une chaise solide, kettlebell en goblet', eq: 'kb', fix: 16, uni: 1, easy: 'Marche plus basse, sans charge', rep: ['Fente arrière avec la kettlebell', 'Split squat avec la kettlebell'] },
  hrow2: { n: 'Rowing kettlebell à deux mains, buste penché', eq: 'kb', fix: 16, easy: 'Moins de répétitions', rep: ['Rowing kettlebell à un bras, main sur une chaise', 'Rowing inversé sous une table solide'] },
  hhip: { n: 'Hip thrust au sol, épaules sur le canapé, kettlebell sur les hanches', eq: 'kb', fix: 16, easy: 'Pont fessier au sol, sans charge', rep: ['Pont fessier sur une jambe', 'Soulevé de terre roumain kettlebell'] },
  hcurl: { n: 'Leg curl glissé, talons sur une serviette', eq: 'bw', easy: 'Seulement le retour des jambes, lentement', rep: ['Pont des ischios, pieds sur une chaise', 'Soulevé de terre roumain sur une jambe'] },
  hcalf: { n: 'Mollets à une jambe sur une marche', eq: 'bw', uni: 1, easy: 'À deux jambes', rep: ['Mollets à deux jambes sur une marche', 'Mollets à une jambe, au sol'] },
};
const INC = { h: 2, kb: 4, m: 5, bw: 0 };
const CIRCUIT_REP = {
  'Goblet squat × 10': ['Squat assis sur un banc × 10', 'Presse à deux jambes × 10'],
  'Fente arrière kettlebell × 8 par jambe': ['Step-up × 8 par jambe', 'Split squat × 8 par jambe'],
  'Marche du fermier sur 30 m': ['Marche avec une seule kettlebell sur 30 m', 'Tenue de kettlebells immobile 30 s'],
  'Swing': ['Soulevé de terre kettlebell rapide', 'Hip thrust'],
  'Marche du fermier : 30 s par main': ['Tenue de la kettlebell immobile, 30 s par main', 'Planche 30 s'],
};
const CARDIO_REP = { cordeM: ['Marche rapide dehors (même durée)', 'Marche sur place, genoux montés lentement (même format)'], marche: ['Marche rapide dehors', 'Marche sur place, genoux montés'], corde: ['Vélo en intervalles (même format)', 'Elliptique en intervalles (même format)'], cardio: ['Vélo', 'Elliptique', 'Rameur', 'Marche sur tapis incliné'] };

// Corde : format de la semaine (table 6.1)
const ROPE = {
  1: [10, 30, 30], 2: [12, 30, 30], 3: [12, 40, 20], 4: [10, 30, 30], 5: [6, 90, 30], 6: [5, 120, 60], 7: [4, 180, 60], 8: [4, 120, 60],
  9: [3, 300, 90], 10: [3, 360, 60], 11: [2, 600, 120], 12: [2, 360, 60], 13: [2, 720, 120], 14: [3, 540, 60], 15: [2, 600, 120],
};
function fSec(s) { s = Math.round(s); if (s < 60) return s + ' s'; const m = Math.floor(s / 60), r = s % 60; return m + ' min' + (r ? ' ' + String(r).padStart(2, '0') : ''); }
// Corde du soir de pré-saison (§ 4.1) : 30 min, la corde tourne peu, puis marche sur place
function preRope(code, s) {
  if (code === 'RL') return { r: 12, on: 20, off: 100, lo: 'Saute', lf: 'Marche sur place' };
  return s < '2026-12-28' ? { r: 16, on: 20, off: 70, lo: 'Saute', lf: 'Marche sur place' } : { r: 16, on: 30, off: 60, lo: 'Saute', lf: 'Marche sur place' };
}
function ropeFmt(code, w, isWed) {
  if (code === 'CD1') return { r: 5, on: 30, off: 30 };
  if (code === 'CD2') return { r: 6, on: 30, off: 30 };
  if (isWed && w >= 9) return { r: 10, on: 60, off: 30, lo: 'Soutenu', lf: 'Lent' };
  const f = ROPE[Math.max(1, Math.min(15, w))]; return { r: f[0], on: f[1], off: f[2] };
}
function ropeTxt(f) { return f.r + ' × ' + fSec(f.on) + ' / ' + fSec(f.off) + (f.lo ? ' (' + f.lo.toLowerCase() + ' / ' + f.lf.toLowerCase() + ')' : ''); }
function ropePh(f, half) {
  const r = half ? Math.ceil(f.r / 2) : f.r, ph = [{ l: 'Prêt', s: 5, k: 'prep' }];
  for (let i = 0; i < r; i++) { ph.push({ l: f.lo || 'Saute', s: f.on, k: 'on', n: (i + 1) + '/' + r }); if (i < r - 1) ph.push({ l: f.lf || 'Repos', s: f.off, k: 'off' }); }
  return ph;
}

// Mobilité du soir (§ 8)
const MOB = [
  { n: 'Respiration au sol, jambes sur une chaise', t: 'Inspire 4 s, expire 6-8 s.', s: [60] },
  { n: 'Chat-vache lent', t: 'Dos.', s: [60] },
  { n: 'Fente basse, genou arrière sur un coussin, bras levé', t: 'Hanches (avant).', s: [45, 45], sides: 1 },
  { n: '90/90 au sol : passer d\'un côté à l\'autre', t: 'Hanches (rotation).', s: [60] },
  { n: '90/90 tenu', t: 'Hanches (rotation).', s: [30, 30], sides: 1 },
  { n: 'Ischios : allongé, jambe tendue tirée avec une serviette', t: 'Ischios.', s: [45, 45], sides: 1 },
  { n: 'Genou vers le mur, talon au sol', t: '10 répétitions, puis 30 s tenu.', s: [45, 45], sides: 1 },
  { n: 'Fessier en forme de 4, allongé', t: 'Cheville posée sur le genou opposé.', s: [45, 45], sides: 1 },
  { n: 'Rotation du buste couché sur le côté (open book)', t: '8 par côté.', s: [40, 40], sides: 1 },
  { n: 'Étirement des épaules : à genoux, mains sur le lit', t: 'Poitrine vers le sol.', s: [45] },
  { n: 'Posture de l\'enfant', t: 'Respiration lente.', s: [60] },
];
const MOB_SHORT = [0, 2, 5, 6, 10];
function mobPh(short) {
  const ph = [{ l: 'Prêt', s: 5, k: 'prep' }];
  MOB.forEach((m, i) => {
    if (short && !MOB_SHORT.includes(i)) return;
    m.s.forEach((s, j) => ph.push({ l: m.n + (m.sides ? (j ? ' · droite' : ' · gauche') : ''), s: short && m.sides ? 30 : s, k: 'on', t: m.t }));
  });
  return ph;
}

// Séries selon la période (§ 5.1)
function scheme(w, b, light, rirPlus) {
  let s = b.s, r = b.r, rir = b.rir || '2';
  if (w <= 2) rir = '3-4'; else if (w === 3 && b.main) rir = '2-3';
  if (b.main) { if (w >= 5 && w <= 8) { s = 3; r = '6-8'; rir = '2'; } else if (w >= 9 && w <= 12) { s = 4; r = '5-6'; rir = '2'; } else if (w >= 13) { s = 3; r = '5-6'; rir = '2'; } }
  if (DELOAD.includes(w)) { s = 2; rir = '3-4'; }
  if (light) { s = Math.max(1, s - 1); rir = '3 ou plus'; }
  else if (rirPlus) rir = rir + ' (+1 cette semaine)';
  return { s, r, rir };
}
function topRep(r) { const m = String(r).match(/(\d+)(?!.*\d)/); return m ? +m[1] : 10; }

// Bloc genou du mercredi (§ 6.2)
const KB = {
  pre: ['Équilibre sur une jambe · 3 × 30 s par jambe', 'Descentes de marche lentes · 3 × 8, jambe opérée'],
  s1: ['Réceptions deux pieds depuis une marche de 20 cm, tenues 3 s · 3 × 5', 'Saut sur une box basse de 30 cm · 3 × 4'],
  s2: ['Réceptions deux pieds depuis une marche de 20 cm, tenues 3 s · 3 × 5', 'Saut sur une box basse de 30 cm · 3 × 4', 'Petits rebonds deux pieds · 2 × 15', 'Saut en longueur deux pieds à 70 %, réception tenue · 3 × 3'],
  s3: ['Réceptions deux pieds depuis une marche de 20 cm, tenues 3 s · 3 × 5', 'Petits rebonds deux pieds · 2 × 15', 'Saut en longueur deux pieds à 70 %, réception tenue · 3 × 3', 'Saut court vers l\'avant sur une jambe, tenu 2 s · 3 × 4 par jambe, jambe opérée d\'abord'],
  piv1: ['Changements de direction prévus à 45° puis 90°, à 50 % de vitesse', 'Pas chassés et pas croisés lents', 'Bonds latéraux deux pieds · 3 × 10', 'Bond de patineur tenu · 3 × 4 par côté'],
  piv2: ['Changements de direction à 45-90°, à 75-90 % de vitesse, navette 5-10-5', 'Saut latéral sur une jambe, tenu · 3 × 4', 'Triple saut sur une jambe · 3 × 2'],
  piv3: ['Changements de direction au signal (un ami, une appli)', 'Drop jump sur une jambe depuis 20 cm · 3 × 4', 'Petits rebonds sur une jambe · 3 × 10'],
  ent: ['Une réception tenue', 'Un saut latéral tenu', 'Un pivot en réaction'],
};
const KB_GOOD = 'Réception bonne : silencieuse, genou au-dessus du pied, buste penché vers l\'avant, tenue 2 s. Sinon, on ne monte pas d\'étape.';
function kneeBlock(w, stage) {
  if (w <= 0) return { k: 'pre', items: KB.pre };
  let k = w === 1 ? 's1' : w === 2 ? 's2' : w <= 4 ? 's3' : w <= 6 ? 'piv1' : w <= 8 ? 'piv2' : w <= 12 ? 'piv3' : 'ent';
  const need = { piv1: 1, piv2: 2, piv3: 3, ent: 3 }[k] || 0, held = need > stage;
  if (held) k = stage >= 2 ? 'piv2' : stage >= 1 ? 'piv1' : 's3';
  return { k, items: KB[k], half: DELOAD.includes(w), held };
}
