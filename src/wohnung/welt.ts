import { rgb, type Mesh, type Rgb } from "@/figur3d/formen";
import { clamp, ease, multiply, stretch, type M4, type V3 } from "@/figur3d/mathe";
import { compile, createFigure, load, type Figure, type Gl, type Loaded } from "@/figur3d/zeichnen";
import { CREASE, type Leaf } from "@/wohnung/blatt";
import { Repaint } from "@/wohnung/guete";
import { chance, paper } from "@/wohnung/pinsel";
import { chunksOf, inView, nearFirst, visible } from "@/wohnung/sicht";

/**
 * Zeichnet Damons Wohnung: draussen Köln in Tusche, drinnen Möbel mit
 * Pinselkontur, Sonne, die durch die Fenster auf den Boden fällt, und
 * Papierbögen, die im Raum hängen. Man steht mittendrin; alles hat echte Tiefe.
 */

// --- Tageszeiten ------------------------------------------------------------------------------
type Three = readonly [Rgb, Rgb, Rgb];
export type Palette = {
  sky: Rgb; haze: Rgb; disc: Rgb; cloud: Rgb; city: Three; water: readonly [Rgb, Rgb]; ink: Rgb;
  /** Wie die Luft drinnen alles färbt: in der Sonne, im Schatten. */
  bright: Rgb; shade: Rgb; figure: Rgb; text: Rgb;
  /** Sonne (0 bis 1), Lampen und Lichter der Stadt (0 bis 1). */
  sunny: number; lamp: number;
  /** Woher das Licht kommt; die Sonnenscheibe steht bei Winkel und Höhe `at`. */
  sun: V3; at: readonly [number, number, number];
};
const three = (a: string, b: string, c: string): Three => [rgb(a), rgb(b), rgb(c)];
export const PALETTES = {
  morgen: { sky: rgb("#7fd0ec"), haze: rgb("#ffe9d6"), disc: rgb("#fff8e4"), cloud: rgb("#fffdf8"), city: three("#3f7f9c", "#8cc3d2", "#f4faf8"), water: [rgb("#8fd3e4"), rgb("#d5f1f0")], ink: rgb("#14131c"), bright: [1.06, 1.02, 0.95], shade: [0.93, 0.91, 0.91], figure: [1, 1, 1], text: rgb("#123246"), sunny: 1, lamp: 0, sun: [-0.62, 0.52, -0.6], at: [-0.32, 0.2, 0.05] },
  tag: { sky: rgb("#3fa9f2"), haze: rgb("#d3edfd"), disc: rgb("#fffdf0"), cloud: rgb("#ffffff"), city: three("#2f6cb0", "#7cb6e6", "#ffffff"), water: [rgb("#58b3ef"), rgb("#b4e0fa")], ink: rgb("#14131c"), bright: [1.05, 1.03, 0.99], shade: [0.82, 0.89, 0.98], figure: [1, 1, 1], text: rgb("#0f2c4d"), sunny: 1, lamp: 0, sun: [-0.46, 0.52, -0.62], at: [0.16, 0.3, 0.045] },
  gold: { sky: rgb("#ffc56b"), haze: rgb("#fff1d6"), disc: rgb("#fffaf0"), cloud: rgb("#fff8ea"), city: three("#b85a3a", "#f0a06a", "#fff3e2"), water: [rgb("#f9b56f"), rgb("#ffe3ba")], ink: rgb("#1c1218"), bright: [1.09, 1.01, 0.84], shade: [0.93, 0.9, 0.9], figure: [1, 0.98, 0.94], text: rgb("#4c2414"), sunny: 1, lamp: 0.1, sun: [-0.4, 0.42, -0.66], at: [-0.24, 0.17, 0.055] },
  abend: { sky: rgb("#5b43c9"), haze: rgb("#ff9277"), disc: rgb("#ffe3a8"), cloud: rgb("#ff7f9c"), city: three("#3a2677", "#7e4db4", "#ff9f8d"), water: [rgb("#7350c6"), rgb("#ff977f")], ink: rgb("#150f22"), bright: [1.06, 0.8, 0.72], shade: [0.72, 0.64, 0.86], figure: [0.98, 0.88, 0.93], text: rgb("#fff0e2"), sunny: 1, lamp: 0.7, sun: [0.7, 0.34, -0.62], at: [0.2, 0.075, 0.07] },
  nacht: { sky: rgb("#131844"), haze: rgb("#4b48b4"), disc: rgb("#fff6da"), cloud: rgb("#2b2f78"), city: three("#171b4c", "#2b3180", "#5057b8"), water: [rgb("#1b2162"), rgb("#4046aa")], ink: rgb("#0b0b1a"), bright: [0.64, 0.66, 0.95], shade: [0.47, 0.49, 0.78], figure: [0.84, 0.84, 0.98], text: rgb("#fff6da"), sunny: 1, lamp: 1, sun: [-0.12, 0.95, 0.26], at: [-0.1, 0.24, 0.034] },
} satisfies Record<string, Palette>;
export type Hour = keyof typeof PALETTES;

const mixNumbers = (a: readonly number[], b: readonly number[], t: number) => a.map((value, n) => value + (b[n] - value) * t);
export function mixPalette(a: Palette, b: Palette, t: number): Palette {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((key) => {
    const [x, y] = [a[key], b[key]];
    if (typeof x === "number") return [key, x + ((y as number) - x) * t];
    return [key, typeof x[0] === "number" ? mixNumbers(x as readonly number[], y as readonly number[], t) : (x as readonly Rgb[]).map((one, n) => mixNumbers(one, (y as readonly Rgb[])[n], t))];
  })) as Palette;
}
const HOURS: [number, Hour][] = [[0, "nacht"], [5.4, "nacht"], [6.6, "morgen"], [11.4, "morgen"], [12.8, "tag"], [15.2, "tag"], [16.4, "gold"], [17.4, "gold"], [18.5, "abend"], [19.4, "abend"], [20.6, "nacht"], [30, "nacht"]];
/** Die Farben zu einer Uhrzeit in Stunden. Die Übergänge sind kurz, dazwischen steht die Stimmung. */
export function paletteAt(hour: number): Palette {
  const next = HOURS.findIndex(([at]) => at > hour);
  if (next <= 0) return PALETTES[next === 0 ? "morgen" : "nacht"];
  const [from, a] = HOURS[next - 1], [to, b] = HOURS[next], t = (hour - from) / (to - from);
  const mixed = mixPalette(PALETTES[a], PALETTES[b], t * t * (3 - 2 * t));
  // Wenn die Sonne den Lampen Platz macht, sind die Schatten kurz weg.
  return a !== b && (a === "nacht" || b === "nacht") ? { ...mixed, sunny: Math.abs(2 * t - 1) } : mixed;
}

// --- Kamera --------------------------------------------------------------------------------------
/** `yaw` 0 schaut zur Fensterwand (-z), positiv nach rechts; `pitch` nach oben. */
export type Camera = { eye: V3; yaw: number; pitch: number; fov: number };
type Lens = { view: M4; field: [number, number]; right: V3; up: V3; ahead: V3; f: number };
const NEAR = 0.15, FAR = 160;
export function lensOf({ eye, yaw, pitch, fov }: Camera, aspect: number): Lens {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)], f = 1 / Math.tan(fov / 2);
  const right: V3 = [cy, 0, sy], ahead: V3 = [sy * cp, sp, -cy * cp], up: V3 = [-sy * sp, cp, cy * sp];
  const dot = (a: V3) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
  const look = new Float32Array([right[0], up[0], -ahead[0], 0, right[1], up[1], -ahead[1], 0, right[2], up[2], -ahead[2], 0, -dot(right), -dot(up), dot(ahead), 1]);
  const lens = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (FAR + NEAR) / (NEAR - FAR), -1, 0, 0, (2 * FAR * NEAR) / (NEAR - FAR), 0]);
  return { view: multiply(lens, look), field: [aspect / f, 1 / f], right, up, ahead, f };
}

