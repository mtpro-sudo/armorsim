// Ammunition database. mass kg, cal mm (bore), d mm (penetrator), v m/s muzzle.
// pen  = mm of RHA at 0° at muzzle velocity (scaled with DeMarre for solid shot)
// rod  = {L, D, mat} working length / diameter in mm, penetration from Lanz-Odermatt
// tnt  = kg TNT equivalent filler, delay = fuze delay in s, arm = mm needed to start the fuze
// Figures are rounded from public sources; modern values are open estimates.
export const CATS = ['Small arms', 'Autocannon', 'WWII guns', 'Modern KE', 'Shaped & HESH', 'Heavy'];
const A = (id, cat, name, type, o) => ({ id, cat, name, type, d: o.cal, ff: 1, g: 'G7', rpm: 60, tnt: 0, ...o });
export const AMMO = [
  A('9mm', 0, '9×19 mm FMJ', 'BALL', { cal: 9, mass: .008, v: 360, pen: 3, g: 'G1', ff: 1.1, rpm: 700, note: 'Pistol round. Will not trouble a tank.' }),
  A('556', 0, '5.56 mm M855', 'BALL', { cal: 5.7, mass: .004, v: 930, pen: 8, ff: 1.15, rpm: 700, note: 'Steel-tipped rifle round.' }),
  A('762', 0, '7.62×54R B-32', 'API', { cal: 7.92, d: 6.1, mass: .0104, v: 850, pen: 14, ff: 1.05, rpm: 650, note: 'Hardened steel core, incendiary tip.' }),
  A('50', 0, '.50 BMG M2 AP', 'AP', { cal: 12.98, d: 10.9, mass: .0458, v: 870, pen: 26, ff: 1.05, rpm: 550, note: '12.7 mm heavy machine gun, armour-piercing.' }),
  A('145', 0, '14.5 mm B-32', 'API', { cal: 14.9, d: 12.4, mass: .064, v: 1005, pen: 40, ff: 1.05, rpm: 550, note: 'KPV and PTRS-41 round. Holes thin side armour.' }),
  A('25', 1, '25 mm M791', 'APDS', { cal: 25, d: 13, mass: .102, v: 1345, pen: 72, ff: 1.3, rpm: 200, note: 'Bradley tungsten sabot.' }),
  A('30', 1, '30 mm PGU-14/B', 'API', { cal: 30, d: 16, mass: .395, v: 1010, pen: 88, ff: 1.2, rpm: 700, pyro: 1, note: 'A-10 depleted-uranium core. Burns after penetration.' }),
  A('75', 2, '75 mm PzGr. 39/42', 'APHE', { cal: 75, mass: 6.8, v: 935, pen: 187, ff: 1.1, tnt: .029, delay: .0025, arm: 15, note: 'Panther KwK 42 L/70.' }),
  A('76', 2, '76 mm M62', 'APHE', { cal: 76.2, mass: 7, v: 792, pen: 145, ff: 1.15, tnt: .065, delay: .0025, arm: 15, note: 'Sherman 76 mm M1 gun.' }),
  A('76h', 2, '76 mm M93 HVAP', 'APCR', { cal: 76.2, d: 38, mass: 4.26, v: 1036, pen: 239, ff: 1.75, note: 'Tungsten core. Strong at 0°, poor on slopes.' }),
  A('85', 2, '85 mm BR-365K', 'APHE', { cal: 85, mass: 9.2, v: 792, pen: 145, ff: 1.2, tnt: .077, delay: .003, arm: 15, note: 'T-34-85 ZiS-S-53 gun.' }),
  A('88', 2, '88 mm PzGr. 39', 'APHE', { cal: 88, mass: 10.2, v: 773, pen: 164, ff: 1.1, tnt: .1, delay: .003, arm: 18, note: 'Tiger I KwK 36 L/56.' }),
  A('122', 2, '122 mm BR-471B', 'APHE', { cal: 122, mass: 25, v: 795, pen: 205, ff: 1.2, tnt: .246, delay: .003, arm: 24, note: 'IS-2 D-25T gun.' }),
  A('128', 2, '128 mm PzGr. 43', 'APHE', { cal: 128, mass: 28.3, v: 930, pen: 265, ff: 1.1, tnt: .8, delay: .003, arm: 25, note: 'Maus and Jagdtiger PaK 44 L/55.' }),
  A('105', 3, '105 mm M392A2', 'APDS', { cal: 105, d: 52, mass: 4, v: 1478, pen: 300, ff: 1.5, note: 'L7/M68 spin-stabilised sabot.' }),
  A('mango', 3, '125 mm 3BM42 Mango', 'APFSDS', { cal: 125, d: 31, mass: 4.85, v: 1700, rod: { L: 460, D: 25, mat: 'W' }, note: 'Soviet tungsten long rod.' }),
  A('dm53', 3, '120 mm DM53', 'APFSDS', { cal: 120, d: 22, mass: 5, v: 1750, rod: { L: 685, D: 22, mat: 'W' }, note: 'L/55 tungsten long rod.' }),
  A('m829', 3, '120 mm M829A2', 'APFSDS', { cal: 120, d: 21.6, mass: 4.6, v: 1680, rod: { L: 690, D: 21.6, mat: 'DU' }, pyro: 1, note: 'Depleted-uranium long rod.' }),
  A('rpg', 4, '93 mm PG-7VL', 'HEAT', { cal: 93, mass: 2.6, v: 295, pen: 500, g: 'G1', ff: 1.2, tnt: .73, rocket: 1, note: 'RPG-7 warhead. Reactive armour ruins it.' }),
  A('rpgt', 4, '105 mm PG-7VR', 'HEAT', { cal: 105, mass: 4.5, v: 200, pen: 650, g: 'G1', ff: 1.2, tnt: 1.4, tandem: 1, rocket: 1, note: 'Tandem warhead. First charge clears ERA.' }),
  A('3bk', 4, '125 mm 3BK18M', 'HEAT', { cal: 125, mass: 19, v: 905, pen: 550, g: 'G1', ff: 1.1, tnt: 1.76, note: 'Fin-stabilised shaped charge.' }),
  A('m830', 4, '120 mm M830', 'HEAT', { cal: 120, mass: 13.5, v: 1140, pen: 600, g: 'G1', ff: 1.2, tnt: 2.3, note: 'Multi-purpose shaped charge.' }),
  A('hep', 4, '165 mm M123A1 HEP', 'HESH', { cal: 165, mass: 30.8, v: 259, pen: 215, g: 'G1', ff: 1, tnt: 19, note: 'Plastic explosive slaps the plate, scabs flake off inside.' }),
  A('155', 5, '155 mm M107', 'HE', { cal: 155, mass: 43.2, v: 684, g: 'G1', ff: .6, tnt: 6.9, note: 'Standard artillery high explosive.' }),
  A('380', 5, '380 mm RW 61', 'HE', { cal: 380, mass: 351, v: 250, g: 'G1', ff: .7, tnt: 125, rpm: 30, rocket: 1, note: 'Sturmtiger rocket. 125 kg of explosive.' }),
  A('400', 5, '400 mm ATHE', 'APHE', { cal: 400, mass: 950, v: 820, pen: 880, ff: 1, tnt: 65, delay: .003, arm: 25, rpm: 30, fiction: 1, note: 'Fictional super-heavy anti-tank shell. Bursts inside the target.' }),
  A('406', 5, '406 mm Mk 8 AP', 'APHE', { cal: 406, mass: 1225, v: 762, pen: 829, ff: .95, tnt: 17.7, delay: .033, arm: 38, rpm: 30, note: 'Iowa-class naval shell. Its slow fuze often bursts far behind a tank.' }),
];
export const byId = id => AMMO.find(a => a.id === id);
