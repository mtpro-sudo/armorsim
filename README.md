# ArmorSim

An armour penetration sandbox for phones. Pick a round from 9 mm to 406 mm, spawn real tanks and see what gets through.

Play it on GitHub Pages at `https://<owner>.github.io/armorsim/`. There is no build step: the site is the repository root.

- **8 tanks**: Tiger I, T-34-85, M4A3E8 Sherman, Panther G, Maus, M1A2 Abrams, T-72B, Leopard 2A6, plus adjustable steel test plates
- **27 rounds**: ball, AP, APHE, APCR, APDS, APFSDS, HEAT, HESH and HE
- **Tools**: shoot, bullet spawner, armour inspector, move, delete, X-ray, bullet cam and slow motion down to 1/5000 speed

## Physics

| Part | Model |
| --- | --- |
| Flight | Gravity, G1/G7 drag |
| Solid shot | DeMarre, with slope effect depending on plate thickness and calibre |
| Long rods | Lanz-Odermatt, rod shortens as it penetrates |
| Speed after penetration | Lambert-Jonas |
| Shaped charge | Line-of-sight thickness, jet loses reach over distance, reactive armour |
| Blast | Fitted contact penetration, scaled impulse, quasi-static pressure inside the hull |
| Vehicles | Rigid bodies with real masses (cannon-es) |

Historic figures are rounded from published tables. Modern composite armour is classified, so those values are open estimates. The 400 mm ATHE shell is fictional. Damage to crew and components is a simplified game model.

## Run locally

`python3 -m http.server`, then open `http://localhost:8000`.

Libraries in `vendor/`: three.js, cannon-es (MIT), Barlow Condensed (OFL).
