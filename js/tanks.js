// Tank definitions: metres, +z forward, +y up, right side given and mirrored.
// Plate = [name, KE mm, CE mm, 'c' for composite (rated line-of-sight from the front)].
// Module = [name, type, x,y,z, sx,sy,sz]
const P = (n, ke, ce, c) => ({ name: n, ke, ce: ce || ke, comp: c === 'c' });
const dome = (rx, zf, zr, n = 8, x0 = .3) => Array.from({ length: n }, (_, i) => {
  const t = i / (n - 1) * Math.PI, z = Math.cos(t);
  return [Math.max(Math.sin(t) * rx, x0 * rx), z > 0 ? z * zf : z * zr];
});
const byAz = (front, side, rear, n) => (b, e) => e <= n * .32 ? front : e >= n * .82 ? rear : side;
const DY = 0x5c5f3a, DARK = 0x24251f, RUB = 0x1b1b19;

export const TANKS = [
{
  id: 'tiger', round: '88', name: 'Tiger I Ausf. E', nation: 'Germany', year: 1942, mass: 57, vol: 11, blurb: '88 mm KwK 36. Flat, thick plates.',
  paint: [0xa8935c, 0x5e6236, 0x6f4a30],
  sections: [
    { part: 'hull', prof: [[2.05, 1.36, .95], [3.1, 1.22, .95], [2.72, .47, .95], [-2.95, .47, .95], [-3.12, 1.22, .95]],
      e: [P('Glacis', 60), P('Lower front plate', 100), P('Belly', 25), P('Rear plate', 80), null], side: P('Lower side', 60) },
    { part: 'hull', prof: [[1.97, 1.8, 1.55], [2.05, 1.22, 1.55], [-3.12, 1.22, 1.55], [-3.02, 1.8, 1.55]],
      e: [P('Driver plate', 102), null, P('Rear plate', 80), P('Hull roof', 25)], side: P('Upper side', 80) },
    { part: 'turret', rings: [[0, [[.95, 1.0], [1.12, .6], [1.2, 0], [1.05, -.7], [.6, -1.2]]], [.82, [[.93, .95], [1.08, .58], [1.16, 0], [1.02, -.68], [.58, -1.16]]]],
      e: [P('Turret front', 100), P('Turret side', 80), P('Turret side', 80), P('Turret side', 80), P('Turret rear side', 80), P('Turret rear', 80)], roof: P('Turret roof', 25) },
    { part: 'turret', rings: [[.1, [[.88, 1.24], [.88, 1.0]]], [.74, [[.88, 1.24], [.88, 1.0]]]], e: [P('Gun mantlet', 110), P('Mantlet edge', 110), null], roof: P('Mantlet edge', 110), floor: P('Mantlet edge', 110) },
  ],
  ring: [0, 1.8, .15], tz: [1.2, .42], gun: { len: 4.1, r: .075, brake: 1 },
  track: { xi: 1.0, xo: 1.72, wheels: 8, r: .4, z0: -2.15, z1: 2.1, front: [2.65, .78, .42], rear: [-2.7, .7, .36], inter: 1, rubber: 0 },
  mods: { hull: [['Driver', 'crew', -.5, 1.15, 1.4, .5, .9, .5], ['Radio operator', 'crew', .5, 1.15, 1.4, .5, .9, .5], ['Engine', 'engine', 0, 1.05, -2.2, 1.3, .9, 1.3], ['Transmission', 'trans', 0, .85, 2.25, 1, .5, .6],
      ['Ammunition', 'ammo', 1.25, 1.5, .1, .4, .42, 1.8], ['Ammunition', 'ammo', -1.25, 1.5, .1, .4, .42, 1.8], ['Fuel tank', 'fuel', 1.2, 1.4, -2.2, .5, .5, 1], ['Fuel tank', 'fuel', -1.2, 1.4, -2.2, .5, .5, 1]],
    turret: [['Gunner', 'crew', -.5, .1, .4, .45, .9, .45], ['Commander', 'crew', -.6, .25, -.35, .45, 1, .45], ['Loader', 'crew', .5, .05, -.1, .45, 1.1, .45], ['Gun breech', 'gun', 0, .42, .35, .35, .4, 1.1]] },
  extra: { cupola: [-.55, .82, -.45, .33, .26], hatch: [[.5, .83, .1, .27]], mufflers: 1, fenders: 1.24, links: 1, bin: [0, .4, -1.42, 1.3, .55, .4] },
},
{
  id: 't34', round: '85', name: 'T-34-85', nation: 'Soviet Union', year: 1944, mass: 32.2, vol: 8, blurb: '85 mm ZiS-S-53. Thin but well sloped.',
  paint: [0x4d5a35, 0x46522f, 0x55603c],
  sections: [
    { part: 'hull', prof: [[3.0, .9, 1.0], [2.52, .4, 1.0], [-2.55, .4, 1.0], [-2.98, .9, 1.0]], e: [P('Lower front plate', 45), P('Belly', 20), P('Lower rear', 45), null], side: P('Lower side', 45) },
    { part: 'hull', prof: [[1.75, 1.62, 1.08], [3.0, .9, 1.47], [-2.98, .9, 1.47], [-2.25, 1.62, 1.08]], e: [P('Glacis', 45), null, P('Rear plate', 45), P('Hull roof', 20)], side: P('Upper side', 45) },
    { part: 'turret', cast: 1, rings: [[0, dome(1.0, 1.15, 1.35)], [.35, dome(1.08, 1.22, 1.45)], [.8, dome(.8, .8, 1.15)]], e: byAz(P('Turret front', 90), P('Turret side', 75), P('Turret rear', 52), 8), roof: P('Turret roof', 20) },
  ],
  ring: [0, 1.62, .6], tz: [1.0, .4], gun: { len: 4.0, r: .06, mant: [.42, .36, .55] },
  track: { xi: 1.0, xo: 1.5, wheels: 5, r: .415, z0: -1.85, z1: 1.95, front: [2.6, .7, .32], rear: [-2.55, .68, .34], rubber: 1 },
  mods: { hull: [['Driver', 'crew', -.45, .95, 1.35, .5, .9, .5], ['Hull gunner', 'crew', .45, .95, 1.35, .5, .9, .5], ['Engine', 'engine', 0, .95, -1.35, 1, .8, 1.1], ['Transmission', 'trans', 0, .8, -2.3, 1.1, .5, .5],
      ['Ammunition', 'ammo', 0, .55, .3, 1.5, .25, 1.6], ['Fuel tank', 'fuel', .95, 1.1, -.4, .35, .5, 1.2], ['Fuel tank', 'fuel', -.95, 1.1, -.4, .35, .5, 1.2]],
    turret: [['Gunner', 'crew', -.5, 0, .3, .42, .9, .42], ['Commander', 'crew', -.5, .15, -.35, .42, .95, .42], ['Loader', 'crew', .5, 0, 0, .42, 1, .42], ['Gun breech', 'gun', 0, .4, .2, .3, .35, 1], ['Ready ammunition', 'ammo', 0, .4, -1.05, 1.1, .4, .35]] },
  extra: { cupola: [-.42, .8, -.35, .3, .26], hatch: [[.4, .81, -.1, .26]], drums: 1, vents: [[0, .84, -.75, .16]], fenders: 1.0, dhatch: 1 },
},
{
  id: 'sherman', round: '76', name: 'M4A3E8 Sherman', nation: 'United States', year: 1944, mass: 33.7, vol: 10, blurb: '76 mm M1. Wet ammunition stowage.',
  paint: [0x5b5b38, 0x545434, 0x62623e],
  sections: [
    { part: 'hull', prof: [[2.6, 1.15, .88], [2.95, .85, .88], [2.72, .48, .88], [-2.8, .44, .88], [-2.95, 1.15, .88]], e: [P('Transmission cover', 76), P('Transmission cover', 108), P('Belly', 25), P('Rear plate', 38), null], side: P('Lower side', 38) },
    { part: 'hull', prof: [[1.85, 1.95, 1.32], [2.6, 1.15, 1.32], [-2.95, 1.15, 1.32], [-2.85, 1.85, 1.32]], e: [P('Glacis', 63.5), null, P('Rear plate', 38), P('Hull roof', 19)], side: P('Upper side', 38) },
    { part: 'turret', cast: 1, rings: [[0, dome(1.0, 1.05, 1.5)], [.35, dome(1.1, 1.12, 1.6)], [.78, dome(.9, .9, 1.45)]], e: byAz(P('Turret front', 76), P('Turret side', 63.5), P('Turret rear', 63.5), 8), roof: P('Turret roof', 25) },
    { part: 'turret', rings: [[.1, [[.6, 1.3], [.62, 1.05]]], [.68, [[.6, 1.26], [.62, 1.0]]]], e: [P('Gun mantlet', 89), P('Mantlet edge', 89), null], roof: P('Mantlet edge', 89), floor: P('Mantlet edge', 89) },
  ],
  ring: [0, 1.95, .35], tz: [1.25, .4], gun: { len: 3.35, r: .058, brake: 1 },
  track: { xi: .92, xo: 1.5, wheels: 6, r: .26, z0: -1.95, z1: 1.75, front: [2.5, .78, .33], rear: [-2.45, .6, .28], rollers: 1, rubber: 1 },
  mods: { hull: [['Driver', 'crew', -.5, 1.2, 1.4, .5, 1, .5], ['Bow gunner', 'crew', .5, 1.2, 1.4, .5, 1, .5], ['Engine', 'engine', 0, 1.1, -2, 1.2, 1, 1.2], ['Transmission', 'trans', 0, .85, 2.35, 1.2, .5, .6],
      ['Wet ammunition stowage', 'ammo', 0, .65, .2, 1.4, .28, 1.4, 'wet'], ['Fuel tank', 'fuel', 1.1, 1.5, -1.9, .35, .5, .9], ['Fuel tank', 'fuel', -1.1, 1.5, -1.9, .35, .5, .9]],
    turret: [['Gunner', 'crew', .5, 0, .4, .45, .9, .45], ['Commander', 'crew', .5, .15, -.35, .45, 1, .45], ['Loader', 'crew', -.5, 0, 0, .45, 1.1, .45], ['Gun breech', 'gun', 0, .4, .2, .32, .36, 1.1]] },
  extra: { cupola: [.48, .78, -.4, .3, .2], hatch: [[-.42, .79, -.2, .28]], mg: [-.05, .8, -.9], fenders: 1.16, bin: [0, .35, -1.72, 1.1, .4, .25] },
},
{
  id: 'panther', round: '75', name: 'Panther Ausf. G', nation: 'Germany', year: 1944, mass: 45.5, vol: 10, blurb: '75 mm KwK 42. Strong glacis, weak sides.',
  paint: [0xa08a56, 0x4c5a33, 0x6d4a31],
  sections: [
    { part: 'hull', prof: [[3.4, 1.02, .98], [2.75, .56, .98], [-3.0, .56, .98], [-3.2, 1.05, .98]], e: [P('Lower front plate', 60), P('Belly', 16), P('Rear plate', 40), null], side: P('Lower side', 40) },
    { part: 'hull', prof: [[2.2, 1.87, 1.3], [3.4, 1.02, 1.63], [-3.2, 1.05, 1.63], [-2.85, 1.87, 1.3]], e: [P('Glacis', 80), null, P('Rear plate', 40), P('Hull roof', 16)], side: P('Upper side', 50) },
    { part: 'turret', rings: [[0, [[.95, 1.15], [1.12, .3], [1.1, -.6], [.8, -1.25]]], [.8, [[.78, 1.0], [.84, .3], [.8, -.6], [.6, -1.05]]]], e: [P('Turret front', 100), P('Turret side', 45), P('Turret side', 45), P('Turret side', 45), P('Turret rear', 45)], roof: P('Turret roof', 16) },
    { part: 'turret', cast: 1, rings: [[.05, [[.85, 1.15], [.85, 1.0]]], [.22, [[.85, 1.38], [.85, 1.0]]], [.42, [[.85, 1.45], [.85, 1.0]]], [.6, [[.85, 1.38], [.85, 1.0]]], [.76, [[.85, 1.15], [.85, 1.0]]]], e: (b, e) => e < 2 ? P('Gun mantlet', 100) : null },
  ],
  ring: [0, 1.87, .35], tz: [1.4, .42], gun: { len: 4.7, r: .06, brake: 1 },
  track: { xi: 1.0, xo: 1.64, wheels: 8, r: .43, z0: -2.25, z1: 2.2, front: [2.85, .85, .4], rear: [-2.85, .72, .34], inter: 1, rubber: 1 },
  mods: { hull: [['Driver', 'crew', -.5, 1.15, 1.45, .5, .95, .5], ['Radio operator', 'crew', .5, 1.15, 1.45, .5, .95, .5], ['Engine', 'engine', 0, 1.15, -2, 1.1, .9, 1.3], ['Transmission', 'trans', 0, .9, 2.4, 1, .5, .6],
      ['Ammunition', 'ammo', 1.2, 1.4, .4, .35, .5, 1.4], ['Ammunition', 'ammo', -1.2, 1.4, .4, .35, .5, 1.4], ['Fuel tank', 'fuel', 0, 1.2, -2.85, 1.3, .6, .3]],
    turret: [['Gunner', 'crew', -.45, 0, .4, .42, .9, .42], ['Commander', 'crew', -.45, .15, -.45, .42, 1, .42], ['Loader', 'crew', .45, 0, 0, .42, 1.1, .42], ['Gun breech', 'gun', 0, .42, .3, .3, .36, 1.1]] },
  extra: { cupola: [-.4, .8, -.5, .3, .27], hatch: [[.35, .81, .1, .2]], mufflers: 1, skirt: P('Schürzen skirt', 5), fenders: 1.06 },
},
{
  id: 'maus', round: '128', name: 'Panzer VIII Maus', nation: 'Germany', year: 1944, mass: 188, vol: 22, blurb: '128 mm KwK 44. Heaviest tank ever built.',
  paint: [0x9c8958, 0x55603a, 0x6f4d33],
  sections: [
    { part: 'hull', prof: [[4.45, 1.05, .8], [3.95, .5, .8], [-4.1, .5, .8], [-4.45, 1.1, .8]], e: [P('Lower front plate', 200), P('Belly', 100), P('Lower rear', 150), null], side: P('Lower side', 100) },
    { part: 'hull', prof: [[2.95, 2.1, 1.84], [4.45, 1.05, 1.84], [-4.45, 1.1, 1.84], [-3.95, 2.1, 1.84]], e: [P('Glacis', 200), null, P('Rear plate', 150), P('Hull roof', 60)], side: P('Upper side', 180) },
    { part: 'turret', rings: [[0, [[1.2, 1.75], [1.55, 1.3], [1.6, -.8], [1.35, -1.75]]], [.75, [[1.15, 1.85], [1.5, 1.35], [1.55, -.8], [1.3, -1.7]]], [1.42, [[.95, 1.3], [1.15, 1.0], [1.2, -.8], [1.0, -1.5]]]], e: [P('Turret front', 220), P('Turret side', 200), P('Turret side', 200), P('Turret side', 200), P('Turret rear', 200)], roof: P('Turret roof', 60) },
  ],
  ring: [0, 2.1, -.95], tz: [1.7, .68], gun: { len: 5.0, r: .1, mant: [.55, .45, .4], coax: .45 },
  track: { xi: .8, xo: 1.8, wheels: 12, r: .28, z0: -3.5, z1: 3.4, front: [3.85, .85, .42], rear: [-3.85, .85, .42], rubber: 0 },
  mods: { hull: [['Driver', 'crew', -.45, 1.2, 2.7, .5, 1, .5], ['Radio operator', 'crew', .45, 1.2, 2.7, .5, 1, .5], ['Engine', 'engine', 0, 1.25, 1.2, 1.3, 1.1, 1.6], ['Electric drive', 'trans', 0, 1.1, -3.3, 1.3, .9, 1], ['Ammunition', 'ammo', 1.3, 1.6, -1, .6, .7, 1.7], ['Ammunition', 'ammo', -1.3, 1.6, -1, .6, .7, 1.7], ['Fuel tank', 'fuel', 0, 1, 3.4, 1.3, .6, .4]],
    turret: [['Gunner', 'crew', -.7, .2, .5, .5, 1, .5], ['Commander', 'crew', -.7, .3, -.3, .5, 1.1, .5], ['Loader', 'crew', .75, .2, -.1, .5, 1.1, .5], ['Loader', 'crew', .75, .2, -.8, .5, 1.1, .5], ['Gun breech', 'gun', 0, .68, .3, .5, .5, 1.8], ['Ready ammunition', 'ammo', 0, .6, -1.35, 1.6, .5, .4]] },
  extra: { cupola: [-.6, 1.42, -.6, .32, .1], hatch: [[.55, 1.43, -.6, .28]], links: 1, vents: [[0, 1.44, .3, .2]] },
},
{
  id: 'abrams', round: 'm829a4', name: 'M1A2 Abrams', nation: 'United States', year: 1992, mass: 63, vol: 12, blurb: '120 mm M256. Composite armour, blow-out panels.',
  paint: [0xb79f72, 0xb0986b, 0xbda57a],
  sections: [
    { part: 'hull', prof: [[2.0, 1.5, .98], [3.9, 1.22, .98], [3.35, .5, .98], [-3.8, .5, .98], [-3.95, 1.35, .98]], e: [P('Upper glacis', 38), P('Lower front array', 580, 900, 'c'), P('Belly', 25), P('Rear plate', 25), null], side: P('Lower side', 50) },
    { part: 'hull', prof: [[2.0, 1.5, 1.72], [3.75, 1.24, 1.72], [2.9, 1.12, 1.72], [-3.95, 1.12, 1.72], [-3.95, 1.5, 1.72]], e: [P('Upper glacis', 38), null, null, P('Rear plate', 25), P('Hull roof', 30)], side: P('Upper side', 38) },
    { part: 'turret', rings: [[0, [[.5, 2.05], [1.68, 1.25], [1.76, -.3], [1.66, -2.4]]], [.8, [[.48, 1.75], [1.5, 1.05], [1.55, -.3], [1.5, -2.35]]]], e: [P('Turret front', 600, 1100, 'c'), P('Turret cheek array', 640, 1200, 'c'), P('Turret side array', 130, 350), P('Bustle side', 50, 90), P('Turret rear', 40)], roof: P('Turret roof', 35) },
  ],
  ring: [0, 1.55, -.1], tz: [1.95, .4], gun: { len: 4.35, r: .085, evac: .5, mant: [.5, .5, .5] },
  track: { xi: 1.05, xo: 1.68, wheels: 7, r: .32, z0: -2.7, z1: 2.4, front: [3.3, .82, .33], rear: [-3.35, .78, .36], rubber: 1 },
  mods: { hull: [['Driver', 'crew', 0, 1.0, 2.1, .6, .6, 1.1], ['Turbine engine', 'engine', 0, 1.05, -2.9, 1.5, .8, 1.4], ['Transmission', 'trans', 0, .9, -3.65, 1.6, .5, .4], ['Fuel tank', 'fuel', .72, 1.0, 2.2, .45, .6, .9], ['Fuel tank', 'fuel', -.72, 1.0, 2.2, .45, .6, .9], ['Hull ammunition', 'ammo', .65, .95, -1.75, .5, .6, .5]],
    turret: [['Gunner', 'crew', .55, -.15, .45, .45, .95, .5], ['Commander', 'crew', .6, .05, -.35, .45, 1.05, .45], ['Loader', 'crew', -.6, 0, -.1, .45, 1.1, .45], ['Gun breech', 'gun', 0, .38, .7, .42, .42, 1.3], ['Bustle ammunition', 'ammo', 0, .42, -1.75, 2.6, .55, .95, 'vent']] },
  extra: { cupola: [.6, .8, -.35, .34, .14], hatch: [[-.6, .81, -.2, .3]], mg: [.6, .95, .05], skirt: P('Side skirt', 12, 20), sight: [[.62, .8, .85, .42, .3, .5], [-.55, .8, .75, .36, .42, .36]], bin: [0, .45, -2.62, 2.6, .5, .35], smoke: 1 },
},
{
  id: 't72', round: 'mango', name: 'T-72B', nation: 'Soviet Union', year: 1985, mass: 44.5, vol: 8, blurb: '125 mm 2A46M. Kontakt-1 reactive bricks.',
  paint: [0x5a6440, 0x4d5637, 0x676f4a],
  sections: [
    { part: 'hull', prof: [[2.15, 1.42, 1.0], [3.35, .95, 1.0], [2.8, .49, 1.0], [-3.0, .49, 1.0], [-3.3, 1.42, 1.0]], e: [P('Glacis array', 520, 560, 'c'), P('Lower front plate', 80), P('Belly', 20), P('Rear plate', 40), null], side: P('Lower side', 80) },
    { part: 'hull', prof: [[2.15, 1.42, 1.6], [2.7, 1.2, 1.6], [2.5, 1.1, 1.6], [-3.3, 1.1, 1.6], [-3.3, 1.42, 1.6]], e: [P('Glacis edge', 50), null, null, P('Rear plate', 40), P('Hull roof', 30)], side: P('Upper side', 70) },
    { part: 'turret', cast: 1, rings: [[0, dome(1.38, 1.5, 1.2, 10, .25)], [.32, dome(1.42, 1.52, 1.22, 10, .25)], [.62, dome(1.02, .95, .95, 10, .25)], [.76, dome(.62, .5, .6, 10, .25)]],
      e: (b, e) => b >= 2 ? P('Turret roof', 45) : e <= 3 ? P('Turret front array', 530, 580, 'c') : e >= 8 ? P('Turret rear', 65) : P('Turret side', 150, 170), roof: P('Turret roof', 45) },
  ],
  ring: [0, 1.42, .25], tz: [1.4, .3], gun: { len: 4.9, r: .08, evac: .62, mant: [.3, .3, .4] },
  track: { xi: 1.05, xo: 1.62, wheels: 6, r: .375, z0: -2.15, z1: 2.2, front: [2.85, .75, .3], rear: [-2.85, .78, .32], rollers: 1, rubber: 1 },
  era: { ke: 8, ce: 380, tnt: .26, glacis: { x: [-.85, .85, 6], z0: 3.18, y0: 1.06, z1: 2.35, y1: 1.385, rows: 4 }, turret: 1, skirt: 1 },
  mods: { hull: [['Driver', 'crew', 0, .95, 1.75, .55, .8, .9], ['Engine', 'engine', 0, .95, -2.1, 1.6, .75, 1], ['Transmission', 'trans', 0, .85, -2.95, 1.5, .5, .4], ['Autoloader carousel', 'ammo', 0, .68, .25, 1.5, .3, 1.5], ['Fuel tank', 'fuel', .68, 1, 1.75, .5, .6, .8], ['Fuel tank', 'fuel', -.68, 1, 1.75, .5, .6, .8]],
    turret: [['Gunner', 'crew', -.6, 0, .05, .45, .9, .5], ['Commander', 'crew', .6, 0, 0, .45, .95, .5], ['Gun breech', 'gun', 0, .3, .2, .36, .36, 1.4]] },
  extra: { cupola: [.5, .72, -.1, .3, .14], hatch: [[-.5, .7, 0, .26]], mg: [.5, .88, -.3], skirt: P('Rubber skirt', 3), drums: 2, sight: [[-.55, .55, .6, .26, .3, .3]], smoke: 1, snork: 1 },
},
{
  id: 'leo', round: 'dm53', name: 'Leopard 2A6', nation: 'Germany', year: 2001, mass: 62, vol: 12, blurb: '120 mm L/55. Arrowhead spaced turret armour.',
  paint: [0x54603f, 0x2f332a, 0x5d4636],
  sections: [
    { part: 'hull', prof: [[1.9, 1.62, .98], [3.75, 1.3, .98], [3.2, .52, .98], [-3.6, .52, .98], [-3.85, 1.4, .98]], e: [P('Upper glacis', 45), P('Lower front array', 610, 800, 'c'), P('Belly', 25), P('Rear plate', 25), null], side: P('Lower side', 50) },
    { part: 'hull', prof: [[1.9, 1.62, 1.75], [3.6, 1.32, 1.75], [2.9, 1.15, 1.75], [-3.85, 1.15, 1.75], [-3.8, 1.62, 1.75]], e: [P('Upper glacis', 45), null, null, P('Rear plate', 25), P('Hull roof', 30)], side: P('Upper side', 50) },
    { part: 'turret', rings: [[0, [[.5, 1.45], [1.3, 1.25], [1.38, -.3], [1.3, -2.45]]], [.82, [[.5, 1.45], [1.3, 1.25], [1.38, -.3], [1.3, -2.45]]]], e: [P('Turret front', 700, 1200, 'c'), P('Turret front array', 720, 1300, 'c'), P('Turret side array', 220, 450), P('Bustle side', 60, 100), P('Turret rear', 40)], roof: P('Turret roof', 40) },
    { part: 'turret', rings: [[.05, [[.42, 1.5], [1.42, 1.0], [1.62, .1]]], [.42, [[.42, 2.55], [1.5, 1.45], [1.66, .1]]], [.84, [[.42, 1.5], [1.38, .95], [1.6, .1]]]], e: (b, e) => e === 1 ? { ...P('Arrowhead wedge', 45, 120), outer: 1 } : e === 2 ? { ...P('Wedge side module', 45, 100), outer: 1 } : null },
  ],
  ring: [0, 1.62, -.1], tz: [1.6, .42], gun: { len: 5.55, r: .08, evac: .45, mant: [.38, .5, .7] },
  track: { xi: 1.05, xo: 1.7, wheels: 7, r: .35, z0: -2.5, z1: 2.35, front: [3.2, .88, .34], rear: [-3.2, .82, .36], rubber: 1 },
  mods: { hull: [['Driver', 'crew', .45, 1.05, 2.0, .55, .8, .9], ['Engine', 'engine', 0, 1.1, -2.7, 1.6, .85, 1.5], ['Transmission', 'trans', 0, .9, -3.55, 1.6, .5, .3], ['Hull ammunition', 'ammo', -.45, 1.1, 2.0, .7, .8, .9], ['Fuel tank', 'fuel', 1.35, 1.38, -2.4, .4, .35, 1.6], ['Fuel tank', 'fuel', -1.35, 1.38, -2.4, .4, .35, 1.6]],
    turret: [['Gunner', 'crew', .55, -.15, .4, .45, .95, .5], ['Commander', 'crew', .6, .05, -.4, .45, 1.05, .45], ['Loader', 'crew', -.6, 0, -.1, .45, 1.1, .45], ['Gun breech', 'gun', 0, .4, .5, .42, .42, 1.3], ['Bustle ammunition', 'ammo', -.6, .42, -1.8, 1.1, .55, .95, 'vent']] },
  extra: { cupola: [.55, .82, -.4, .33, .1], hatch: [[-.55, .83, -.3, .3]], mg: [-.55, .95, .1], skirt: P('Side skirt', 15, 30), sight: [[.15, .82, -.75, .34, .45, .34], [.7, .82, .55, .4, .22, .5]], bin: [0, .45, -2.62, 2.2, .45, .3], smoke: 1 },
},
];
export const COL = { DY, DARK, RUB };
