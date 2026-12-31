// Réglages d'adhérence, au même endroit pour le jeu, les tests et le banc de mesure.
// mu : adhérence (1 = bitume sec), soft : souplesse du pneu sur ce sol, roll : résistance au roulement, water : profondeur d'eau.
export const GRIP = {
  road: (wet, pud, winter, track = 0) => winter
    ? { mu: .64 + .08 * track, soft: 1.25, roll: .017, water: 0 } // pneus hiver sur neige damée
    : { mu: 1 - .1 * wet - .05 * pud, soft: 1, roll: .012, water: pud },
  off: (wet, winter) => winter ? { mu: .52, soft: 1.5, roll: .05, water: 0 } : { mu: .86 - .1 * wet, soft: 1.35, roll: .028, water: 0 },
  // slip : glissement toléré par l'antipatinage ; esc : maintien de la trajectoire ; mu : marge d'adhérence
  assist: { chill: { abs: true, slip: .06, esc: .9, mu: 1.12 }, real: { abs: true, slip: .13, esc: .35, mu: 1.03 } },
};
