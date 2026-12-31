# Aquaplane

Jeu de conduite réaliste dans le navigateur, écrit en JavaScript avec three.js, sans étape de compilation.

- **Trois routes réelles** reconstruites depuis les données de l'IGN : le col du Galibier, le col de Turini et le circuit de la Sarthe (les Hunaudières se prennent à fond).
- **Dix voitures** : Porsche 930 Turbo, Porsche 911 Carrera 4S, Toyota AE86, Nissan Skyline GT-R R34, Toyota Supra MK4, Audi R8 V10, Mercedes-AMG GT R, Tesla Roadster, Mazda MX-5 Miata et une Citroën Ami turbo parfaitement déraisonnable. Mode Sport sur les plus récentes.
- **Moteurs recomposés à partir de vraies détonations** : six à plat, V8, V10, six et quatre cylindres, bicylindre ; turbo, décharge et pétarades. Flaques, pluie, pneus, gravier et tôle sont de vrais enregistrements.
- **Étincelles** le long des glissières, des murets et des autres voitures.
- **Citroën Ami lance-flammes** : jusqu'à sept mètres de feu aux échappements quand le turbo pousse, visibles aussi par les amis (`src/flammes.js`).
- **Montagnes sur 40 km** : relief IGN à 20 m et photo aérienne, avec la même matière que le terrain proche.
- **Vue intérieure dans chaque voiture** : volant qui tourne, compteurs et écrans en direct, rétroviseurs qui montrent vraiment la route derrière (`src/retro.js`), conducteur ganté qui tourne le volant et passe les vitesses (`src/mains.js`), cuir, tissu et Alcantara en relief, tête libre à la souris. Les habitacles de la 930, de l'AE86, de la R34 et de la R8 sont modélisés dans Blender (`tools/habitacles.py`).
- **Été ou hiver, jour, crépuscule ou nuit, sec, après la pluie, averse ou orage** : l'heure et la météo se choisissent séparément. Avec flaques et reflets en espace écran, gouttes sur la carrosserie et le pare-brise, essuie-glaces, projections des roues, neige avec congères, ornières et traces de pneus.
- **Mode chill** sans dégâts, **mode réaliste** avec de vraies zones de déformation (`src/choc.js`) : la tôle se plie, le pare-brise se fend, les roues se voilent, les pare-chocs s'arrachent et les autres voitures sont projetées à leur tour. Les amis voient les dégâts.
- **Multijoueur** jusqu'à 5, de pair à pair, avec un code de salon : on peut se pousser, klaxonner et se rejoindre.
- **Bac à sable** (tremplins, cônes, bottes de paille, ballon géant et buts) et **partie de Loup** entre amis.
- **Balade libre** par défaut ; le chronomètre s'active dans les réglages.

## Rendu

Ciels HDRI 4K, textures jusqu'à 4K avec rugosité et occlusion mesurées, ombres douces à pénombre variable (`src/ombres.js`), occlusion ambiante à l'écran, développement photographique AgX, rayons de soleil et étalonnage par ambiance (`src/post.js`), perspective aérienne, brume de vallée et ombres de nuages (`src/terrain.js`), réflexions planaires des flaques (`src/reflet.js`), diffusion de la lumière sous la neige (`src/terrain.js`).

## Lancer le jeu

Il faut Node 20 ou plus récent.

```
npm start
```

Puis ouvrir http://localhost:5173. N'importe quel serveur de fichiers statiques convient aussi, dont GitHub Pages.

## Commandes

| Action | Clavier | Manette |
| --- | --- | --- |
| Accélérer, freiner | Z S ou flèches | Gâchettes |
| Tourner | Q D ou flèches | Stick gauche |
| Frein à main | Espace | A |
| Caméra | C | Y |
| Tourner autour de la voiture | Glisser à la souris, molette | Stick droit |
| Regarder derrière | B | |
| Klaxon | H | R3 |
| Mode Sport, turbo | F | B |
| Rejoindre un ami | T | |
| Replacer la voiture | R | X |
| Vitesses (boîte manuelle) | A E | LB RB |
| Phares, carte | L M | |
| Menu | Échap | Start |

## Organisation

| Dossier | Contenu |
| --- | --- |
| `src/` | Le jeu : physique, terrain, voitures, effets, son, réseau, interface |
| `assets/` | Voitures, cartes, ciels, textures, végétation |
| `tools/` | Préparation des données (voitures, cartes, ciels, arbres), serveur local, pilote de test |
| `tests/` | Tests de la physique : `npm test` ; banc de mesure de la conduite : `node tools/conduite.mjs` |
| `vendor/` | three.js r180 et PeerJS |

Les scripts de préparation attendent les fichiers bruts téléchargés séparément ; ils ne sont pas nécessaires pour jouer.

## Multijoueur et vie privée

Les joueurs sont reliés directement en WebRTC ; seul l'échange initial passe par le serveur public de PeerJS. Chaque joueur peut donc voir l'adresse IP des autres.

## Crédits et licences

- Relief, photographies aériennes, routes et bâtiments : © IGN, Licence Ouverte 2.0.
- Tracé du circuit : © contributeurs OpenStreetMap, ODbL.
- Voitures (CC BY 4.0, modèles modifiés : maillages allégés, matériaux refaits) : Porsche 930 par [Karol Miklas](https://sketchfab.com/karolmiklas), Porsche 911 par [JK3Dstudios](https://sketchfab.com/JK3Dstudio), AE86 et Skyline R34 par [Lexyc16](https://sketchfab.com/Lexyc16), Supra par [Willy Decarpentrie](https://sketchfab.com/skudgee), Audi R8 par [IPfuentes](https://sketchfab.com/IPfuentes), AMG GT R par [SimonStrikesBack](https://sketchfab.com/SimonStrikesBack), Tesla Roadster par [metarex.4d](https://sketchfab.com/metarex.4d), Mazda MX-5 Miata par [BlackSnow02](https://sketchfab.com/BlackSnow02), Citroën Ami vraisemblablement par [niev](https://sketchfab.com/niev) (à confirmer).
- Chênes et hêtres : [Nicholas01](https://sketchfab.com/Nicholas01), CC BY 4.0. Ciels, sols, neige, herbes, fleurs et fougères, sapins, pins, rochers, falaises scannées et matières des bâtiments : Poly Haven, CC0.
- Bruitages et détonations d'échappement : [BigSoundBank](https://bigsoundbank.com), Joseph Sardin, CC0. Les moteurs sont recomposés cylindre par cylindre par `src/moteur.js`, dans l'ordre d'allumage de chaque voiture.
- three.js et PeerJS : licence MIT.

Projet de fan non commercial, sans lien avec les constructeurs ni avec les organisateurs du circuit. Les noms et logos appartiennent à leurs propriétaires.
