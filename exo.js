// Livre d'exos : un schéma par exercice (bonhomme de profil, tourné vers la droite),
// les points clés, l'erreur fréquente et un lien vers des vidéos d'exemple.
// Angles en degrés : 0 = vers le bas, 90 = vers l'avant (droite), 180 = vers le haut, -90 = vers l'arrière.
// Pose : t = bassin → épaules ; l1/l2 = [cuisse, tibia, pied] ; a1/a2 = [bras, avant-bras].
// 1 = côté proche (jambe ou bras de travail, en couleur vive), 2 = côté éloigné (plus pâle).
const XS = { t: 30, n: 2, hr: 7, ua: 18, fa: 16, th: 24, sh: 24, ft: 8 };
const XW = 150, XH = 146, XG = 136;
const xr = d => d * Math.PI / 180;
const xv = (p, a, l) => [p[0] + Math.sin(xr(a)) * l, p[1] + Math.cos(xr(a)) * l];
function xJoints(P) {
  const J = { hip: [0, 0] };
  J.sh = xv(J.hip, P.t, XS.t);
  J.hd = xv(J.sh, P.t + (P.hd || 0), XS.n + XS.hr);
  [1, 2].forEach(i => {
    const L = P['l' + i] || P.l1, A = P['a' + i] || P.a1, fa = P['fa' + i] != null ? P['fa' + i] : XS.fa;
    const fo = L[2] == null ? 90 : L[2];
    J['k' + i] = xv(J.hip, L[0], XS.th); J['an' + i] = xv(J['k' + i], L[1], XS.sh);
    J['t' + i] = xv(J['an' + i], fo, XS.ft); J['he' + i] = xv(J['an' + i], fo + 180, 2.5);
    J['e' + i] = xv(J.sh, A[0], XS.ua); J['w' + i] = xv(J['e' + i], A[1], fa);
  });
  J.w = [(J.w1[0] + J.w2[0]) / 2, (J.w1[1] + J.w2[1]) / 2];
  return J;
}
const XKB = { r: 5.5 };
function xPanel(P, ox) {
  const J = xJoints(P), props = P.p || [];
  // Point bas : touche le sol (ou le dessus de la marche si lift)
  let low;
  if (P.on) low = J[P.on][1];
  else {
    const pts = ['t1', 't2', 'he1', 'he2', 'an1', 'an2', 'k1', 'k2', 'w1', 'w2', 'e1', 'e2', 'hip', 'sh'];
    low = Math.max(...pts.map(k => J[k][1]));
    if (!P.lie) low = Math.max(low, J.hd[1] + XS.hr);
    props.forEach(q => { if (q.k === 'kb' && q.floor) low = Math.max(low, J[q.at || 'w'][1] + (q.o ? q.o[1] : 7.5) + XKB.r); });
  }
  const xs = Object.keys(J).map(k => J[k][0]), minx = Math.min(...xs, J.hd[0] - XS.hr), maxx = Math.max(...xs, J.hd[0] + XS.hr);
  const dx = ox + XW / 2 - (minx + maxx) / 2 + (P.x || 0), dy = XG - (P.lift || 0) - low;
  Object.keys(J).forEach(k => { J[k] = [J[k][0] + dx, J[k][1] + dy]; });
  const f = n => n.toFixed(1), L = (a, b, c, w, o) => '<line x1="' + f(a[0]) + '" y1="' + f(a[1]) + '" x2="' + f(b[0]) + '" y2="' + f(b[1]) + '" stroke="' + c + '" stroke-width="' + (w || 4.5) + '" stroke-linecap="round"' + (o ? ' opacity="' + o + '"' : '') + '/>';
  const PR = 'var(--mute)';
  let back = '', front = '';
  props.forEach(q => {
    const at = q.at ? J[q.at] : null;
    if (q.k === 'bench' || q.k === 'box') {
      const ref = q.under ? J[q.under] : null, w = q.w || 26;
      const top = q.h != null ? XG - q.h : ref[1] + (q.gap != null ? q.gap : 3.5);
      const cx = (ref ? ref[0] : J[q.of || 'hip'][0]) + (q.dx || 0);
      if (q.k === 'box') back += '<rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="' + w + '" height="' + f(XG - top) + '" rx="2" fill="rgba(163,170,187,.16)" stroke="' + PR + '" stroke-width="1.5"/>';
      else back += '<rect x="' + f(cx - w / 2) + '" y="' + f(top) + '" width="' + w + '" height="4" rx="2" fill="' + PR + '"/>' + L([cx - w / 2 + 3, top + 4], [cx - w / 2 + 3, XG], PR, 2) + L([cx + w / 2 - 3, top + 4], [cx + w / 2 - 3, XG], PR, 2) + (q.backrest ? L([cx - w / 2 + 1, top], [cx - w / 2 - 3, top - q.backrest], PR, 3) : '');
    } else if (q.k === 'wall') {
      const x = J[q.of][0] + (q.dx || 0);
      back += L([x, XG], [x, XG - 100], PR, 3);
    } else if (q.k === 'towel') {
      back += '<rect x="' + f(at[0] - 7) + '" y="' + f(XG - 3) + '" width="14" height="3" rx="1" fill="var(--cyan)" opacity=".7"/>';
    } else if (q.k === 'strap') {
      front += L(J[q.from], J[q.to], 'var(--cyan)', 1.8, .9);
    } else if (q.k === 'cable') {
      const top = [at[0] + (q.dx || 0), 8];
      back += L(at, top, PR, 1.5) + '<circle cx="' + f(top[0]) + '" cy="' + f(top[1]) + '" r="3.5" fill="none" stroke="' + PR + '" stroke-width="1.5"/>';
      front += L([at[0] - 9, at[1]], [at[0] + 9, at[1]], PR, 3);
    } else if (q.k === 'pad') {
      const o = q.o || [0, 0];
      back += '<rect x="' + f(at[0] + o[0] - 4) + '" y="' + f(at[1] + o[1] - 4) + '" width="8" height="8" rx="3" fill="' + PR + '" opacity=".8"/>';
    } else if (q.k === 'rope') {
      const w = J.w, hd = J.hd;
      if (q.m === 'over') front += '<path d="M' + f(w[0]) + ' ' + f(w[1]) + ' C' + f(w[0] - 20) + ' ' + f(w[1] - 20) + ' ' + f(hd[0] - 22) + ' ' + f(hd[1] - 24) + ' ' + f(hd[0] + 2) + ' ' + f(hd[1] - 15) + '" fill="none" stroke="var(--cyan)" stroke-width="1.8"/>';
      else front += '<path d="M' + f(w[0]) + ' ' + f(w[1]) + ' C' + f(w[0] + 22) + ' ' + f(w[1] + 18) + ' ' + f(J.t1[0] + 16) + ' ' + f(XG + 2) + ' ' + f(J.t1[0] - 6) + ' ' + f(XG + 2) + '" fill="none" stroke="var(--cyan)" stroke-width="1.8"/>';
    } else if (q.k === 'kb') {
      const o = q.o || [0, 7.5], c = [at[0] + o[0], at[1] + o[1]];
      front += '<path d="M' + f(c[0] - 3.6) + ' ' + f(c[1] - 3.5) + ' Q' + f(c[0]) + ' ' + f(c[1] - 11) + ' ' + f(c[0] + 3.6) + ' ' + f(c[1] - 3.5) + '" fill="none" stroke="var(--orange)" stroke-width="2"/><circle cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + XKB.r + '" fill="var(--orange)"/>';
    } else if (q.k === 'db') {
      const o = q.o || [0, 0];
      front += '<circle cx="' + f(at[0] + o[0]) + '" cy="' + f(at[1] + o[1]) + '" r="4.2" fill="' + PR + '"/>';
    } else if (q.k === 'plate') {
      front += '<circle cx="' + f(at[0]) + '" cy="' + f(at[1]) + '" r="10" fill="none" stroke="' + PR + '" stroke-width="2.5"/><circle cx="' + f(at[0]) + '" cy="' + f(at[1]) + '" r="2" fill="' + PR + '"/>';
    } else if (q.k === 'arr') {
      const a = at, b = xv(a, q.a, q.l || 14), h1 = xv(b, q.a + 150, 5), h2 = xv(b, q.a - 150, 5);
      front += L(xv(a, q.a, 4), b, 'var(--pink)', 2) + L(b, h1, 'var(--pink)', 2) + L(b, h2, 'var(--pink)', 2);
    }
  });
  const C1 = 'var(--lime)', C2 = 'rgba(198,255,51,.38)', CB = 'var(--ink)';
  const limb = i => {
    const c = i === 1 ? C1 : C2;
    return { leg: L(J.hip, J['k' + i], c) + L(J['k' + i], J['an' + i], c) + L(J['he' + i], J['t' + i], c, 3.5), arm: L(J.sh, J['e' + i], i === 1 ? CB : 'rgba(243,245,249,.38)', 4) + L(J['e' + i], J['w' + i], i === 1 ? CB : 'rgba(243,245,249,.38)', 4) };
  };
  const b = P.bend || 0, mid = [(J.hip[0] + J.sh[0]) / 2, (J.hip[1] + J.sh[1]) / 2], ang = Math.atan2(J.sh[1] - J.hip[1], J.sh[0] - J.hip[0]);
  const ctl = [mid[0] - Math.sin(ang) * b, mid[1] + Math.cos(ang) * b];
  const torso = '<path d="M' + f(J.hip[0]) + ' ' + f(J.hip[1]) + ' Q' + f(ctl[0]) + ' ' + f(ctl[1]) + ' ' + f(J.sh[0]) + ' ' + f(J.sh[1]) + '" fill="none" stroke="' + CB + '" stroke-width="5.5" stroke-linecap="round"/>';
  const head = '<circle cx="' + f(J.hd[0]) + '" cy="' + f(J.hd[1]) + '" r="' + XS.hr + '" fill="var(--bg)" stroke="' + CB + '" stroke-width="3"/>';
  const l1 = limb(1), l2 = limb(2);
  return back + l2.leg + l2.arm + torso + head + l1.leg + front + l1.arm + (P.lab ? '<text x="' + f(ox + XW / 2) + '" y="12" text-anchor="middle" font-size="10" fill="var(--mute)" font-family="system-ui,sans-serif">' + P.lab + '</text>' : '');
}
function exoSvg(key, o) {
  const E = EXO[key]; if (!E) return '';
  o = o || {};
  const F = o.one != null ? [Object.assign({}, E.f[o.one], { lab: '' })] : E.f;
  const n = F.length, W = n * XW + (n - 1) * 14;
  let s = '<svg viewBox="' + (o.one != null ? '8 18 134 ' + (XH - 18) : '0 0 ' + W + ' ' + XH) + '" role="img" aria-label="Schéma : ' + E.n.replace(/"/g, '') + '" style="width:100%;height:auto;max-width:' + (o.one != null ? 'none' : n * 220 + 'px') + ';display:block;margin:0 auto">';
  F.forEach((P, i) => {
    const ox = i * (XW + 14);
    s += '<line x1="' + (ox + 4) + '" y1="' + XG + '" x2="' + (ox + XW - 4) + '" y2="' + XG + '" stroke="var(--line)" stroke-width="2"/>';
    s += xPanel(P, ox);
    if (i < n - 1) s += '<path d="M' + (ox + XW - 2) + ' ' + (XH / 2) + ' l10 0 m-4 -4 l4 4 l-4 4" fill="none" stroke="var(--mute)" stroke-width="2" stroke-linecap="round"/>';
  });
  return s + '</svg>';
}

// Poses réutilisées
const XP = {
  stand: { t: 180, l1: [0, 0], a1: [0, 0] },
  goblet: [22, 165],
  hang: [0, 0],
};
const KB_G = { k: 'kb', at: 'w', o: [1.5, 7] };
const KB_H = { k: 'kb', at: 'w', o: [0, 7.5] };

const EXO = {
  // ---------- Jambes et fessiers ----------
  bss: {
    n: 'Split squat bulgare', g: 'Jambes et fessiers', yt: 'split squat bulgare technique',
    f: [{ lab: 'Départ', t: 178, l1: [14, 6], l2: [-22, -88, -100], a1: XP.goblet, p: [KB_G, { k: 'bench', under: 't2', w: 22, dx: -4, gap: 1 }] },
        { lab: 'Arrivée', t: 170, l1: [82, -8], l2: [-12, -140, -110], a1: XP.goblet, p: [KB_G, { k: 'bench', under: 't2', w: 22, dx: -4, gap: 1 }] }],
    c: ['Pied arrière posé sur la chaise (le dessus du pied), pied avant assez loin devant.', 'Descends droit vers le bas, jusqu\'à ce que le genou arrière frôle le sol.', 'Le genou avant reste dans l\'axe du pied, il ne rentre pas vers l\'intérieur.', 'Remonte en poussant dans le talon avant. Jambe opérée d\'abord.'],
    e: 'Pied avant trop près : le talon décolle et le genou part loin devant.',
  },
  ss: {
    n: 'Split squat', g: 'Jambes et fessiers', yt: 'split squat technique',
    f: [{ lab: 'Départ', t: 180, l1: [20, 0], l2: [-28, -30, 40], a1: XP.hang },
        { lab: 'Arrivée', t: 178, l1: [80, -8], l2: [-8, -100, 20], a1: XP.hang }],
    c: ['Un grand pas : pied avant à plat, talon arrière décollé.', 'Descends à la verticale, le genou arrière vers le sol.', 'Buste droit, regard devant.', 'Remonte en poussant dans le pied avant.'],
    e: 'Avancer le buste au lieu de descendre : on charge le genou au lieu des fessiers.',
  },
  lunge: {
    n: 'Fente arrière', g: 'Jambes et fessiers', yt: 'fente arrière kettlebell goblet',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: XP.goblet, p: [KB_G] },
        { lab: 'Arrivée', t: 176, l1: [80, -8], l2: [-8, -100, 20], a1: XP.goblet, p: [KB_G] }],
    c: ['Debout pieds joints, la kettlebell contre la poitrine.', 'Recule une jambe d\'un grand pas et descends le genou arrière vers le sol.', 'Le poids reste sur le pied avant.', 'Pousse dans le pied avant pour revenir pieds joints.'],
    e: 'Petit pas en arrière : le genou avant dépasse loin la pointe du pied.',
  },
  goblet: {
    n: 'Goblet squat', g: 'Jambes et fessiers', yt: 'goblet squat kettlebell technique',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: XP.goblet, p: [KB_G] },
        { lab: 'Arrivée', t: 145, l1: [95, -30], a1: [10, 170], p: [KB_G] }],
    c: ['Kettlebell tenue par les cornes contre la poitrine, pieds largeur d\'épaules.', 'Assieds-toi entre tes talons, poitrine haute.', 'Genoux dans l\'axe des pieds, talons au sol.', 'Descends aussi bas que tu restes le dos droit, puis remonte.'],
    e: 'Talons qui décollent ou dos qui s\'arrondit en bas.',
  },
  squat: {
    n: 'Squat au poids du corps', g: 'Jambes et fessiers', yt: 'squat poids du corps technique',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: [70, 80] },
        { lab: 'Arrivée', t: 145, l1: [95, -30], a1: [90, 90] }],
    c: ['Pieds largeur d\'épaules, pointes un peu ouvertes.', 'Pousse les fesses en arrière et descends, bras devant pour l\'équilibre.', 'Genoux dans l\'axe des pieds, talons au sol.', 'Remonte en poussant le sol.'],
    e: 'Genoux qui rentrent vers l\'intérieur en remontant.',
  },
  step: {
    n: 'Step-up', g: 'Jambes et fessiers', yt: 'step up technique genou',
    f: [{ lab: 'Départ', t: 168, l1: [86, 0], l2: [0, 0], a1: XP.goblet, p: [KB_G, { k: 'box', under: 't1', w: 30, dx: 3, gap: 0.5 }] },
        { lab: 'Arrivée', t: 180, l1: [0, 0], l2: [20, -60, 60], a1: XP.goblet, on: 't1', lift: 23, p: [KB_G, { k: 'box', under: 't1', w: 30, dx: 0, gap: 0.5 }] }],
    c: ['Pose tout le pied sur une chaise solide ou un banc (genou à 90°).', 'Monte en poussant dans le talon du pied posé, sans t\'aider de la jambe d\'en bas.', 'Le genou reste dans l\'axe du pied.', 'Redescends lentement. Haltères le long du corps ou kettlebell contre la poitrine.'],
    e: 'Prendre de l\'élan avec la jambe du sol.',
  },
  stepdown: {
    n: 'Descente de marche lente', g: 'Genou', yt: 'step down exercice genou ligament croisé',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], l2: [14, 0, 90], a1: [30, 40], on: 't1', lift: 18, p: [{ k: 'box', under: 't1', w: 26, dx: -12, gap: 0.5 }] },
        { lab: 'Arrivée', t: 160, l1: [70, -38], l2: [40, 10, 130], a1: [40, 60], on: 't1', lift: 18, p: [{ k: 'box', under: 't1', w: 26, dx: -12, gap: 0.5 }] }],
    c: ['Debout sur une marche, sur la jambe opérée.', 'Plie lentement ce genou (4 secondes) jusqu\'à ce que l\'autre talon effleure le sol.', 'Le genou reste au-dessus du pied, le bassin reste horizontal.', 'Remonte sans te poser sur l\'autre pied.'],
    e: 'Le genou qui part vers l\'intérieur : c\'est ce qu\'on veut corriger.',
  },
  rdl: {
    n: 'Soulevé de terre roumain', g: 'Jambes et fessiers', yt: 'soulevé de terre roumain haltères technique',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: XP.hang, p: [KB_H] },
        { lab: 'Arrivée', t: 112, l1: [22, -3], a1: [-22, -22], p: [KB_H] }],
    c: ['Debout, la charge devant les cuisses, genoux légèrement fléchis.', 'Pousse les fesses en arrière : le buste descend, le dos reste plat.', 'La charge glisse le long des jambes jusqu\'à mi-tibia.', 'Remonte en serrant les fessiers. Tu dois sentir l\'arrière des cuisses.'],
    e: 'Dos rond, ou genoux qui plient comme dans un squat.',
  },
  rdl1: {
    n: 'Soulevé de terre roumain sur une jambe', g: 'Jambes et fessiers', yt: 'soulevé de terre roumain une jambe kettlebell',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], l2: [-6, -35, 60], a1: XP.hang, p: [KB_H] },
        { lab: 'Arrivée', t: 100, l1: [25, -5], l2: [-80, -80, 0], a1: [0, 0], p: [KB_H] }],
    c: ['Debout sur une jambe, la kettlebell dans la main opposée.', 'Bascule le buste vers l\'avant pendant que l\'autre jambe part en arrière, en ligne avec le dos.', 'Le bassin reste face au sol, il ne s\'ouvre pas sur le côté.', 'Remonte en serrant la fesse de la jambe d\'appui. Une main au mur si besoin.'],
    e: 'Bassin qui tourne et jambe arrière qui part sur le côté.',
  },
  sumo: {
    n: 'Soulevé de terre sumo à la kettlebell', g: 'Jambes et fessiers', yt: 'soulevé de terre sumo kettlebell technique',
    f: [{ lab: 'Départ', t: 125, l1: [70, -20], a1: [-12, -12], p: [Object.assign({ floor: 1 }, KB_H)] },
        { lab: 'Arrivée', t: 180, l1: [0, 0], a1: XP.hang, p: [KB_H] }],
    c: ['Pieds plus larges que les épaules, kettlebell au sol entre les pieds.', 'Fesses en arrière, dos plat, bras tendus : attrape la poignée.', 'Pousse le sol avec les jambes et redresse-toi, la kettlebell près du corps.', 'Redescends en 3 secondes, dos toujours plat.'],
    e: 'Tirer avec le dos rond au lieu de pousser avec les jambes.',
  },
  hex: {
    n: 'Soulevé de terre à la barre hexagonale', g: 'Jambes et fessiers', yt: 'trap bar deadlift technique',
    f: [{ lab: 'Départ', t: 128, l1: [78, -24], a1: [-10, -10], p: [{ k: 'plate', at: 'w' }] },
        { lab: 'Arrivée', t: 180, l1: [0, 0], a1: XP.hang, p: [{ k: 'plate', at: 'w' }] }],
    c: ['Debout au centre de la barre, poignées à hauteur des chevilles.', 'Fesses en arrière, poitrine haute, dos plat, bras tendus.', 'Pousse le sol et redresse-toi d\'un bloc.', 'Redescends en contrôlant, sans arrondir le dos.'],
    e: 'Les hanches qui montent avant les épaules.',
  },
  hip: {
    n: 'Hip thrust', g: 'Jambes et fessiers', yt: 'hip thrust technique canapé',
    f: [{ lab: 'Départ', t: -120, hd: 40, l1: [120, -10], a1: [80, 40], p: [{ k: 'bench', under: 'sh', w: 24, dx: -9, gap: 4 }, { k: 'kb', at: 'hip', o: [2, -6] }] },
        { lab: 'Arrivée', t: -90, hd: 25, l1: [90, 0], a1: [80, 60], p: [{ k: 'bench', under: 'sh', w: 24, dx: -9, gap: 4 }, { k: 'kb', at: 'hip', o: [2, -6] }] }],
    c: ['Le haut du dos sur le bord du canapé, pieds à plat, charge posée sur les hanches.', 'Pousse dans les talons et monte les hanches jusqu\'à l\'horizontale.', 'En haut : tibias verticaux, menton rentré, fessiers serrés 1 seconde.', 'Redescends lentement.'],
    e: 'Cambrer le bas du dos en haut au lieu de serrer les fessiers.',
  },
  bridge: {
    n: 'Pont fessier', g: 'Jambes et fessiers', yt: 'pont fessier technique',
    f: [{ lab: 'Départ', lie: 1, t: -90, hd: -6, l1: [160, 20], a1: [90, 90] },
        { lab: 'Arrivée', lie: 1, t: -65, hd: -20, l1: [115, -18], a1: [65, 90], on: 'an1' }],
    c: ['Allongé sur le dos, genoux pliés, pieds à plat près des fesses.', 'Pousse dans les talons et monte les hanches.', 'En haut, épaules, hanches et genoux sont alignés.', 'Serre les fessiers 1 seconde, redescends lentement.'],
    e: 'Pousser avec le bas du dos (il se cambre) au lieu des fessiers.',
  },
  bridge1: {
    n: 'Pont fessier sur une jambe', g: 'Jambes et fessiers', yt: 'pont fessier une jambe technique',
    f: [{ lab: 'Départ', lie: 1, t: -90, hd: -6, l1: [160, 20], l2: [150, 150, 180], a1: [90, 90] },
        { lab: 'Arrivée', lie: 1, t: -65, hd: -20, l1: [115, -18], l2: [115, 115, 180], a1: [65, 90], on: 'an1' }],
    c: ['Comme le pont fessier, mais une seule jambe au sol ; l\'autre reste tendue.', 'Pousse dans le talon au sol et monte les hanches.', 'Le bassin reste horizontal, il ne penche pas d\'un côté.', 'Jambe opérée d\'abord.'],
    e: 'Le bassin qui s\'affaisse du côté de la jambe levée.',
  },
  slcurl: {
    n: 'Leg curl glissé (serviette)', g: 'Jambes et fessiers', yt: 'leg curl serviette au sol sliding',
    f: [{ lab: 'Départ', lie: 1, t: -75, hd: -15, l1: [80.6, 80.6, 180], a1: [75, 90], on: 'an1', p: [{ k: 'towel', at: 'an1' }] },
        { lab: 'Arrivée', lie: 1, t: -65, hd: -20, l1: [115, -18, 150], a1: [65, 90], on: 'an1', p: [{ k: 'towel', at: 'an1' }] }],
    c: ['Sur le dos, talons sur une serviette, sur un sol qui glisse (carrelage, parquet).', 'Monte les hanches, puis ramène les talons vers les fesses en gardant les hanches hautes.', 'Repousse les talons lentement (3 s) jusqu\'à jambes presque tendues.', 'Trop dur ? Fais seulement le retour, lentement.'],
    e: 'Les hanches qui retombent au sol pendant le mouvement.',
  },
  lcurl: {
    n: 'Leg curl à la machine', g: 'Jambes et fessiers', yt: 'leg curl allongé machine technique',
    f: [{ lab: 'Départ', t: 90, l1: [-90, -90, -90], a1: [100, 80], lift: 22, on: 'hip', p: [{ k: 'bench', under: 'hip', w: 70, dx: 12, gap: 4 }, { k: 'pad', at: 'an1', o: [0, -6] }] },
        { lab: 'Arrivée', t: 90, l1: [-90, 165, 120], a1: [100, 80], lift: 22, on: 'hip', p: [{ k: 'bench', under: 'hip', w: 70, dx: 12, gap: 4 }, { k: 'pad', at: 'an1', o: [-6, 0] }] }],
    c: ['Allongé sur le ventre, le boudin juste au-dessus des talons.', 'Plie les genoux pour ramener le boudin vers les fesses.', 'Les hanches restent collées au banc.', 'Redescends lentement (3 s).'],
    e: 'Les hanches qui se soulèvent pour tricher.',
  },
  lext: {
    n: 'Leg extension à une jambe', g: 'Genou', yt: 'leg extension une jambe technique',
    f: [{ lab: 'Départ', t: 186, l1: [90, 0], l2: [90, 0], a1: [10, 20], lift: 6, on: 'an1', p: [{ k: 'bench', under: 'hip', w: 26, dx: 4, gap: 4, backrest: 26 }, { k: 'pad', at: 'an1', o: [5, 0] }] },
        { lab: 'Arrivée', t: 186, l1: [90, 85], l2: [90, 0], a1: [10, 20], lift: 30, on: 'k2', p: [{ k: 'bench', under: 'hip', w: 26, dx: 4, gap: 4, backrest: 26 }, { k: 'pad', at: 'an1', o: [0, 5] }] }],
    c: ['Assis, dos contre le dossier, le boudin sur le bas du tibia.', 'Tends la jambe sans à-coup.', 'Redescends en 3 secondes.', 'Jambe opérée d\'abord, charge que tu contrôles sans douleur.'],
    e: 'Lancer la charge et la laisser retomber.',
  },
  calf: {
    n: 'Mollets sur une marche', g: 'Jambes et fessiers', yt: 'mollets une jambe sur une marche',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0, 112], l2: [-4, -60, 60], a1: [70, 80], on: 't1', lift: 9, p: [{ k: 'box', under: 't1', w: 22, dx: 9, gap: 0.5 }, { k: 'wall', of: 'w1', dx: 3 }] },
        { lab: 'Arrivée', t: 180, l1: [0, 0, 40], l2: [-4, -60, 60], a1: [70, 80], on: 't1', lift: 9, p: [{ k: 'box', under: 't1', w: 22, dx: 9, gap: 0.5 }, { k: 'wall', of: 'w1', dx: 3 }] }],
    c: ['L\'avant du pied sur une marche, le talon dans le vide. Une main au mur.', 'Descends le talon le plus bas possible, lentement.', 'Monte le plus haut possible sur la pointe.', 'Tiens 1 seconde en haut. Ça prépare tes tendons à la corde.'],
    e: 'Rebondir vite en bas au lieu de contrôler.',
  },
  wallsit: {
    n: 'Chaise contre le mur sur une jambe', g: 'Genou', yt: 'chaise contre le mur une jambe',
    f: [{ lab: 'Deux jambes', t: 180, l1: [90, 0], a1: [10, 30], p: [{ k: 'wall', of: 'hip', dx: -5 }] },
        { lab: 'Une jambe', t: 180, l1: [90, 0], l2: [90, 90], a1: [10, 30], p: [{ k: 'wall', of: 'hip', dx: -5 }] }],
    c: ['Dos contre le mur, descends jusqu\'à cuisses presque horizontales.', 'Genou au-dessus de la cheville.', 'Tends une jambe devant toi et tiens sur l\'autre.', 'Respire normalement. Change de jambe.'],
    e: 'Le genou qui dépasse loin devant la pointe du pied.',
  },
  balance: {
    n: 'Équilibre sur une jambe', g: 'Genou', yt: 'équilibre unipodal exercice genou',
    f: [{ lab: 'Tenue', t: 180, l1: [3, -3], l2: [88, 0, 90], a1: [40, 70] }],
    c: ['Debout sur une jambe, genou très légèrement fléchi.', 'Regarde un point fixe devant toi.', 'Tiens 30 secondes sans poser l\'autre pied.', 'Trop facile ? Ferme les yeux ou tiens sur un coussin.'],
    e: 'Genou complètement verrouillé.',
  },
  farmer: {
    n: 'Marche du fermier', g: 'Kettlebell', yt: 'farmer walk kettlebell une main',
    f: [{ lab: 'Marche', t: 180, l1: [16, 6], l2: [-16, -10], a1: [2, 2], p: [{ k: 'kb', at: 'w1', o: [0, 7.5] }] }],
    c: ['La kettlebell dans une main, bras le long du corps.', 'Marche droit, épaules au même niveau, ventre serré.', 'Ne penche pas du côté de la charge.', 'Change de main à mi-temps.'],
    e: 'Se pencher vers la kettlebell.',
  },
  // ---------- Haut du corps ----------
  push: {
    n: 'Pompes', g: 'Haut du corps', yt: 'pompes technique débutant',
    f: [{ lab: 'Départ', t: 111, l1: [-69, -69, 15], a1: [-12, -12] },
        { lab: 'Arrivée', t: 95, l1: [-85, -85, 10], a1: [-92, 27] }],
    c: ['Mains un peu plus larges que les épaules, corps gainé de la tête aux talons.', 'Descends la poitrine près du sol, coudes à environ 45° du corps.', 'Remonte en poussant le sol.', 'Trop dur ? Mains sur une chaise ou le canapé.'],
    e: 'Les fesses qui tombent ou montent.',
  },
  dch: {
    n: 'Développé couché aux haltères', g: 'Haut du corps', yt: 'développé couché haltères technique',
    f: [{ lab: 'Départ', lie: 1, t: -90, hd: -8, l1: [80, -10], a1: [180, 180], p: [{ k: 'bench', under: 'hip', w: 52, dx: -16, gap: 4 }, { k: 'db', at: 'w' }] },
        { lab: 'Arrivée', lie: 1, t: -90, hd: -8, l1: [80, -10], a1: [70, 180], p: [{ k: 'bench', under: 'hip', w: 52, dx: -16, gap: 4 }, { k: 'db', at: 'w' }] }],
    c: ['Allongé sur le banc, pieds au sol, omoplates serrées.', 'Descends les haltères au niveau de la poitrine, coudes à 45°.', 'Pousse vers le haut sans cogner les haltères.', 'Le dos garde une petite cambrure naturelle.'],
    e: 'Coudes écartés à 90° : mauvais pour les épaules.',
  },
  row1: {
    n: 'Rowing à un bras', g: 'Haut du corps', yt: 'rowing un bras haltère technique',
    f: [{ lab: 'Départ', t: 100, l1: [14, -4], l2: [-14, 4], a1: [0, 0], a2: [45, 45], p: [{ k: 'bench', under: 'w2', w: 26, dx: 6, gap: 1 }, { k: 'kb', at: 'w1', o: [0, 7.5] }] },
        { lab: 'Arrivée', t: 100, l1: [14, -4], l2: [-14, 4], a1: [-100, 0], a2: [45, 45], p: [{ k: 'bench', under: 'w2', w: 26, dx: 6, gap: 1 }, { k: 'kb', at: 'w1', o: [0, 7.5] }] }],
    c: ['Une main sur une chaise ou un banc, dos plat, buste presque horizontal.', 'La charge pend sous l\'épaule, bras tendu.', 'Tire le coude vers la hanche, comme pour démarrer une tondeuse.', 'Redescends lentement, sans tourner le buste.'],
    e: 'Tourner le buste pour monter la charge.',
  },
  row2: {
    n: 'Rowing à deux mains, buste penché', g: 'Haut du corps', yt: 'rowing kettlebell deux mains buste penché',
    f: [{ lab: 'Départ', t: 122, l1: [26, -8], a1: [0, 0], p: [KB_H] },
        { lab: 'Arrivée', t: 122, l1: [26, -8], a1: [-105, 0], p: [KB_H] }],
    c: ['Genoux fléchis, fesses en arrière, dos plat, buste penché.', 'La kettlebell pend sous les épaules, tenue à deux mains.', 'Tire les coudes vers l\'arrière, serre les omoplates.', 'Redescends lentement, le dos ne bouge pas.'],
    e: 'Se redresser à chaque répétition pour tirer.',
  },
  press: {
    n: 'Développé militaire à un bras', g: 'Haut du corps', yt: 'développé militaire kettlebell un bras',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: [25, 172], a2: [0, 0], p: [{ k: 'kb', at: 'w1', o: [-4, 1] }] },
        { lab: 'Arrivée', t: 180, l1: [0, 0], a1: [176, 178], a2: [0, 0], p: [{ k: 'kb', at: 'w1', o: [-4, -2] }] }],
    c: ['Kettlebell posée sur l\'avant-bras, à hauteur d\'épaule, poignet droit.', 'Fessiers et ventre serrés, pousse vers le haut.', 'En haut, le bras est tendu près de l\'oreille.', 'Redescends lentement à l\'épaule. Assis avec des haltères en salle.'],
    e: 'Cambrer le bas du dos pour monter la charge.',
  },
  lat: {
    n: 'Tirage vertical à la poulie', g: 'Haut du corps', yt: 'tirage vertical poulie technique',
    f: [{ lab: 'Départ', t: 186, l1: [90, 0], a1: [174, 178], on: 'an1', p: [{ k: 'bench', under: 'hip', w: 24, gap: 4 }, { k: 'cable', at: 'w' }, { k: 'pad', at: 'k1', o: [0, -6] }] },
        { lab: 'Arrivée', t: 192, l1: [90, 0], a1: [-12, 162], on: 'an1', p: [{ k: 'bench', under: 'hip', w: 24, gap: 4 }, { k: 'cable', at: 'w', dx: 6 }, { k: 'pad', at: 'k1', o: [0, -6] }] }],
    c: ['Assis, cuisses bloquées sous les boudins, mains un peu plus larges que les épaules.', 'Tire la barre vers le haut de la poitrine en descendant les coudes.', 'Buste à peine incliné en arrière, poitrine haute.', 'Remonte en contrôlant, bras presque tendus.'],
    e: 'Tirer derrière la nuque ou se balancer.',
  },
  // ---------- Gainage ----------
  plank: {
    n: 'Planche', g: 'Gainage', yt: 'planche gainage technique',
    f: [{ lab: 'Tenue', t: 97, l1: [-83, -83, 10], a1: [0, 90] }],
    c: ['Sur les avant-bras, coudes sous les épaules.', 'Corps aligné de la tête aux talons.', 'Serre les fessiers et le ventre, respire.', 'Trop dur ? Sur les genoux.'],
    e: 'Fesses trop hautes ou bas du dos creusé.',
  },
  splank: {
    n: 'Planche latérale', g: 'Gainage', yt: 'planche latérale technique',
    f: [{ lab: 'Tenue', t: 114, l1: [-66, -66, 0], a1: [0, 0], fa1: 3, a2: [174, 174] }],
    c: ['Sur le côté, coude sous l\'épaule, pieds l\'un sur l\'autre.', 'Monte les hanches : le corps fait une ligne droite.', 'Ne laisse pas les hanches retomber.', 'Trop dur ? Genoux au sol.'],
    e: 'Les hanches qui s\'affaissent vers le sol.',
  },
  deadbug: {
    n: 'Dead bug', g: 'Gainage', yt: 'dead bug exercice technique',
    f: [{ lab: 'Départ', lie: 1, t: -90, hd: -6, l1: [180, 90], a1: [180, 180] },
        { lab: 'Arrivée', lie: 1, t: -90, hd: -6, l1: [180, 90], l2: [96, 96, 160], a1: [-96, -96], a2: [180, 180] }],
    c: ['Sur le dos, bras tendus vers le plafond, genoux pliés à 90° au-dessus des hanches.', 'Allonge un bras derrière la tête et la jambe opposée, sans toucher le sol.', 'Le bas du dos reste collé au sol tout le temps.', 'Reviens et change de côté. Expire en allongeant.'],
    e: 'Le bas du dos qui se décolle.',
  },
  // ---------- Kettlebell ----------
  swing: {
    n: 'Swing à deux mains', g: 'Kettlebell', yt: 'kettlebell swing technique débutant',
    f: [{ lab: 'Départ', t: 115, l1: [24, -6], a1: [-24, -24], p: [{ k: 'kb', at: 'w', o: [-2, 6] }] },
        { lab: 'Arrivée', t: 180, l1: [0, 0], a1: [92, 92], p: [{ k: 'kb', at: 'w', o: [7, 1] }] }],
    c: ['Pieds un peu plus larges que les épaules, kettlebell tenue à deux mains.', 'Fesses en arrière, la kettlebell passe entre les cuisses, dos plat.', 'Claque les hanches vers l\'avant : c\'est l\'élan des fesses qui monte la kettlebell, pas les bras.', 'En haut : debout bien droit, kettlebell à hauteur de poitrine, fessiers serrés.'],
    e: 'Faire un squat au lieu de pousser les fesses en arrière, ou lever avec les bras.',
  },
  // ---------- Corde et sauts ----------
  rope: {
    n: 'Corde à sauter', g: 'Corde et sauts', yt: 'corde à sauter technique débutant',
    f: [{ lab: 'La corde passe au-dessus', t: 180, l1: [3, -3, 60], a1: [12, 70], p: [{ k: 'rope', m: 'over' }] },
        { lab: 'Petit saut', t: 180, l1: [6, -6, 45], a1: [12, 70], lift: 4, p: [{ k: 'rope', m: 'under' }] }],
    c: ['Coudes près du corps, ce sont les poignets qui font tourner la corde.', 'Sauts bas (2-3 cm), sur l\'avant du pied, genoux souples.', 'Atterris en silence.', 'Sol souple et chaussures amorties.'],
    e: 'Sauter trop haut ou retomber sur les talons.',
  },
  land: {
    n: 'Réception deux pieds depuis une marche', g: 'Corde et sauts', yt: 'drop landing exercice ligament croisé',
    f: [{ lab: 'Départ', t: 180, l1: [0, 0], a1: [10, 20], on: 't1', lift: 13, p: [{ k: 'box', under: 't1', w: 24, dx: -6, gap: 0.5 }] },
        { lab: 'Réception tenue', t: 140, l1: [65, -25], a1: [80, 90], x: 12, p: [{ k: 'box', of: 'hip', dx: -40, w: 24, h: 13 }] }],
    c: ['Debout sur une marche de 20 cm, fais un pas dans le vide (ne saute pas vers le haut).', 'Atterris sur les deux pieds en même temps, sur l\'avant du pied.', 'Genoux au-dessus des pieds, fesses en arrière, buste penché.', 'Tiens la position 2-3 secondes, en silence.'],
    e: 'Genoux qui rentrent vers l\'intérieur à la réception.',
  },
  boxjump: {
    n: 'Saut sur une box basse', g: 'Corde et sauts', yt: 'box jump débutant technique réception',
    f: [{ lab: 'Élan', t: 140, l1: [60, -25], a1: [-60, -60], p: [{ k: 'box', of: 't1', dx: 24, w: 26, h: 18 }] },
        { lab: 'Réception sur la box', t: 145, l1: [70, -25], a1: [80, 90], on: 't1', lift: 18, p: [{ k: 'box', under: 't1', w: 26, dx: -2, gap: 0.5 }] }],
    c: ['Face à une box de 30 cm, pieds largeur de hanches.', 'Balance les bras et saute en douceur sur la box.', 'Atterris pieds à plat, genoux au-dessus des pieds, tiens 2 secondes.', 'Redescends en marchant, jamais en sautant en arrière.'],
    e: 'Redescendre en sautant : c\'est là que le genou prend le plus.',
  },
  // ---------- Mobilité du soir ----------
  breath: {
    n: 'Respiration au sol, jambes sur une chaise', g: 'Mobilité du soir', yt: 'respiration allongé jambes sur chaise relaxation',
    f: [{ lab: 'Tenue', lie: 1, t: -90, hd: -6, l1: [180, 90, 180], a1: [70, 90], p: [{ k: 'bench', under: 'an1', w: 26, dx: -2, gap: 3.5 }] }],
    c: ['Allongé sur le dos, les mollets posés sur une chaise.', 'Une main sur le ventre.', 'Inspire 4 secondes par le nez, le ventre se gonfle.', 'Expire lentement 6 à 8 secondes.'],
    e: 'Respirer vite, par le haut de la poitrine.',
  },
  catcow: {
    n: 'Chat-vache', g: 'Mobilité du soir', yt: 'chat vache exercice dos',
    f: [{ lab: 'Dos creux (vache)', t: 104, hd: 30, bend: 7, l1: [0, -90, -90], a1: [0, 0] },
        { lab: 'Dos rond (chat)', t: 104, hd: -25, bend: -8, l1: [0, -90, -90], a1: [0, 0] }],
    c: ['À quatre pattes, mains sous les épaules, genoux sous les hanches.', 'Inspire : creuse le dos, regarde devant.', 'Expire : arrondis le dos, rentre le menton.', 'Lentement, sans forcer.'],
    e: 'Aller trop vite.',
  },
  lungestretch: {
    n: 'Fente basse, bras levé', g: 'Mobilité du soir', yt: 'étirement fléchisseurs de hanche fente basse',
    f: [{ lab: 'Tenue', t: 182, l1: [82, -10], l2: [-14, -90, -90], a1: [12, 30], a2: [176, 176] }],
    c: ['Un genou au sol sur un coussin, l\'autre pied devant.', 'Serre la fesse de la jambe arrière et avance doucement le bassin.', 'Lève le bras du côté de la jambe arrière.', 'Tu dois sentir l\'avant de la hanche s\'étirer.'],
    e: 'Creuser le bas du dos au lieu de serrer la fesse.',
  },
  ham: {
    n: 'Étirement des ischios avec une serviette', g: 'Mobilité du soir', yt: 'étirement ischio jambiers serviette allongé',
    f: [{ lab: 'Tenue', lie: 1, t: -90, hd: -6, l1: [165, 165, 180], l2: [90, 90, 180], a1: [150, 160], p: [{ k: 'strap', from: 'w1', to: 't1' }] }],
    c: ['Allongé sur le dos, une serviette autour du pied.', 'Monte la jambe tendue en tirant doucement sur la serviette.', 'L\'autre jambe reste allongée au sol.', 'Étirement doux, jamais de douleur.'],
    e: 'Plier le genou de la jambe levée.',
  },
  kneewall: {
    n: 'Genou vers le mur, talon au sol', g: 'Mobilité du soir', yt: 'knee to wall test cheville mobilité',
    f: [{ lab: 'Tenue', t: 180, l1: [55, -38], l2: [-8, -90, -90], a1: [72, 80], p: [{ k: 'wall', of: 'k1', dx: 2 }] }],
    c: ['Un genou au sol, l\'autre pied à quelques centimètres du mur.', 'Avance le genou vers le mur, talon collé au sol.', 'Le genou passe au-dessus du 2e orteil.', 'Recule le pied quand c\'est facile.'],
    e: 'Le talon qui décolle.',
  },
  fig4: {
    n: 'Fessier en forme de 4', g: 'Mobilité du soir', yt: 'étirement fessier figure 4 allongé',
    f: [{ lab: 'Tenue', lie: 1, t: -90, hd: -6, l1: [90, 210], l2: [150, 90], a1: [120, 100] }],
    c: ['Allongé sur le dos, pose une cheville sur le genou opposé.', 'Attrape l\'arrière de la cuisse et ramène-la vers toi.', 'Tu dois sentir la fesse s\'étirer.', 'Épaules et tête restent au sol.'],
    e: 'Décoller la tête et les épaules.',
  },
  shoulder: {
    n: 'Étirement des épaules, mains sur le lit', g: 'Mobilité du soir', yt: 'étirement épaules à genoux mains sur un banc',
    f: [{ lab: 'Tenue', t: 80, hd: 12, l1: [35, -90, -90], a1: [96, 96], p: [{ k: 'bench', under: 'w', w: 30, dx: 6, gap: 1 }] }],
    c: ['À genoux, mains posées sur le bord du lit.', 'Recule les hanches et laisse la poitrine descendre vers le sol.', 'Bras tendus, tête entre les bras.', 'Respire et relâche les épaules.'],
    e: 'Forcer en rebondissant.',
  },
  child: {
    n: 'Posture de l\'enfant', g: 'Mobilité du soir', yt: 'posture de l\'enfant étirement',
    f: [{ lab: 'Tenue', t: 82, hd: 10, l1: [60, -90, -90], a1: [80, 88] }],
    c: ['À genoux, assieds-toi sur tes talons.', 'Penche-toi en avant, le front vers le sol, bras allongés devant.', 'Respire lentement dans le dos.', 'Écarte un peu les genoux si c\'est plus confortable.'],
    e: 'Retenir sa respiration.',
  },
};
// Mots-clés pour retrouver l'exercice à partir d'un texte de séance (ordre : du plus précis au plus général)
const EXO_RE = [
  [/split squat bulgare/i, 'bss'], [/split squat/i, 'ss'], [/fente basse/i, 'lungestretch'], [/fente arrière/i, 'lunge'],
  [/goblet squat/i, 'goblet'], [/spanish/i, null], [/squat/i, 'squat'], [/step-up/i, 'step'], [/descentes? de marche/i, 'stepdown'],
  [/roumain sur une jambe/i, 'rdl1'], [/soulevé de terre roumain/i, 'rdl'], [/barre hexagonale/i, 'hex'], [/soulevé de terre (sumo|kettlebell)|soulevés? de terre/i, 'sumo'],
  [/hip thrust/i, 'hip'], [/pont fessier sur une jambe|ponts fessiers sur une jambe/i, 'bridge1'], [/ponts? fessiers?/i, 'bridge'],
  [/leg curl glissé/i, 'slcurl'], [/leg curl/i, 'lcurl'], [/leg extension/i, 'lext'], [/mollets? (à une jambe|à deux jambes|sur une marche)/i, 'calf'], [/chaise contre le mur/i, 'wallsit'],
  [/équilibre sur une jambe/i, 'balance'], [/marche du fermier|tenue de la kettlebell|tenue de kettlebells|marche avec une seule kettlebell/i, 'farmer'], [/pompes en v|pike/i, null], [/pompes?/i, 'push'],
  [/développé couché/i, 'dch'], [/rowing inversé|rowing à la poulie/i, null], [/rowing.*(un bras|par bras)|rowings? par bras|rowing haltère/i, 'row1'], [/rowing/i, 'row2'],
  [/développé militaire/i, 'press'], [/tirage vertical/i, 'lat'], [/planche latérale/i, 'splank'], [/planche/i, 'plank'], [/dead bug/i, 'deadbug'],
  [/swing/i, 'swing'], [/^corde|corde facile|corde découverte/i, 'rope'], [/réceptions? deux pieds/i, 'land'], [/saut sur une box/i, 'boxjump'],
  [/respiration au sol/i, 'breath'], [/chat-vache/i, 'catcow'], [/ischios : allongé/i, 'ham'], [/genou vers le mur/i, 'kneewall'], [/forme de 4/i, 'fig4'],
  [/étirement des épaules/i, 'shoulder'], [/posture de l'enfant/i, 'child'],
];
function exoKey(txt) { if (!txt) return null; for (const [re, k] of EXO_RE) if (re.test(txt)) return k; return null; }
const EXO_GROUPS = ['Jambes et fessiers', 'Haut du corps', 'Gainage', 'Kettlebell', 'Genou', 'Corde et sauts', 'Mobilité du soir'];
