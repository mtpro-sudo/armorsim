# ArmorSim

An armour penetration sandbox for phones and computers. Pick a round from 9 mm to the 800 mm Gustav, spawn real tanks and see what gets through.

Play it on GitHub Pages at `https://mtpro-sudo.github.io/armorsim/`. There is no build step: the site is the repository root.

- **8 tanks**: Tiger I, T-34-85, M4A3E8 Sherman, Panther G, Maus, M1A2 Abrams, T-72B, Leopard 2A6, plus adjustable steel test plates. Each has a modelled interior and crew
- **56 rounds**: ball, AP, APHE, APCR, APDS, APFSDS, HEAT, HESH, HE, guided and top-attack missiles, and superheavy shells up to 914 mm
- **2 maps**: a maintenance hangar and the open proving ground
- **Views**: X-ray, armour map, cutaway, bullet cam, free cam and crew cam. In crew cam you can aim and fire the gun, drive, or sit inside while a round comes in
- **X-ray hit replay**: after a damaging hit, an inset replays the shot through a glass model of the tank
- **Tools**: shoot, bullet spawner, armour inspector, move, delete, slow motion down to 1/5000 speed

## Controls

Touch: tap to fire, drag to look, pinch to zoom. Free cam, the gun sight and the driver seat add an on-screen stick.

| Key | Action |
| --- | --- |
| Click, drag, wheel, right drag | Fire, look, zoom, pan |
| WASD, Q E, Shift, N | Move, down and up, faster, slower |
| Space | Fire, hold for automatic |
| 1 to 5 | Tools, or seats in crew cam |
| F, C, V, B | Free cam, crew cam and next seat, sight, bullet cam |
| X | X-ray, armour map, cutaway |
| [ ] | Previous and next round |
| T, G, M, R, H | Spawn, ammunition, map, repair, hide interface |
| Z, P, L | Slow motion, pause, auto slow |
| F1, Esc | Help, close or leave a camera |

Resting the camera costs little: shadows, reflections and occlusion are only redrawn when something moves.

Graphics quality (Low, Medium, High) is in the menu. It drops by itself if the device cannot keep up.

## Physics

| Part | Model |
| --- | --- |
| Flight | Gravity, G1/G7 drag |
| Solid shot | DeMarre, with slope effect depending on plate thickness and calibre |
| Long rods | Lanz-Odermatt, rod shortens as it penetrates |
| Speed after penetration | Lambert-Jonas |
| Guided missiles | Steer onto the aim point, top-attack types climb and dive on the roof |
| Very large shells | Sweep a corridor as wide as the shell, 380 mm and up tear a tank apart |
| Shaped charge | Line-of-sight thickness, jet loses reach over distance, reactive armour |
| Blast | Fitted contact penetration, scaled impulse, quasi-static pressure inside the hull |
| Vehicles | Rigid bodies with real masses (cannon-es) |

Historic figures are rounded from published tables. Modern composite armour is classified, so those values are open estimates. The 400 mm ATHE shell is fictional. Rod sizes marked as estimated in the game are guesses from open sources. Interiors are simplified layouts, not exact copies. Damage to crew and components is a simplified game model.

## Run locally

`python3 -m http.server`, then open `http://localhost:8000`.

Libraries in `vendor/`: three.js, cannon-es (MIT), Saira and Saira Stencil One (OFL).

## Releasing

GitHub Pages publishes `main`. Raise every `?v=` number in `index.html` when files in `js` or `css` change, so browsers load the new version straight away.