// --- Schattierer ------------------------------------------------------------------------------------
const TOP = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D grain;
vec4 rough(vec2 p) { return textureLod(grain, p, 0.); }
`;
/** Was vor dem Raum gemalt wird, fragt selbst nach, ob dort ein Möbel davor steht. Die Tiefe ins Bild zu schreiben wäre teurer. */
const HIDDEN = `uniform highp sampler2D deep; uniform vec2 whole;
bool behind() { return gl_FragCoord.z > textureLod(deep, gl_FragCoord.xy / whole, 0.).r; }
`;
const FULL_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; out vec2 at; void main() { at = corner; gl_Position = vec4(corner, 1., 1.); }`;
const SKY = `${TOP}
in vec2 at; out vec4 color; uniform vec3 right, up, ahead, sky, haze, disc, cloud, sunAt; uniform vec2 field; uniform float pixel, time, night;
void main() {
  vec3 d = normalize(right * at.x * field.x + up * at.y * field.y + ahead); float az = atan(d.x, -d.z), el = asin(clamp(d.y, -1., 1.));
  // Wenige grosse Flächen mit Pinselkante statt eines Verlaufs.
  float hair = rough(vec2(az * .5, el * 5.)).b, edge = el + (rough(vec2(az * .3, .2)).g - .5) * .05 + (hair - .5) * .02;
  vec3 c = mix(haze, mix(haze, sky, .45), smoothstep(.045, .05, edge)); c = mix(c, mix(haze, sky, .78), smoothstep(.115, .12, edge)); c = mix(c, sky, smoothstep(.2, .205, edge));
  c *= 1. + (hair - .5) * .045;
  vec2 q = vec2(sin(az - sunAt.x) * cos(el), el - sunAt.y); float round = sunAt.z * (1. + .05 * (rough(vec2(atan(q.y, q.x) * .32, .5)).g - .5));
  c = mix(c, disc, smoothstep(pixel, -pixel, length(q) - round));
  // Sterne
  vec2 cell = floor(vec2(az, el) * 90.), in_ = fract(vec2(az, el) * 90.) - .5; float pick = fract(sin(dot(cell, vec2(12.99, 78.2))) * 43758.5);
  c = mix(c, disc, night * step(.965, pick) * smoothstep(.16, .08, length(in_)) * step(.06, el));
  // Wolken in einem Zug, mit harter Kante
  float puff = rough(vec2(az * .42 + time * .0012, el * 1.9 + .3)).r * .62 + rough(vec2(az * .9 - time * .001, el * 4.2)).g * .38; float k = smoothstep(.625, .632, puff + (hair - .5) * .05) * smoothstep(.05, .1, el);
  c = mix(c, cloud, k * .9);
  color = vec4(c, 1.);
}`;

const CITY_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec4 frame; uniform float depth; out vec2 uv;
void main() { uv = vec2(corner.x * .5 + .5, .5 - corner.y * .5); gl_Position = view * vec4(frame.x + corner.x * frame.z, frame.y + corner.y * frame.w, depth, 1.); }`;
const CITY = `${TOP}
in vec2 uv; out vec4 color; uniform sampler2D picture; uniform vec3 city[3], water[2], ink, haze; uniform float lamp, drawn, time;
const float BANK = .735;
void main() {
  vec4 t = texture(picture, uv, -.8); float river = step(BANK, uv.y); if (t.a < .03 && river < .5) discard; float l = t.r / max(t.a, .01);
  // Erst kommen die Linien, dann läuft die Farbe nach: So zeichnet sich die Stadt vor unseren Augen.
  float ragged = uv.x + (rough(vec2(uv.y * 1.7, uv.x * .2)).b - .5) * .12, lines = smoothstep(0., .02, drawn * 1.5 - ragged), fill = smoothstep(0., .03, drawn * 1.5 - .36 - ragged);
  float wash = rough(uv * vec2(3.1, 1.4)).g, streak = rough(vec2(uv.x * 1.2 + time * .002, uv.y * 14.)).b;
  vec3 c = mix(mix(city[0], city[1], smoothstep(.36, .62, l + (wash - .5) * .1)), city[2], smoothstep(.74, .9, l));
  vec3 w = mix(water[0], water[1], smoothstep(.5, .54, rough(vec2(uv.x * .9 - time * .003, uv.y * 9.)).g + (streak - .5) * .2)); w = mix(mix(w, city[0], .4), w, smoothstep(.6, .9, l));
  c = mix(c, w, river * step(.5, smoothstep(.86, .9, l) + step(.8, uv.y)) );
  // Lichter in den Fenstern
  vec2 grid = uv * vec2(760., 330.), cell = floor(grid), in_ = fract(grid); float pick = fract(sin(dot(cell, vec2(41.3, 17.9))) * 9173.1);
  float window = step(.9, pick) * step(.3, in_.x) * step(in_.x, .72) * step(.22, in_.y) * step(in_.y, .82) * step(.4, l) * step(l, .9) * (1. - river) * step(.3, uv.y);
  c = mix(c, vec3(1., .86, .5), window * lamp);
  // Sein Spiegelbild im Fluss
  c += vec3(1., .78, .42) * river * lamp * .22 * step(.72, rough(vec2(uv.x * 5., .3)).b) * step(.45, streak);
  vec3 pen = mix(ink, haze, .16); c = mix(c, haze, .06);
  float line = smoothstep(.34, .12, l); c = mix(mix(haze, c, fill), pen, line * lines);
  float a = max(river, t.a) * max(fill, line * lines); color = vec4(c * a, a);
}`;

const FLOOR = `
uniform vec3 floorA, floorB, ink, bright, shade; uniform float tiles, bold, lamp; uniform vec2 zone;
vec3 floorTone(vec3 p, float sunlit, vec3 eye) {
  // Dielen laufen auf uns zu, jede eine Spur anders. In der Küche liegen Platten.
  float far = distance(p, eye), w = mix(.58, .9, tiles), lane = p.x / w, id = floor(lane), off = fract(sin(id * 91.7) * 437.5), run = (p.z + off * 2.3 * (1. - tiles)) / mix(2.6, .9, tiles), pick = fract(sin(id * 12.9 + floor(run) * 78.2) * 4375.5);
  float streak = rough(vec2(p.x * 1.1, p.z * .07 + off)).b, wash = rough(p.xz * .06).g;
  vec3 c = mix(floorA, floorB, .1 + .22 * pick + .4 * smoothstep(.5, .56, wash + (streak - .5) * .3) * .5) * (1. + (streak - .5) * .07);
  c *= mix(shade, bright, sunlit);
  float pen = .006 + .012 * rough(vec2(p.z * .11, off)).g, px = fwidth(p.x) * .7, e = abs(fract(lane + .5) - .5) * w, pz = fwidth(p.z) * .7, g = abs(fract(run + .5) - .5) * mix(2.6, .9, tiles);
  float seam = smoothstep(pen + px, pen - px * .2, e) * smoothstep(.3, .5, rough(vec2(p.z * .05 + off, .3)).g + .2), joint = smoothstep(pen + pz, pen - pz * .2, g);
  return mix(c, ink, max(seam, joint) * .55 * smoothstep(13., 4., far));
}
`;
const FLOOR_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec2 zone, reach; uniform float edge; out vec3 world;
void main() { world = vec3(mix(zone.x, zone.y, corner.x * .5 + .5), 0., min(edge, mix(reach.x, reach.y, corner.y * .5 + .5))); gl_Position = view * vec4(world, 1.); }`;
const FLOOR_FRAGMENT = `${TOP}
in vec3 world; out vec4 color; uniform vec3 eye; uniform float sunny; uniform sampler2D umbra; uniform vec2 reach;
${FLOOR}
void main() {
  // Was im Schatten liegt, steht schon fertig auf einer Karte vom Boden. Ihre Kante wird hier wieder hart.
  float s = texture(umbra, vec2((world.x - zone.x) / (zone.y - zone.x), (world.z - reach.x) / (reach.y - reach.x))).r, e = clamp(fwidth(s), .02, .5);
  color = vec4(floorTone(world, sunny * (1. - smoothstep(.5 - e, .5 + e, s)), eye), 1.);
}`;
/** Schatten: dieselben Körper, von der Sonne platt auf den Boden gedrückt. Dort sieht der Boden so aus, als käme kein Licht hin. */
const SHADOW_VERTEX = `#version 300 es
layout(location=0) in vec3 place; uniform mat4 view, model; uniform vec3 sun; uniform float lift; out vec3 world;
void main() { vec4 p = model * vec4(place, 1.); world = p.xyz - sun * (max(p.y, 0.) / sun.y); world.y = lift; gl_Position = view * vec4(world, 1.); }`;
const SHADOW_FRAGMENT = `${TOP}${HIDDEN}
in vec3 world; out vec4 color; uniform vec3 eye;
${FLOOR}
void main() { if (world.x < zone.x || world.x > zone.y || behind()) discard; color = vec4(floorTone(world, 0., eye), 1.); }`;

