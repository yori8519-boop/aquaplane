// Fiches techniques (valeurs constructeur ou presse) et crédits des modèles 3D (tous CC BY 4.0).
const turbo = [.35, .42, .55, .78, .97, 1, .98, .93, .86, .76, .62], atmo = [.45, .58, .7, .8, .88, .94, .98, 1, .97, .9, .78], modern = [.45, .7, .96, 1, 1, 1, .98, .95, .89, .8, .68];
const base = { idle: 900, eff: .88, lock: .6, freq: 1.75, lsd: .5, brake: 1.05, mu: 1.12, shift: .2, cg: .48, cla: .05 };
const car = (o) => ({ ...base, ...o });
export const CARS = {
  p930: car({ moteur: 'f6', souffle: 1, name: 'Porsche 930 Turbo', year: 1978, mass: 1300, kw: 221, nm: 425, curve: turbo, red: 6800, gears: [2.25, 1.304, .893, .625], final: 4.0, front: .39, split: 0, cda: .72, cla: -.06, mu: 1.04, freq: 1.6, lsd: .45, shift: .32, rearEngine: true, cyl: 6, flat: true, top: 260, color: '#e4581b', by: 'Karol Miklas', url: 'https://sketchfab.com/karolmiklas' }),
  p911: car({ moteur: 'f6', souffle: 1, name: 'Porsche 911 Carrera 4S', year: 2020, mass: 1565, kw: 331, nm: 530, curve: modern, red: 7500, gears: [4.89, 3.17, 2.15, 1.56, 1.18, .94, .76, .61], final: 3.02, front: .39, split: .32, cda: .62, cla: .18, mu: 1.24, freq: 2, lsd: .8, shift: .07, rearEngine: true, cyl: 6, flat: true, sport: 'Sport', top: 306, color: null, by: 'JK3Dstudios', url: 'https://sketchfab.com/JK3Dstudio' }),
  ae86: car({ moteur: 'i4', name: 'Toyota Sprinter Trueno AE86', year: 1986, mass: 940, kw: 96, nm: 149, curve: atmo, red: 7800, gears: [3.587, 2.022, 1.384, 1, .861], final: 4.3, front: .53, split: 0, cda: .66, mu: 1.0, freq: 1.65, lsd: .85, shift: .24, cyl: 4, top: 200, color: '#f4f4f0', by: 'Lexyc16', url: 'https://sketchfab.com/Lexyc16' }),
  r34: car({ moteur: 'i6', souffle: 1, name: 'Nissan Skyline GT-R R34', year: 1999, mass: 1560, kw: 243, nm: 400, curve: turbo, red: 8000, gears: [3.827, 2.36, 1.685, 1.312, 1, .793], final: 3.545, front: .55, split: .28, cda: .7, cla: .1, mu: 1.14, freq: 1.9, lsd: .8, shift: .22, cyl: 6, sport: 'Sport', top: 265, color: '#1238b8', by: 'Lexyc16', url: 'https://sketchfab.com/Lexyc16' }),
  suprab: car({ moteur: 'i6', souffle: 1, name: 'Toyota Supra MK4', year: 1994, mass: 1570, kw: 243, nm: 441, curve: turbo, red: 6900, gears: [3.827, 2.36, 1.685, 1.312, 1, .793], final: 3.27, front: .53, split: 0, cda: .58, cla: .08, mu: 1.13, freq: 1.8, lsd: .7, shift: .24, cyl: 6, top: 285, color: '#c5140f', by: 'Willy Decarpentrie', url: 'https://sketchfab.com/skudgee' }),
  r8: car({ moteur: 'v10', name: 'Audi R8 V10', year: 2010, mass: 1620, kw: 386, nm: 530, curve: atmo, red: 8700, gears: [4.373, 2.709, 1.925, 1.412, 1.112, .89], final: 3.46, front: .44, split: .2, cda: .66, cla: .15, mu: 1.22, freq: 2, lsd: .7, shift: .12, rearEngine: true, cyl: 10, sport: 'Sport', top: 316, color: '#e9ebee', by: 'IPfuentes', url: 'https://sketchfab.com/IPfuentes' }),
  amgb: car({ moteur: 'v8', souffle: 1, name: 'Mercedes-AMG GT R', year: 2017, mass: 1630, kw: 430, nm: 700, curve: modern, red: 7100, gears: [3.4, 2.19, 1.63, 1.29, 1.03, .84, .72], final: 3.88, front: .47, split: 0, cda: .64, cla: .22, mu: 1.27, freq: 2.1, lsd: .85, shift: .09, cyl: 8, sport: 'Race', top: 318, color: '#58b51d', by: 'SimonStrikesBack', url: 'https://sketchfab.com/SimonStrikesBack' }),
  miata: car({ moteur: 'i4t', souffle: 1, name: 'Mazda MX-5 Miata', year: 1994, mass: 1020, kw: 150, nm: 265, curve: turbo, red: 7400, gears: [3.32, 1.9, 1.31, 1, .8], final: 3.9, front: .52, split: 0, cda: .66, mu: 1.1, freq: 2.1, lsd: .85, shift: .18, cyl: 4, top: 245, sport: 'Sport', color: '#f2f1ec', by: 'BlackSnow02', url: 'https://sketchfab.com/BlackSnow02' }),
  ami: car({ moteur: 'bi', souffle: 1, name: 'Citroën Ami Turbo', year: 2021, mass: 540, kw: 150, nm: 235, curve: turbo, red: 8800, gears: [3.4, 2.2, 1.55, 1.18, .93], final: 3.75, front: .46, split: 0, cda: .72, mu: 1.02, freq: 2, lsd: .7, shift: .12, cg: .46, cyl: 2, top: 235, turbo: true, sport: 'Turbo', color: '#8fa9b8', by: 'niev (à confirmer)', url: 'https://sketchfab.com/niev' }),
  roadster: car({ name: 'Tesla Roadster', year: 'prototype', mass: 1950, kw: 1000, nm: 1150, curve: null, red: 28400, gears: [1], final: 8.6, front: .5, split: .4, cda: .62, cla: .1, mu: 1.32, freq: 2, lsd: .6, shift: .01, ev: true, sport: 'Plaid', cg: .4, top: 400, color: '#a30c12', by: 'metarex.4d', url: 'https://sketchfab.com/metarex.4d' }),
};
export const MAPS = {
  galibier: { num: 'D 902', go: 'Direction le sommet du Galibier', name: 'Col du Galibier', where: 'Savoie, 2 642 m', km: '10,9 km', start: 'Plan Lachat', end: 'Versant sud', note: 'Haute montagne, lacets à flanc', night: 0 },
  turini: { num: 'M 70', go: "Direction l'Authion par le col de Turini", name: 'Col de Turini', where: 'Alpes-Maritimes, 1 604 m', km: '14 km', start: 'La Bollène', end: "L'Authion", note: 'Lacets serrés en pleine forêt', night: 1 },
  sarthe: { num: 'D 338', go: 'La piste est à vous', name: 'Circuit de la Sarthe', where: 'Le Mans', km: '13,6 km', start: 'Ligne des stands', end: 'Tour complet', note: 'Hunaudières à fond, 400 km/h', loop: true },
};
// L'heure et la météo se choisissent séparément : un crépuscule peut être parfaitement sec.
export const JEUX = { balade: 'Balade', sable: 'Bac à sable', loup: 'Loup' };
export const TIMES = { jour: 'Jour', soir: 'Crépuscule', nuit: 'Nuit' };
export const WEATHERS = {
  sec: { name: 'Sec', win: 'Grand beau', rain: 0, wet: 0, puddle: 0 },
  humide: { name: 'Après la pluie', win: null, rain: 0, wet: .75, puddle: .62 },
  averse: { name: 'Averse', win: 'Chute de neige', rain: 1, wet: 1, puddle: .85 },
  orage: { name: 'Orage', win: 'Tempête', rain: 1, wet: 1, puddle: .95, storm: true },
};
export function conditions({ tod, wx, winter }) {
  const w = { ...WEATHERS[wx] }, rain = w.rain > 0; if (winter) { w.wet = w.puddle = 0; if (rain) w.rain = wx === 'orage' ? 1 : .8; }
  w.look = tod === 'nuit' ? (rain ? 'nuit' : 'nuitclaire') : tod === 'soir' ? (rain ? 'soirpluie' : 'crepuscule') : rain ? 'averse' : wx === 'humide' && !winter ? 'eclaircie' : 'sec';
  w.sky = { nuit: 'overcast_soil', nuitclaire: 'kloppenheim_02', soirpluie: 'overcast_soil', crepuscule: 'belfast_sunset', averse: 'overcast_soil', eclaircie: 'kloppenheim_03_puresky', sec: 'kloofendal_48d_partly_cloudy_puresky' }[w.look];
  w.night = tod === 'nuit'; w.dusk = tod === 'soir'; w.grey = w.look === 'averse' || w.look === 'soirpluie'; return w;
}
