// Dans le navigateur : à l'arrêt, marche arrière une demi-seconde puis plus rien. Renvoie, une fois la voiture arrêtée, la pire vitesse de roue (km/h).
export function arret(lieux = [500, 2000, 3500, 5000, 6500, 8000], appui = .5) {
  const g = window.game, I = g.input, out = [];
  for (const s of lieux) { g.placeAt(s); const v = g.veh, va = (t, k, f) => { I.k = k; for (let i = 0; i < t * 60; i++) if (g.step(1 / 60), f?.(i / 60)) return i / 60; }; const ecart = () => Math.max(...v.wheels.map(q => Math.abs(q.om * q.r - q.vl) * 3.6)); va(2, {}); va(appui, { ArrowDown: 1 }); const vr = v.speed; let roule = 0; const arretA = va(40, {}, () => { if (v.speed > .3) roule = Math.max(roule, ecart()); return v.speed < .05; }); let w = 0; va(5, {}, () => { w = Math.max(w, Math.max(...v.wheels.map(q => Math.abs(q.om * q.r) * 3.6))); }); out.push([s, 'recul ' + (vr * 3.6).toFixed(1), 'arrêt ' + (arretA?.toFixed(1) ?? 'jamais') + ' s', 'roues ' + w.toFixed(2), 'voiture ' + (v.speed * 3.6).toFixed(2), 'écart en roulant ' + roule.toFixed(1)].join(' | ')); I.k = {}; }
  return out;
}