const MARK_FRAGMENT = `#version 300 es
precision highp float; in vec3 world; out vec4 color; uniform vec2 zone; void main() { if (world.x < zone.x || world.x > zone.y) discard; color = vec4(1.); }`;

const SOLID_VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 facing; layout(location=2) in vec3 rim; layout(location=3) in vec3 base; layout(location=4) in vec3 dark; layout(location=5) in float gloss;
uniform sampler2D grain; uniform mat4 view, model; uniform vec2 pixel; uniform float line, focal, low, high; uniform vec3 eye; out vec3 n, world, lit, shaded; out float own;
void main() {
  vec4 at = model * vec4(place, 1.); world = at.xyz; n = mat3(model) * facing; lit = base; shaded = dark; own = gloss;
  if (line > 0.) at.xyz += normalize(eye - at.xyz) * .008;
  gl_Position = view * at;
  if (line > 0.) {
    vec3 edge = normalize(mat3(model) * rim); vec2 away = (view * vec4(edge, 0.)).xy / pixel; float flank = length(cross(edge, normalize(eye - world)));
    float press = .45 + 1.15 * textureLod(grain, place.xy * .31 + place.z * .17, 0.).g, thick = clamp(line * focal / gl_Position.w, low, high);
    gl_Position.xy += normalize(away + 1e-5) * pixel * thick * press * min(1., 2.2 * flank) * gl_Position.w;
    if (gloss < 0.) gl_Position = vec4(2., 2., 2., 1.);
  }
}`;
const SOLID_FRAGMENT = `${TOP}
in vec3 n, world, lit, shaded; in float own; out vec4 color; uniform float line, sunny, lamp; uniform vec3 eye, ink, bright, shade, sun; uniform vec4 panes[6]; uniform int count; uniform float wall;
const vec3 KEY = vec3(-.42, .74, .53);
void main() {
  if (line > 0.) { color = vec4(ink, 1.); return; }
  if (own < -1.5) { color = vec4(lit, 1.); return; }
  vec3 N = normalize(n); vec2 cloth = vec2(world.x + world.z * .6, world.y + world.z * .35);
  // Mit Verkleinerungsstufen: Aus der Ferne flimmert das Korn sonst, und es kostet mehr.
  float soft = texture(grain, cloth * .14).g, fine = texture(grain, cloth * .9).b, streak = texture(grain, vec2(cloth.x * 1.3 + cloth.y * .4, cloth.y * .12)).b;
  float d = dot(N, KEY) + .1 * (soft - .5) + .04 * (fine - .5), e = max(fwidth(d), .004);
  vec3 c = mix(shaded, lit, smoothstep(-e, e, d - .12));
  // Sonne durch die Scheiben: harte Flecken auf Wänden und Möbeln.
  float hit = 0., t = (wall - world.z) / sun.z;
  if (t > 0. && dot(N, sun) > .04) { vec2 q = world.xy + sun.xy * t; for (int i = 0; i < count; i++) { vec4 p = panes[i]; hit = max(hit, step(p.x, q.x) * step(q.x, p.y) * step(p.z, q.y) * step(q.y, p.w)); } }
  c *= mix(shade, bright, max(hit * sunny, lamp * .35)) * (1. + (streak - .5) * .07);
  color = vec4(c, 1.);
}`;
/** Was er in der Hand hält, auf seiner eigenen kleinen Fläche: Auch davor kann ein Möbel stehen. So steckt der Löffel im Topf und nicht davor. */
const HELD_FRAGMENT = SOLID_FRAGMENT.replace("void main() {", `uniform highp sampler2D deep; uniform vec4 spot;
void main() {
  if (gl_FragCoord.z > textureLod(deep, (gl_FragCoord.xy + spot.xy) * spot.zw, 0.).r) discard;`);

const GLASS_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec4 pane; uniform float wall; out vec2 at; void main() { vec2 p = vec2(mix(pane.x, pane.y, corner.x * .5 + .5), mix(pane.z, pane.w, corner.y * .5 + .5)); at = p; gl_Position = view * vec4(p, wall, 1.); }`;
const GLASS = `${TOP}
in vec2 at; out vec4 color; uniform vec4 pane; uniform vec3 tint; uniform float slide;
void main() {
  // Zwei schräge Lichtbahnen, mit trockenem Pinsel gezogen.
  float s = at.x - pane.x + (at.y - pane.z) * .55 - slide, hair = (rough(vec2(s * .9, at.y * .05)).b - .5) * .05, w = pane.y - pane.x, e = fwidth(s);
  float band = smoothstep(w * .74 - e, w * .74 + e, s + hair) * smoothstep(w * 1.02 + e, w * 1.02 - e, s - hair) + smoothstep(w * 1.1 - e, w * 1.1 + e, s + hair) * smoothstep(w * 1.17 + e, w * 1.17 - e, s - hair);
  float a = band * .2; color = vec4(tint * a, a);
}`;

const SHEET_VERTEX = `#version 300 es
layout(location=0) in vec2 uv; uniform mat4 view, model; uniform vec4 form, leaf, tips; uniform vec2 part; uniform float time, phase, blow; out vec2 at; out vec3 n;
float soft(float a) { return abs(a) < 1e-3 ? 1. : sin(a) / a; }
void main() {
  if (leaf.x != 0.) {
    // Ein Blatt am Falz, gebogen wie onLeaf in blatt.ts. leaf: Seite, Winkel am Falz, Biegung bis zum Rand, Abstand davor. tips: wie weit oben der Falz kippt und wie weit der Rand, wie weit der Rand hinaufgezogen ist, und wie viel grösser es ist.
    float u = (leaf.x > 0. ? uv.x : 1. - uv.x) * (1. + tips.w / form.x), v = uv.y + (2. * uv.y - 1.) * tips.w / form.y;
    float r = form.x * u * soft(leaf.z * u * .5), mid = leaf.y + leaf.z * u * .5, turned = leaf.y + leaf.z * u, free = max(0., v - ${CREASE}), h = tips.x * free / (1. - ${CREASE}), l = tips.y * u * u * free / (1. - ${CREASE}), over = h * cos(turned) + l, far = form.y * free * soft(over * .5);
    vec3 face = vec3(-sin(turned) * leaf.x, 0., cos(turned)), own = vec3(0., -sin(over), 0.) + cos(over) * face, lean = vec3(0., 0., sin(h * .5)) + sin(l * .5) * face;
    vec3 place = vec3(leaf.x * r * cos(mid), form.y * min(v, ${CREASE}) + far * sqrt(1. - dot(lean, lean)) + tips.z * u * u, r * sin(mid)) + far * lean + leaf.w * own;
    n = mat3(model) * own; at = vec2(mix(part.x, part.y, uv.x), uv.y); gl_Position = view * model * vec4(place, 1.); return;
  }
  // form: Breite, Höhe, Biegung, wie weit diese Lage vor dem Papier schwebt.
  float x = mix(part.x, part.y, uv.x) - .5, y = uv.y, wave = sin(time * 1.15 + phase + y * 2.4) * blow * (1. - y);
  vec4 p = model * vec4(x * form.x, y * form.y, form.w - form.z * 4. * x * x + wave + sin(time * .9 + phase + x * 5.) * blow * .35 * (1. - y), 1.);
  n = mat3(model) * normalize(vec3(8. * x * form.z / form.x, 0., 1.)); at = vec2(mix(part.x, part.y, uv.x), uv.y); gl_Position = view * p;
}`;
const SHEET_FRAGMENT = `${TOP}${HIDDEN}
in vec2 at; in vec3 n; out vec4 color; uniform sampler2D picture; uniform vec3 tint; uniform float layer, fade, screen, sides;
void main() {
  vec4 t = texture(picture, sides > .5 ? vec2(at.x * .5 + layer * .5, 1. - at.y) : vec2(at.x, 1. - at.y), -.7); if (t.a < .02 || behind()) discard;
  vec3 c = t.rgb / t.a; if (!gl_FrontFacing) c = layer > .5 ? vec3(.1) : vec3(.93, .93, .95);
  float d = dot(normalize(n) * (gl_FrontFacing ? 1. : -1.), normalize(vec3(-.5, .5, .7))), e = max(fwidth(d), .004);
  c *= mix(mix(.9, 1., smoothstep(-e, e, d - .5 + .04 * (rough(at * vec2(.2, 1.)).b - .5))) * tint, vec3(1.), screen);
  float a = t.a * fade; color = vec4(c * a, a);
}`;

const SPECK_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; layout(location=1) in vec4 at; layout(location=2) in vec4 kind; layout(location=3) in vec3 paint;
uniform mat4 view; uniform vec3 right, up; out vec2 q; flat out float type, shade; flat out vec3 tone;
void main() {
  // at: Ort, Grösse; kind: Drehung, Streckung, Art (0 Papierschnipsel, 1 Tuschespritzer, 2 Schatten am Boden, 3 Lichtpunkt, 4 Wassertropfen), Zufall.
  vec2 c = corner * 2. - 1.; q = c; type = kind.z; shade = kind.w; tone = paint; float s = sin(kind.x), k = cos(kind.x); vec3 p = at.xyz;
  if (kind.z > 1.5 && kind.z < 2.5) p += vec3(c.x * k - c.y * kind.y * s, 0., c.x * s + c.y * kind.y * k) * at.w;
  else { vec2 r = vec2(c.x * k - c.y * kind.y * s, c.x * s + c.y * kind.y * k); p += (right * r.x + up * r.y) * at.w; }
  gl_Position = view * vec4(p, 1.);
}`;
const SPECK_FRAGMENT = `${TOP}${HIDDEN}
in vec2 q; flat in float type, shade; flat in vec3 tone; out vec4 color; uniform vec3 ink;
void main() {
  if (behind()) discard; float r = length(q), k; vec3 c = tone;
  if (type < .5) { vec2 b = abs(q); float e = fwidth(b.x) + fwidth(b.y), edge = max(b.x, b.y); k = smoothstep(1., 1. - e, edge); c = mix(tone, ink, smoothstep(.72 - e, .72, edge)); }
  else if (type < 1.5) { float a = atan(q.y, q.x), rim = .5 + .5 * rough(vec2(a * .32 + shade, shade)).g; k = smoothstep(rim, rim - fwidth(r) * 1.5, r); c = ink; }
  else if (type < 2.5) { float rim = .84 + .26 * (rough(vec2(q.y * .25, q.x * .02 + shade)).b - .5); k = smoothstep(rim, rim - .05, r) * .3; c = ink; }
  else if (type > 3.5) { float e = fwidth(r) * 1.5; k = smoothstep(1., 1. - e, r); c = mix(mix(tone, vec3(1.), step(length(q - vec2(-.22, .3)), .24)), ink, smoothstep(.66 - e, .66, r)); }
  else { k = smoothstep(1., .2, r) * shade; color = vec4(tone * k, 0.); return; }
  if (k < .01) discard; color = vec4(c * k, k);
}`;
/** Für die Tiefe allein braucht es keine Farbe. */
const NOTHING = `#version 300 es
precision lowp float; out vec4 color; void main() { color = vec4(0.); }`;
/** Setzt seine Malfläche an ihren Platz. */
const PLACE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform vec4 spot; uniform vec2 whole, full; out vec2 uv; void main() { vec2 c = corner * .5 + .5; uv = c * spot.zw / full; gl_Position = vec4((spot.xy + c * spot.zw) / whole * 2. - 1., 0., 1.); }`;
const PLACE = `#version 300 es
precision highp float; in vec2 uv; out vec4 color; uniform sampler2D picture; void main() { color = texture(picture, uv); }`;
/** Der Raum, wie er zuletzt gemalt wurde, darüber das Papierkorn. Nach einer Bewegung blendet das scharfe Bild über das grobe. */
const COPY = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform sampler2D scene, before, sheet; uniform vec2 repeat; uniform float turn;
void main() {
  vec2 uv = at * .5 + .5; vec3 c = texture(scene, uv).rgb; if (turn < 1.) c = mix(texture(before, uv).rgb, c, turn);
  color = vec4(c * texture(sheet, at * repeat).g, 1.);
}`;

/** So fein ist die Karte der Schatten am Boden eines Zimmers. */
const CAST = { wide: 1024, high: 2048 };

// --- Was in der Wohnung steht -----------------------------------------------------------------------------
export type Sheet = {
  /** Mitte der Unterkante, wohin er schaut (0 auf uns zu), wie er kippt und rollt. */
  at: V3; yaw: number; tip: number; roll?: number; /** Liegt er auf einem Ding, das sich bewegt, dann steht hier genau, wo. */ model?: M4; wide: number; high: number; bend: number; blow: number; phase: number;
  /** Wie weit die vordere Lage vor dem Papier schwebt; 0 heisst: es gibt nur eine. */
  pop: number; /** Der Ausschnitt der vorderen Lage, auf dem etwas ist. */ front?: readonly [number, number]; fade: number; picture: HTMLCanvasElement; version: number; /** Ein Bildschirm leuchtet von selbst. */ screen?: boolean;
  /** Eine Zeitung: lauter Blätter an einem Falz (`blatt.ts`), der Reihe nach gezeichnet. Breite und Höhe gelten dann für ein Blatt, der Ursprung ist unten am Falz. */ leaves?: readonly Leaf[];
};
export type Speck = { x: number; y: number; z: number; size: number; spin: number; tip: number; type: 0 | 1 | 2 | 3 | 4; shade: number; tone: Rgb };
export type RoomLook = { mesh: Mesh; /** Was von oben gesehen aufgeht, siehe `moebel.ts`. */ shell?: Partial<Record<"lid" | "left" | "right" | "outer" | "cut", Mesh>>; x: number; floor: readonly [Rgb, Rgb]; tiles: number; panes: readonly (readonly [number, number, number, number])[]; /** Eigenes Licht im Zimmer, auch am Tag gedämpft. */ dim?: number };
export type Frame = {
  /** Wie fein der Raum gemalt wird, solange wir unterwegs sind: 1 ist so fein wie im Stand. */ motion?: number; /** Nur zum Messen: was diesmal wegbleibt. */ skip?: Set<string>;
  /** Von oben gesehen: wie weit das Haus offen ist (0 bis 1), wie hoch die fünf Trennwände stehen und wo der Boden vorn aufhört. */ open?: { share: number; walls: readonly number[]; edge: number };
  camera: Camera; palette: Palette; time: number; drawn: number; /** Wie hell jedes Zimmer gerade ist; 1 ist so, wie es gebaut wurde. */ light?: readonly number[]; /** Was sich im Raum bewegt, etwa eine Tür: welches Zimmer, welches Teil, wo. */ parts?: readonly { room: number; name: string; model: M4 }[]; sheets: readonly Sheet[]; specks: readonly Speck[];
  figure?: { at: V3; size: number; scene: Parameters<Figure["draw"]>[0]; /** Was er in den Händen hält, in seinen Massen. */ props?: readonly { name: string; model: M4 }[]; /** So weit reicht er zur Seite, in seinen Massen. */ half?: number };
};
export type World = {
  /** Lädt Bilder schon einmal hoch, damit es beim ersten Blick nicht stockt. */
  warm: (list: readonly HTMLCanvasElement[]) => void;
  resize: (width: number, height: number, sharp: number) => void; /** Sagt, ob der Raum gerade in Bewegung ist. */ draw: (frame: Frame) => boolean;
  project: (at: V3) => { x: number; y: number; depth: number; scale: number };
  ray: (x: number, y: number) => { from: V3; way: V3 };
};
/** Wo die Stadt steht: Mitte, und wie breit sie ist. Die Uferkante liegt knapp unter dem Horizont. */
export const CITY_AT = { x: -6.5, half: 40, y: -2 + (0.735 - 0.5) * 2 * 40 * 0.42413 };
/** Wände und Boden in Einheiten der Welt: halbe Zimmerbreite, Fensterwand, wie weit der Boden nach vorn reicht. */
export type Plan = { half: number; wall: number; front: number };

function grainTexture(gl: Gl): WebGLTexture {
  const size = 256, data = new Uint8Array(size * size * 4);
  [8, 16, 32, 64].forEach((cells, channel) => {
    const grid = Array.from({ length: cells * cells }, (_, n) => chance(n * 1.31 + channel * 97.7)), at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
      const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      data[(y * size + x) * 4 + channel] = 255 * ((at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t);
    }
  });
  const texture = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  gl.generateMipmap(gl.TEXTURE_2D); for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  return texture;
}
function pictureTexture(gl: Gl, picture: TexImageSource, repeat = false): WebGLTexture {
  const texture = gl.createTexture()!, sharp = gl.getExtension("EXT_texture_filter_anisotropic"), edge = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return texture;
}
/** Viele kleine Vierecke auf einmal. */
function swarm(gl: Gl, sizes: readonly number[], most: number) {
  const array = gl.createVertexArray()!, stride = sizes.reduce((a, b) => a + b, 0), data = new Float32Array(stride * most), buffer = gl.createBuffer()!;
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  let offset = 0;
  sizes.forEach((size, n) => { gl.enableVertexAttribArray(n + 1); gl.vertexAttribPointer(n + 1, size, gl.FLOAT, false, stride * 4, offset); gl.vertexAttribDivisor(n + 1, 1); offset += size * 4; });
  gl.bindVertexArray(null);
  return (rows: readonly (readonly number[])[]) => {
    const count = Math.min(rows.length, most);
    if (count === 0) return;
    for (let n = 0; n < count; n += 1) data.set(rows[n], n * stride);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * stride);
    gl.bindVertexArray(array); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count); gl.bindVertexArray(null);
  };
}
/** So steht das Haus, wenn wir im Zimmer sind. */
const CLOSED = { share: 0, walls: [1, 1, 1, 1, 1], edge: 99 };
const SAME: M4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** Ein Bogen hängt an seiner Oberkante: drehen, kippen, rollen um den Punkt oben in der Mitte. */
export function modelOf({ at, yaw, tip, roll = 0, high, model }: Sheet): M4 {
  if (model) return model;
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip), Math.cos(roll), Math.sin(roll)];
  const r = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz, -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz, sy * cx, -sx, cy * cx];
  return new Float32Array([r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, at[0] - r[3] * high, at[1] + high - r[4] * high, at[2] - r[5] * high, 1]);
}
export function createWorld(canvas: HTMLCanvasElement, skyline: TexImageSource, rooms: readonly RoomLook[], { half, wall, front }: Plan, props: Record<string, Mesh> = {}): World | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const sky = compile(gl, FULL_VERTEX, SKY), city = compile(gl, CITY_VERTEX, CITY), floor = compile(gl, FLOOR_VERTEX, FLOOR_FRAGMENT), shadow = compile(gl, SHADOW_VERTEX, SHADOW_FRAGMENT), solid = compile(gl, SOLID_VERTEX, SOLID_FRAGMENT), solidDeep = compile(gl, SOLID_VERTEX, NOTHING), solidHeld = compile(gl, SOLID_VERTEX, HELD_FRAGMENT), floorDeep = compile(gl, FLOOR_VERTEX, NOTHING), glass = compile(gl, GLASS_VERTEX, GLASS), sheets = compile(gl, SHEET_VERTEX, SHEET_FRAGMENT), specks = compile(gl, SPECK_VERTEX, SPECK_FRAGMENT), mark = compile(gl, SHADOW_VERTEX, MARK_FRAGMENT), copy = compile(gl, FULL_VERTEX, COPY), stamp = compile(gl, PLACE_VERTEX, PLACE);
  type Program = ReturnType<typeof compile>;
  const figure = createFigure(gl), grain = grainTexture(gl), cityTexture = pictureTexture(gl, skyline), sheetGrain = pictureTexture(gl, paper(512, 512, 0.55), true);
  const full = load(gl, { data: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3]) }, [2], gl.STATIC_DRAW);
  const cols = 14, rows = 10, sheetMesh = load(gl, {
    data: new Float32Array(Array.from({ length: (cols + 1) * (rows + 1) }, (_, n) => [(n % (cols + 1)) / cols, Math.floor(n / (cols + 1)) / rows]).flat()),
    index: new Uint16Array(Array.from({ length: cols * rows }, (_, n) => { const a = Math.floor(n / cols) * (cols + 1) + (n % cols), b = a + cols + 1; return [a, a + 1, b + 1, a, b + 1, b]; }).flat()),
  }, [2], gl.STATIC_DRAW);
  const shadowMap = () => {
    const picture = gl.createTexture()!, flat = gl.createFramebuffer()!; gl.bindTexture(gl.TEXTURE_2D, picture); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.R8, CAST.wide, CAST.high);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0); return { picture, flat, key: "" };
  };
  const homes = rooms.map((room, number) => { const mesh = nearFirst(room.mesh); return { ...room, number, loaded: load(gl, mesh, [3, 3, 3, 3, 3, 1], gl.STATIC_DRAW), hull: Object.entries(room.shell ?? {}).map(([part, shell]) => ({ part, loaded: load(gl, shell, [3, 3, 3, 3, 3, 1], gl.STATIC_DRAW) })), chunks: chunksOf(mesh), cast: shadowMap(), zone: [room.x - half, room.x + half] as const }; });
  const held = Object.fromEntries(Object.entries(props).map(([name, mesh]) => [name, load(gl, mesh, [3, 3, 3, 3, 3, 1], gl.STATIC_DRAW)]));
  const dust = swarm(gl, [4, 4, 3], 420), pictures = new Map<HTMLCanvasElement, { texture: WebGLTexture; version: number }>();
  /** Der fertige Raum. Wann er neu gemalt wird und wie fein, sagt `guete.ts`. Es gibt zwei feste Flächen: eine scharfe für den Stand und eine leichte für unterwegs. Nach einer Bewegung blendet die eine über die andere. */
  const surface = () => ({ fine: gl.createFramebuffer()!, flat: gl.createFramebuffer()!, paint: gl.createRenderbuffer()!, depth: gl.createRenderbuffer()!, picture: gl.createTexture()!, deep: gl.createTexture()!, width: 0, height: 0 });
  type Surface = ReturnType<typeof surface>;
  const still = surface(), moving = surface(), repaint = new Repaint(), room = { now: still, past: still, turn: 1, clock: 0, seen: 0, moved: 0 };
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  /** Damon bekommt eine eigene kleine Fläche mit glatten Kanten, gerade so gross wie er. Der Rest braucht das nicht. */
  const hero = { fine: gl.createFramebuffer()!, flat: gl.createFramebuffer()!, paint: gl.createRenderbuffer()!, depth: gl.createRenderbuffer()!, picture: gl.createTexture()!, width: 0, height: 0 };
  function fit(width: number, height: number) {
    if (hero.width >= width && hero.height >= height) return;
    hero.width = Math.max(hero.width, Math.ceil(width / 64) * 64); hero.height = Math.max(hero.height, Math.ceil(height / 64) * 64);
    for (const [store, format, place] of [[hero.paint, gl!.RGBA8, gl!.COLOR_ATTACHMENT0], [hero.depth, gl!.DEPTH_COMPONENT24, gl!.DEPTH_ATTACHMENT]] as const) { gl!.bindRenderbuffer(gl!.RENDERBUFFER, store); gl!.renderbufferStorageMultisample(gl!.RENDERBUFFER, samples, format, hero.width, hero.height); gl!.bindFramebuffer(gl!.FRAMEBUFFER, hero.fine); gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER, place, gl!.RENDERBUFFER, store); }
    gl!.bindTexture(gl!.TEXTURE_2D, hero.picture); gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA8, hero.width, hero.height, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
    for (const [name, value] of [[gl!.TEXTURE_MIN_FILTER, gl!.NEAREST], [gl!.TEXTURE_MAG_FILTER, gl!.NEAREST], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, name, value);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, hero.flat); gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, hero.picture, 0);
  }
  /** Legt eine Fläche an. Das kostet, deshalb nur, wenn sie wirklich anders gross ist. */
  function measure(to: Surface, width: number, height: number, count: number) {
    if (to.width === width && to.height === height) return;
    to.width = width; to.height = height;
    for (const [store, format, place] of [[to.paint, gl!.RGBA8, gl!.COLOR_ATTACHMENT0], [to.depth, gl!.DEPTH_COMPONENT24, gl!.DEPTH_ATTACHMENT]] as const) { gl!.bindRenderbuffer(gl!.RENDERBUFFER, store); gl!.renderbufferStorageMultisample(gl!.RENDERBUFFER, count, format, width, height); gl!.bindFramebuffer(gl!.FRAMEBUFFER, to.fine); gl!.framebufferRenderbuffer(gl!.FRAMEBUFFER, place, gl!.RENDERBUFFER, store); }
    for (const [texture, inside, format, type, place, filter] of [[to.picture, gl!.RGBA8, gl!.RGBA, gl!.UNSIGNED_BYTE, gl!.COLOR_ATTACHMENT0, gl!.LINEAR], [to.deep, gl!.DEPTH_COMPONENT24, gl!.DEPTH_COMPONENT, gl!.UNSIGNED_INT, gl!.DEPTH_ATTACHMENT, gl!.NEAREST]] as const) {
      gl!.bindTexture(gl!.TEXTURE_2D, texture); gl!.texImage2D(gl!.TEXTURE_2D, 0, inside, width, height, 0, format, type, null);
      for (const [name, value] of [[gl!.TEXTURE_MIN_FILTER, filter], [gl!.TEXTURE_MAG_FILTER, filter], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, name, value);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, to.flat); gl!.framebufferTexture2D(gl!.FRAMEBUFFER, place, gl!.TEXTURE_2D, texture, 0);
    }
  }
  let size = { width: 1, height: 1, sharp: 1 }, last: Camera = { eye: [0, 1, 0], yaw: 0, pitch: 0, fov: 1 }, lens: Lens = lensOf(last, 1);

  const wears = (program: Program) => { gl.useProgram(program.program); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, grain); gl.uniform1i(program.at("grain"), 1); gl.activeTexture(gl.TEXTURE0); };
  const number = (program: Program, values: Record<string, number>) => { for (const [name, value] of Object.entries(values)) gl.uniform1f(program.at(name), value); };
  const vector = (program: Program, values: Record<string, V3 | readonly V3[]>) => { for (const [name, value] of Object.entries(values)) gl.uniform3fv(program.at(name), typeof value[0] === "number" ? (value as V3) : (value as readonly V3[]).flat()); };
  const shape = ({ array, count }: Loaded) => { gl.bindVertexArray(array); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0); };
  const pieces = ({ array }: Loaded, list: readonly { from: number; count: number }[]) => { gl.bindVertexArray(array); for (const { from, count } of list) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2); };

  return {
    warm(list) { for (const picture of list) if (!pictures.has(picture)) pictures.set(picture, { texture: pictureTexture(gl, picture), version: -1 }); },
    resize(width, height, sharp) { size = { width, height, sharp }; canvas.width = Math.round(width * sharp); canvas.height = Math.round(height * sharp); repaint.reset(); },
    project(at) {
      const v = lens.view, w = v[3] * at[0] + v[7] * at[1] + v[11] * at[2] + v[15], x = v[0] * at[0] + v[4] * at[1] + v[8] * at[2] + v[12], y = v[1] * at[0] + v[5] * at[1] + v[9] * at[2] + v[13];
      return { x: ((x / w) * 0.5 + 0.5) * size.width, y: (0.5 - (y / w) * 0.5) * size.height, depth: w, scale: (lens.f * size.height) / 2 / Math.max(0.01, w) };
    },
    ray(x, y) {
      const a = ((x / size.width) * 2 - 1) * lens.field[0], b = (1 - (y / size.height) * 2) * lens.field[1], { right, up, ahead } = lens, way: V3 = [right[0] * a + up[0] * b + ahead[0], right[1] * a + up[1] * b + ahead[1], right[2] * a + up[2] * b + ahead[2]], l = Math.hypot(...way);
      return { from: last.eye, way: [way[0] / l, way[1] / l, way[2] / l] };
    },
    draw({ camera, palette: p, time, drawn, sheets: hung, specks: flying, figure: him, motion = 1, skip, light = [], parts = [], open = CLOSED }) {
      last = camera; lens = lensOf(camera, canvas.width / canvas.height);
      const { view, right, up, ahead } = lens, { eye } = camera, [sx, sy, sz] = p.sun, l = Math.hypot(sx, sy, sz), sun: V3 = [sx / l, sy / l, sz / l];
      /** Ein Zimmer, von dem man nichts sieht, kostet auch nichts. */
      const seen = open.share > 0 ? homes.filter(({ zone }) => inView(view, [zone[0], -0.4, wall, zone[1], 5, open.edge])) : homes.filter(({ zone }) => { const reach = (Math.abs(wall - eye[2]) + 0.5) * (Math.tan(Math.atan(lens.field[0]) + Math.abs(camera.yaw))) + 0.3; return zone[0] < eye[0] + reach && zone[1] > eye[0] - reach; });
      const look = (one: (typeof homes)[number]) => { const dim = (one.dim ?? 1) * (light[one.number] ?? 1); return { bright: p.bright.map((v) => v * dim) as unknown as V3, shade: p.shade.map((v) => v * dim) as unknown as V3 }; };
      const tell = (program: Program, one: (typeof homes)[number]) => { vector(program, { floorA: one.floor[0], floorB: one.floor[1], ink: p.ink, eye, ...look(one) }); number(program, { tiles: one.tiles, lamp: p.lamp }); gl.uniform2f(program.at("zone"), one.zone[0], one.zone[1]); gl.uniformMatrix4fv(program.at("view"), false, view); };

      // --- Der Raum: nur wenn sich etwas geändert hat ---
      const key = [...eye, camera.yaw, camera.pitch, camera.fov, drawn, ...p.sky, ...p.bright, p.sunny, ...sun, canvas.width, canvas.height, open.share, ...open.walls, open.edge, ...light, ...parts.flatMap(({ model }) => [...model])].map((v) => v.toFixed(4)).join();
      const passed = clamp(time - room.seen, 0, 0.05), fresh = repaint.next(key, motion); room.seen = time; room.turn = Math.min(1, room.turn + passed / 0.35); room.moved = fresh && !fresh.soft ? room.moved + 1 : 0;
      if (fresh) {
        const to = fresh.part < 1 ? moving : still; room.past = room.now; room.now = to; room.turn = fresh.soft ? 0 : 1;
        // Wolken und Wasser ziehen nur weiter, solange gemalt wird: Sonst sprängen sie beim nächsten Mal.
        room.clock += passed; measure(to, Math.round(canvas.width * fresh.part), Math.round(canvas.height * fresh.part), fresh.part < 1 ? Math.min(2, samples) : samples); paintRoom(to, fresh.part, room.clock);
      }
      const { now, past } = room;

      const { width, height } = canvas, pixel = [2 / width, 2 / height] as const, focal = (lens.f * height) / 2;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(copy.program); [now.picture, past.picture, sheetGrain].forEach((texture, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, texture); gl.uniform1i(copy.at(["scene", "before", "sheet"][n]), n); }); gl.uniform1f(copy.at("turn"), ease(room.turn)); gl.uniform2f(copy.at("repeat"), size.width / 760, -size.height / 760); shape(full);
      gl.enable(gl.DEPTH_TEST);
      const veiled = (program: Program) => { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, now.deep); gl.uniform1i(program.at("deep"), 2); gl.uniform2f(program.at("whole"), width, height); gl.activeTexture(gl.TEXTURE0); };
      gl.activeTexture(gl.TEXTURE0);

      /** Die Karte vom Boden eines Zimmers, von oben gesehen: weiss, wo Schatten liegt. Neu nur, wenn die Sonne weiterrückt oder sich etwas bewegt. */
      function castOf({ cast, loaded, hull, zone, number: mine }: (typeof homes)[number]) {
        const things = parts.filter((one) => one.room === mine), at = [...sun, ...things.flatMap(({ model }) => [...model])].map((v) => v.toFixed(4)).join(); if (at === cast.key) return; cast.key = at;
        const [x, z, w, h] = [(zone[0] + zone[1]) / 2, (wall + front) / 2, (zone[1] - zone[0]) / 2, (front - wall) / 2], above = new Float32Array([1 / w, 0, 0, 0, 0, 0, 0, 0, 0, 1 / h, 0, 0, -x / w, -z / h, 0, 1]);
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, cast.flat); gl!.viewport(0, 0, CAST.wide, CAST.high); gl!.disable(gl!.DEPTH_TEST); gl!.disable(gl!.CULL_FACE); gl!.disable(gl!.BLEND); gl!.clearColor(0, 0, 0, 1); gl!.clear(gl!.COLOR_BUFFER_BIT);
        wears(mark); gl!.uniformMatrix4fv(mark.at("view"), false, above); gl!.uniformMatrix4fv(mark.at("model"), false, SAME); gl!.uniform2f(mark.at("zone"), ...zone); vector(mark, { sun }); number(mark, { lift: 0 });
        shape(loaded); for (const { part, loaded } of hull) if (part === "left" || part === "right") shape(loaded);
        for (const { name, model } of things) { gl!.uniformMatrix4fv(mark.at("model"), false, model); shape(held[name]); }
        gl!.bindTexture(gl!.TEXTURE_2D, cast.picture); gl!.generateMipmap(gl!.TEXTURE_2D);
      }
      function paintRoom(to: Surface, part: number, time: number) {
        const moving = (program: Program, number: number) => { const mine = parts.filter((one) => one.room === number); for (const { name, model } of mine) { gl!.uniformMatrix4fv(program.at("model"), false, model); shape(held[name]); } if (mine.length) gl!.uniformMatrix4fv(program.at("model"), false, SAME); };
        /** Die Hülle: Die Decke ist weg, sobald wir über ihr stehen, und was im Weg steht, ist heruntergefahren. */
        const shell = (program: Program, { hull, number }: (typeof homes)[number]) => {
          for (const { part, loaded } of hull) {
            if (part === "lid" ? eye[1] > 4.87 : part === "cut" ? open.share < 0.01 : part === "outer" && open.share > 0.6) continue;
            const tall = part === "left" ? open.walls[number] : part === "right" ? open.walls[number + 1] : 1;
            if (tall !== 1) gl!.uniformMatrix4fv(program.at("model"), false, stretch(1, tall, 1)); shape(loaded); if (tall !== 1) gl!.uniformMatrix4fv(program.at("model"), false, SAME);
          }
        };
        const { width, height } = to, sharp = size.sharp * part, pixel = [2 / width, 2 / height] as const, focal = (lens.f * height) / 2;
        if (p.sunny > 0.02) for (const one of seen) castOf(one);
        const shows = new Map(seen.map((one) => [one.number, visible(view, one.chunks)]));
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, to.fine); gl!.viewport(0, 0, width, height);
        gl!.depthMask(true); gl!.clearColor(...p.water[0], 1); gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
        gl!.disable(gl!.BLEND);
        // Erst alles Feste: Was dahinter liegt, wird gar nicht erst gemalt.
        gl!.enable(gl!.DEPTH_TEST); gl!.depthFunc(gl!.LEQUAL); gl!.enable(gl!.CULL_FACE);
        wears(solid); gl!.uniformMatrix4fv(solid.at("view"), false, view); gl!.uniformMatrix4fv(solid.at("model"), false, SAME); gl!.uniform2f(solid.at("pixel"), ...pixel); vector(solid, { eye, ink: p.ink, sun });
        number(solid, { focal, low: sharp * 0.75, high: sharp * 7, sunny: p.sunny, lamp: p.lamp, wall });
        for (const outline of skip?.has("kontur") ? [false] : [false, true]) {
          gl!.cullFace(outline ? gl!.FRONT : gl!.BACK); number(solid, { line: outline ? 0.024 : 0 });
          for (const one of seen) { vector(solid, look(one)); gl!.uniform4fv(solid.at("panes"), new Float32Array(Array.from({ length: 6 }, (_, n) => one.panes[n] ?? [0, 0, 0, 0]).flat())); gl!.uniform1i(solid.at("count"), one.panes.length); pieces(one.loaded, shows.get(one.number)!); shell(solid, one); moving(solid, one.number); }
        }
        gl!.cullFace(gl!.BACK); gl!.disable(gl!.CULL_FACE);

        // Dann der Boden. Wo Schatten liegt, steht auf seiner Karte.
        wears(floor);
        for (const one of seen) { tell(floor, one); gl!.uniform2f(floor.at("reach"), wall, front); number(floor, { edge: open.edge }); gl!.activeTexture(gl!.TEXTURE3); gl!.bindTexture(gl!.TEXTURE_2D, one.cast.picture); gl!.uniform1i(floor.at("umbra"), 3); gl!.activeTexture(gl!.TEXTURE0); number(floor, { sunny: p.sunny }); shape(full); }

        // Draussen: Himmel und Stadt, nur dort, wo noch nichts ist
        if (skip?.has("draussen")) { gl!.enable(gl!.BLEND); gl!.depthMask(true); } else {
        wears(sky); vector(sky, { right, up, ahead, sky: p.sky, haze: p.haze, disc: p.disc, cloud: p.cloud, sunAt: p.at }); gl!.uniform2fv(sky.at("field"), lens.field); number(sky, { pixel: (camera.fov / height) * 1.1, time, night: p.lamp > 0.85 ? (p.lamp - 0.85) / 0.15 : 0 }); shape(full);
        gl!.enable(gl!.BLEND); gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
        wears(city); gl!.bindTexture(gl!.TEXTURE_2D, cityTexture); gl!.uniform1i(city.at("picture"), 0); gl!.uniformMatrix4fv(city.at("view"), false, view);
        gl!.uniform4f(city.at("frame"), CITY_AT.x, CITY_AT.y, CITY_AT.half, CITY_AT.half * 0.42413); number(city, { depth: -60, lamp: p.lamp, drawn, time }); vector(city, { city: p.city, water: p.water, ink: p.ink, haze: p.haze }); shape(full); }
        // Glas
        gl!.depthMask(false); wears(glass); gl!.uniformMatrix4fv(glass.at("view"), false, view); number(glass, { wall: wall + 0.02, slide: (eye[0] % 6.2) * 0.12 }); vector(glass, { tint: p.disc });
        for (const one of seen) for (const pane of one.panes) { gl!.uniform4f(glass.at("pane"), ...pane); shape(full); }
        gl!.depthMask(true); gl!.disable(gl!.BLEND);

        gl!.bindFramebuffer(gl!.READ_FRAMEBUFFER, to.fine); gl!.bindFramebuffer(gl!.DRAW_FRAMEBUFFER, to.flat);
        gl!.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl!.COLOR_BUFFER_BIT, gl!.NEAREST);
        // Die Tiefe wird nicht mitkopiert, das wäre das Teuerste am ganzen Bild. Sie wird ohne Farbe noch einmal gezeichnet.
        gl!.bindFramebuffer(gl!.FRAMEBUFFER, to.flat); gl!.viewport(0, 0, width, height); gl!.clear(gl!.DEPTH_BUFFER_BIT); gl!.colorMask(false, false, false, false); gl!.enable(gl!.CULL_FACE);
        wears(solidDeep); gl!.uniformMatrix4fv(solidDeep.at("view"), false, view); gl!.uniformMatrix4fv(solidDeep.at("model"), false, SAME); gl!.uniform2f(solidDeep.at("pixel"), ...pixel); vector(solidDeep, { eye }); number(solidDeep, { focal, low: sharp * 0.75, high: sharp * 7 });
        for (const outline of [false, true]) { gl!.cullFace(outline ? gl!.FRONT : gl!.BACK); number(solidDeep, { line: outline ? 0.024 : 0 }); for (const one of seen) { pieces(one.loaded, shows.get(one.number)!); shell(solidDeep, one); moving(solidDeep, one.number); } }
        gl!.cullFace(gl!.BACK); gl!.disable(gl!.CULL_FACE); wears(floorDeep); gl!.uniformMatrix4fv(floorDeep.at("view"), false, view); gl!.uniform2f(floorDeep.at("reach"), wall, front); number(floorDeep, { edge: open.edge });
        for (const one of seen) { gl!.uniform2f(floorDeep.at("zone"), one.zone[0], one.zone[1]); shape(full); }
        gl!.colorMask(true, true, true, true);
      }

      // --- Was sich bewegt ---
      const cast = (list: readonly { thing: Loaded; model: M4 }[], of: readonly (typeof homes)[number][], lift: number) => {
        if (p.sunny < 0.02) return;
        gl.depthFunc(gl.LESS);
        for (const one of of) { wears(shadow); veiled(shadow); tell(shadow, one); vector(shadow, { sun }); number(shadow, { lift }); for (const { thing, model } of list) { gl.uniformMatrix4fv(shadow.at("model"), false, model); shape(thing); } }
        gl.depthFunc(gl.LEQUAL);
      };
      const speck = (list: readonly Speck[]) => {
        if (list.length === 0) return;
        wears(specks); veiled(specks); gl.depthMask(false); gl.uniformMatrix4fv(specks.at("view"), false, view); vector(specks, { right, up, ink: p.ink });
        dust(list.map((one) => [one.x, one.y, one.z, one.size, one.spin, one.tip, one.type, one.shade, ...one.tone])); gl.depthMask(true);
      };

      const away = ([x, , z]: V3) => (x - eye[0]) * ahead[0] + (z - eye[2]) * ahead[2], over = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
      /** Die Bögen, von hinten nach vorn. */
      const hang = (list: readonly Sheet[]) => {
        over(); gl.disable(gl.CULL_FACE); const paperTint = p.bright.map((v, n) => Math.min(1, (v + p.shade[n]) / 2 + 0.1 + 0.2 * p.lamp)) as unknown as V3;
        for (const sheet of [...list].sort((a, b) => away(b.at) - away(a.at))) {
          const { picture } = sheet; let known = pictures.get(picture); gl.activeTexture(gl.TEXTURE0);
          if (!known) pictures.set(picture, (known = { texture: pictureTexture(gl, picture), version: sheet.version }));
          else if (known.version !== sheet.version) { gl.bindTexture(gl.TEXTURE_2D, known.texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); gl.generateMipmap(gl.TEXTURE_2D); known.version = sheet.version; }
          wears(sheets); veiled(sheets); gl.bindTexture(gl.TEXTURE_2D, known.texture); gl.uniform1i(sheets.at("picture"), 0); gl.uniformMatrix4fv(sheets.at("view"), false, view); gl.uniformMatrix4fv(sheets.at("model"), false, modelOf(sheet));
          number(sheets, { time, phase: sheet.phase, blow: sheet.blow, fade: sheet.fade, screen: sheet.screen ? 1 : 0, sides: sheet.pop > 0 ? 1 : 0 }); vector(sheets, { tint: paperTint });
          for (const { side, fold, bow, hang, limp, rise = 0, off, grow, part, ink } of sheet.leaves ?? []) {
            number(sheets, { layer: 0 }); gl.uniform4f(sheets.at("leaf"), side, fold, bow, off); gl.uniform4f(sheets.at("tips"), hang, limp, rise, grow); gl.uniform4f(sheets.at("form"), sheet.wide, sheet.high, 0, 0); gl.uniform2fv(sheets.at("part"), part);
            vector(sheets, { tint: ink ? p.ink : paperTint }); shape(sheetMesh);
          }
          if (sheet.leaves) { gl.uniform4f(sheets.at("leaf"), 0, 0, 0, 0); continue; }
          for (const layer of sheet.pop > 0 ? [0, 1] : [0]) { number(sheets, { layer }); gl.uniform2fv(sheets.at("part"), (layer === 1 && sheet.front) || [0, 1]); gl.uniform4f(sheets.at("form"), sheet.wide, sheet.high, sheet.bend, layer * sheet.pop); shape(sheetMesh); }
        }
        gl.disable(gl.BLEND);
      };
      const shown = skip?.has("boegen") ? [] : hung.filter(({ fade, at }) => fade > 0.01 && away(at) > 0.2), depthOf = him ? away(him.at) : 0;
      if (him && !skip?.has("damon")) {
        const { at, size: k, scene, props: things = [], half = 122 } = him, place = new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, at[0], at[1], at[2], 1]), far = Math.hypot(at[0] - eye[0], at[1] + k * 90 - eye[1], at[2] - eye[2]);
        // Wie viel vom Bild er einnimmt, mit Platz für Arme, Hörner und einen Sprung.
        const at2 = this.project([at[0] + k * scene.pose.x, at[1] + k * (90 + scene.pose.y), at[2] + k * scene.pose.z]), wide = at2.scale * k * half * size.sharp, tall = at2.scale * k * 166 * size.sharp, x0 = Math.max(0, Math.floor(at2.x * size.sharp - wide)), y0 = Math.max(0, Math.floor(height - at2.y * size.sharp - tall)), x1 = Math.min(width, Math.ceil(at2.x * size.sharp + wide)), y1 = Math.min(height, Math.ceil(height - at2.y * size.sharp + tall)), w = x1 - x0, h = y1 - y0;
        if (w > 4 && h > 4 && at2.depth > 0.3) {
          fit(w, h);
          figure.light({ air: p.figure, seam: p.disc, strength: 0 });
          figure.draw(scene, {
            view: multiply(view, place), eye: [(eye[0] - at[0]) / k, (eye[1] - at[1]) / k, (eye[2] - at[2]) / k], pixel, line: clamp((3.9 * k * focal) / far, size.sharp * 1.1, 15 * size.sharp), grain: size.sharp * 1.25, blob: 0, hidden: { deep: now.deep, spot: [x0, y0, 1 / width, 1 / height] },
            before: (parts) => {
              // Auf dem Bild selbst: sein Schatten und alles, was hinter ihm hängt. Dann erst er.
              gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
              cast(parts.map(({ thing, model }) => ({ thing, model: multiply(place, model) })), seen.filter(({ zone }) => at[0] > zone[0] - 1.5 && at[0] < zone[1] + 1.5), 0.008);
              hang(shown.filter((one) => away(one.at) > depthOf));
              gl.bindFramebuffer(gl.FRAMEBUFFER, hero.fine); gl.viewport(-x0, -y0, width, height); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            },
          });
          if (things.length > 0) {
            wears(solidHeld); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, now.deep); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(solidHeld.at("deep"), 2); gl.uniform4f(solidHeld.at("spot"), x0, y0, 1 / width, 1 / height); gl.enable(gl.CULL_FACE); gl.uniformMatrix4fv(solidHeld.at("view"), false, view); gl.uniform2f(solidHeld.at("pixel"), ...pixel); vector(solidHeld, { eye, ink: p.ink, sun, bright: p.figure, shade: p.figure }); gl.uniform1i(solidHeld.at("count"), 0); number(solidHeld, { focal, low: size.sharp * 0.75, high: size.sharp * 7, sunny: 0, lamp: 0, wall });
            for (const outline of [false, true]) { gl.cullFace(outline ? gl.FRONT : gl.BACK); number(solidHeld, { line: outline ? 0.03 : 0 }); for (const { name, model } of things) { gl.uniformMatrix4fv(solidHeld.at("model"), false, multiply(place, model)); shape(held[name]); } }
          }
          gl.cullFace(gl.BACK); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
          gl.bindFramebuffer(gl.READ_FRAMEBUFFER, hero.fine); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, hero.flat); gl.blitFramebuffer(0, 0, hero.width, hero.height, 0, 0, hero.width, hero.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
          gl.disable(gl.DEPTH_TEST); over(); gl.useProgram(stamp.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hero.picture); gl.uniform1i(stamp.at("picture"), 0); gl.uniform4f(stamp.at("spot"), x0, y0, w, h); gl.uniform2f(stamp.at("whole"), width, height); gl.uniform2f(stamp.at("full"), hero.width, hero.height); shape(full);
          gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
        } else hang(shown.filter((one) => away(one.at) > depthOf));
      }
      hang(shown.filter((one) => away(one.at) <= depthOf)); over();
      speck(flying.filter(({ type }) => type !== 2));

      gl.disable(gl.BLEND); gl.bindVertexArray(null);
      return room.moved > 1;
    },
  };
}

/** Trifft der Strahl den Bogen? Dann wo, von 0 bis 1 in Breite und Höhe. */
export function hitSheet(sheet: Sheet, { from, way }: { from: V3; way: V3 }): { u: number; v: number; far: number } | null {
  const [s, c] = [Math.sin(sheet.yaw), Math.cos(sheet.yaw)], bottom = way[0] * s + way[2] * c;
  if (Math.abs(bottom) < 1e-4) return null;
  const far = ((sheet.at[0] - from[0]) * s + (sheet.at[2] - from[2]) * c) / bottom;
  if (far <= 0) return null;
  const x = from[0] + way[0] * far - sheet.at[0], y = from[1] + way[1] * far - sheet.at[1], z = from[2] + way[2] * far - sheet.at[2], u = (x * c - z * s) / sheet.wide + 0.5, v = y / sheet.high;
  return u > -0.04 && u < 1.04 && v > -0.04 && v < 1.06 ? { u, v, far } : null;
}
