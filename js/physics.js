// Pure terminal/exterior ballistics. No rendering here, so it can be unit tested in node.
export const RHO_AIR = 1.225, G = 9.81, MACH = 340;
const G7 = [[0, .12], [.8, .124], [.9, .146], [.95, .205], [1, .38], [1.05, .404], [1.2, .388], [1.5, .344], [2, .298], [2.5, .27], [3, .242], [4, .196], [5, .162]];
const G1 = [[0, .263], [.6, .203], [.8, .255], [.9, .342], [1, .481], [1.1, .588], [1.3, .659], [1.5, .657], [2, .593], [2.5, .54], [3, .513], [4, .501], [5, .5]];
const lerpTab = (t, x) => {
  for (let i = 1; i < t.length; i++) if (x < t[i][0]) { const [a, b] = [t[i - 1], t[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); }
  return t[t.length - 1][1];
};
/** Deceleration (m/s²) from drag at speed v. */
export function dragDecel(a, v) {
  const dia = (a.rod ? a.d : a.type === 'APDS' ? a.d : a.cal) / 1000, area = Math.PI * dia * dia / 4;
  const cd = a.rod ? .6 : a.ff * lerpTab(a.g === 'G1' ? G1 : G7, v / MACH);
  return .5 * RHO_AIR * v * v * cd * area / a.mass;
}
/** Speed left after flying `range` metres. */
export function speedAt(a, range) {
  let v = a.v;
  for (let x = 0; x < range; x += 5) v -= dragDecel(a, v) * 5 / v;
  return Math.max(v, 60);
}
const DEMARRE = 1.4283, RHO_T = 7850, BHN = 270;
/** Lanz-Odermatt line-of-sight perforation limit of a long rod, mm. */
export function lanzOdermatt({ L, D, mat }, v, cos = 1) {
  const [a, c0, c1, rho] = mat === 'DU' ? [.825, 90, -.0849, 18600] : [.994, 134.5, -.148, 17600];
  const s2 = (c0 + c1 * BHN) * BHN / rho, vk = v / 1000;
  return L * a / Math.tanh(.283 + .0656 * L / D) * Math.pow(Math.max(cos, .17), -.224) * Math.sqrt(rho / RHO_T) * Math.exp(-s2 / (vk * vk));
}
/** Contact blast perforation of a TNT-equivalent charge, mm (empirical fit). */
export const blastPen = w => 26 * Math.pow(w, .37);
/** Penetration in mm at speed v. For rods this is line of sight, otherwise at 0°. */
export function penetration(a, v, cos = 1) {
  if (a.rod) return lanzOdermatt(a.rod, v, cos);
  if (a.type === 'HEAT' || a.type === 'HESH') return a.pen;
  if (a.type === 'HE') return blastPen(a.tnt);
  return a.pen * Math.pow(v / a.v, DEMARRE);
}
export const isCE = a => a.type === 'HEAT' || a.type === 'HE' || a.type === 'HESH';
/** Resistance of a plate to this round, in the same terms as penetration(). */
export function resistance(a, plate, cos) {
  const c = Math.max(cos, .05), T = a.type === 'HEAT' ? plate.ce : plate.ke;
  if (a.type === 'HE' || a.type === 'HESH') return T;
  // Composite arrays are rated line-of-sight from the front, so scale from that angle.
  if (plate.comp) return T * Math.min(3, Math.max(.6, plate.cos0 / c));
  if (a.type === 'HEAT' || a.rod) return T / c;
  const td = T / a.d;
  const n = a.type === 'APCR' ? 1.75 : a.type === 'APDS' ? 1.4 : Math.min(1.8, Math.max(1, 1.38 * Math.pow(td, .15)));
  return T / Math.pow(c, n);
}
/** Impact angle from the normal (deg) beyond which the round glances off. */
export function ricochetAngle(a, plate) {
  if (a.type === 'HEAT') return 80;
  if (a.type === 'HE' || a.type === 'HESH') return 86;
  if (a.rod) return 81;
  const over = a.d / plate.ke;
  return over > 3 ? 88 : Math.min(85, Math.max(65, 60 + 10 * over));
}
/** What happens when `a` meets `plate` at speed v and cos(angle). `frac` is rod length left. */
export function strike(a, plate, v, cos, frac = 1) {
  const angle = Math.acos(Math.min(1, cos)) * 180 / Math.PI;
  const pen = penetration(a, v, plate.comp ? 1 : cos) * (a.rod ? frac : 1), need = resistance(a, plate, cos);
  const r = { angle, pen, need, result: 'stop', vr: 0, frac: 0 };
  if (angle > ricochetAngle(a, plate)) { r.result = 'ricochet'; return r; }
  if (pen <= need) return r;
  r.result = 'pen';
  if (a.rod) { r.frac = frac * (1 - need / pen); r.vr = v * Math.sqrt(1 - .12 * need / pen); }
  // Lambert-Jonas residual speed, ballistic limit from the inverted DeMarre equation.
  else r.vr = v * Math.sqrt(Math.max(.0004, 1 - Math.pow(need / pen, 2 / DEMARRE)));
  return r;
}
/** Quasi-static overpressure (Pa) of a charge bursting inside volume V m³. */
export const quasiStatic = (w, V) => .4 * w * 4.6e6 / V;
