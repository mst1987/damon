import { GLASS, GLASS_DARK, GLASS_LIGHT, INK } from "@/figur3d/farben";
import { bendable, rgb, tone, type Mesh, type Rgb } from "@/figur3d/formen";
import { createFilm, FILM } from "@/figur3d/gesicht";
import { ankleOf, bow, GRIPS, headFrame, KEYBOARD, hipOf, legTo, skullFrame, tailLine, type Face, type Hand, type Pose } from "@/figur3d/haltung";
import { buildParts, HEAD, HEADROOM, JOINTS, screen, SLEEVE, TAIL, TONES, TROUSER, type PartName } from "@/figur3d/koerper";
import { createHand, HOLD, type Grip } from "@/figur3d/hand";
import { armOf, bendSkin, SEAM, seamOf, spineOf } from "@/figur3d/rumpf";
import { add, chain, direction, dot, frame, identity, look, move, multiply, normal, perspective, pivot, point, stretch, sub, times, turn, type M4, type V3 } from "@/figur3d/mathe";

/**
 * Zeichnet Damon mit WebGL, und zwar wie eine Zeichnung: eine Farbe im Licht,
 * eine im Schatten, dazwischen eine harte Kante. Die Tusche ist jedes Teil noch
 * einmal, etwas dicker und von innen gesehen; so läuft sie um jede Form herum,
 * egal wie er sich dreht.
 */

/** Der Ausschnitt in den Einheiten der Figur. Er ist grösser als sie, damit auch ein Salto hineinpasst. */
export const VIEW = { left: -150, right: 150, bottom: -26, top: 304 };
const WIDE = VIEW.right - VIEW.left, HIGH = VIEW.top - VIEW.bottom, FAR = 620;
/** Strichstärke der Kontur. */
const LINE = 4.3;
const LIGHT = normal([-0.5, 0.78, 0.62]);

const BODY_VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 facing; layout(location=2) in vec3 rim; layout(location=3) in vec3 base; layout(location=4) in vec3 dark; layout(location=5) in float gloss;
uniform mat4 view, model; uniform vec2 pixel; uniform float line, lift, beat; uniform vec3 eye;

float hash(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
out vec3 n, world, lit, shade, body; out float shine;
void main() {
  body = place; vec4 at = model * vec4(place, 1.); world = at.xyz; n = mat3(model) * facing; lit = base; shade = dark; shine = gloss;
  // Die Kontur rückt ein Stück auf den Betrachter zu. So zeichnet sie sich auch dort ab, wo ein Arm am Bauch anliegt.
  if (line > 0.) at.xyz += normalize(eye - at.xyz) * lift;
  gl_Position = view * at;
  if (line > 0.) {
    // Nur wo sich die Form vom Betrachter wegdreht, wird sie dicker. Was ihm zugewandt ist, bliebe sonst nicht glatt.
    vec3 edge = normalize(mat3(model) * rim); vec2 away = (view * vec4(edge, 0.)).xy / pixel; float flank = length(cross(edge, normalize(eye - world)));
    vec2 way = normalize(away + 1e-5);
    // Der Pinsel drückt unten rechts stärker auf und schwillt unterwegs an und ab. Der Takt zeichnet ihn siebenmal je Sekunde ein klein wenig anders; die Fläche bleibt dabei ruhig.
    float press = (.62 + .55 * smoothstep(-.6, 1., dot(way, vec2(.55, -.83)))) * (.45 + 1.25 * noise(place * .055 + beat * .11));
    gl_Position.xy += way * pixel * line * press * min(1., 2.2 * flank) * gl_Position.w;
    if (gloss < 0.) gl_Position = vec4(2., 2., 2., 1.);
  }
}`;
const BODY_FRAGMENT = `#version 300 es
precision highp float;
in vec3 n, world, lit, shade, body; in float shine; out vec4 color; uniform float grain;

uniform sampler2D grit;
// Vier Körnungen in einem Bild: 8, 16, 32 und 64 Zellen breit.
vec4 rough(vec2 p) { return textureLod(grit, p, 0.); }
uniform highp sampler2D deep; uniform vec4 spot;
// Steht etwas vor ihm? Dann ist er dort nicht zu sehen.
bool behind() { return spot.z > 0. && gl_FragCoord.z > textureLod(deep, (gl_FragCoord.xy + spot.xy) * spot.zw, 0.).r; }
uniform vec3 light, eye, ink, headSize, seam, air; uniform float seamed; uniform vec4 head, mist; uniform mat3 headTurn; uniform float line;
void main() {
  if (behind()) discard;
  if (line > 0.) {
    // Saubere Tusche: satt, nur eine Spur unterschiedlich dunkel.
    vec2 skin = vec2(body.x + body.z * .61, body.y + body.z * .37); vec4 a = rough(skin * .0063 + .3); color = vec4(mix(ink * (.85 + .5 * a.b), mist.rgb, mist.a), 1.); return;
  }
  vec3 normal = normalize(n); vec2 sheet = gl_FragCoord.xy / grain, skin = vec2(body.x + body.z * .61, body.y + body.z * .37); vec4 a = rough(skin * .0058 + .04), b = rough(sheet * .0068);
  // Der Schatten ist ein zweiter, nasser Pinselzug: harte, aber unruhige Kante.
  float d = dot(normal, light) + .22 * (a.g - .5) + .07 * (b.b - .5), soft = max(fwidth(d), .004);
  float bright = smoothstep(-soft, soft, d - .05);
  if (head.w > .5) {
    vec3 from = (headTurn * (world - head.xyz)) / headSize, to = (headTurn * light) / headSize;
    float a = dot(to, to), b = dot(from, to), c = dot(from, from) - 1., hit = (b * b - a * c) / a, edge = max(fwidth(hit), .004);
    if (b < 0.) bright *= 1. - smoothstep(-edge, edge, hit);
  }
  vec3 tint = mix(shade, lit, bright);
  if (shine > 0.) { float h = dot(normal, normalize(light + normalize(eye - world))), e = max(fwidth(h), .002); tint = mix(tint, vec3(1.), .92 * smoothstep(-e, e, h - 1. + shine)); }
  // Ein Saum im Licht der Tageszeit, hinten rechts: abends glüht er, nachts ist er kühl.
  float turned = 1. - max(dot(normal, normalize(eye - world)), 0.), t = max(fwidth(turned), .01), side = dot(normal, vec3(.82, .32, -.47));
  tint = mix(tint * air, seam, seamed * step(.02, distance(lit, shade)) * smoothstep(.5 - t, .5 + t, turned) * smoothstep(-.02, .04, side));
  // Farbe auf Papier: Pigment sammelt sich am Rand und in den Fasern.
  float pool = smoothstep(.45, .95, turned), fibre = b.a * .6 + rough(sheet * .0172 + .37).a * .4, cloud = a.r;
  tint *= 1. - .2 * pool - .16 * (fibre - .5) - .2 * (cloud - .5);
  float streak = rough(vec2(sheet.x * .055 + sheet.y * .035, sheet.y * .9 - sheet.x * .5) * .0157).a;
  tint = mix(tint, tint * 1.16 + .05, (1. - bright) * smoothstep(.62, .8, streak) * .55);
  color = vec4(mix(tint, mist.rgb, mist.a), 1.);
}`;
const GLASS_VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec2 film;
uniform mat4 view, model; out vec2 at;
void main() { at = film; gl_Position = view * model * vec4(place, 1.); }`;
const GLASS_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D face; uniform vec3 glass, dusk, glare; uniform highp sampler2D deep; uniform vec4 spot;
// Steht etwas vor ihm? Dann ist er dort nicht zu sehen.
bool behind() { return spot.z > 0. && gl_FragCoord.z > textureLod(deep, (gl_FragCoord.xy + spot.xy) * spot.zw, 0.).r; }
 uniform vec2 tilt; uniform float dim; uniform vec4 mist;
void main() {
  if (behind()) discard;
  vec2 q = abs((at - vec2(108., 90.4)) / vec2(52.8, 39.2)); float inside = 1. - pow(pow(q.x, 4.2) + pow(q.y, 4.2), 1. / 4.2), e = max(fwidth(inside), .002);
  vec3 tint = mix(dusk, glass, smoothstep(-e, e, inside));
  float band = at.x + (at.y - 86.) * .53 - 105. - tilt.x * 74. + tilt.y * 40., s = fwidth(band);
  float stripe = smoothstep(-13. - s, -13. + s, band) - smoothstep(11. - s, 11. + s, band) + smoothstep(18. - s, 18. + s, band) - smoothstep(25. - s, 25. + s, band);
  tint = mix(tint, glare, .6 * stripe);
  vec4 mark = texture(face, (at - vec2(${FILM.x}., ${FILM.y}.)) / vec2(${FILM.width}., ${FILM.height}.));
  tint = tint * (1. - mark.a) + mark.rgb;
  color = vec4(mix(tint * (1. - dim), mist.rgb, mist.a), 1.);
}`;
const SHADE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec4 spot; out vec2 at;
void main() { at = corner; gl_Position = view * vec4(spot.x + corner.x * spot.z, 0., spot.y + corner.y * spot.w, 1.); }`;
const SHADE_FRAGMENT = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform float strength;
void main() { float r = length(at), e = fwidth(r); float a = (1. - smoothstep(1. - e, 1., r)) * strength; color = vec4(.1 * a, .04 * a, .12 * a, a); }`;

export type Gl = WebGL2RenderingContext;
export type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

export function compile(gl: Gl, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  let checked = false;
  const check = () => { checked = true; if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Die Zeichnung lässt sich nicht übersetzen: ${gl.getProgramInfoLog(program)} ${gl.getAttachedShaders(program)!.map((shader) => gl.getShaderInfoLog(shader)).join(" ")}`); };
  const known = new Map<string, WebGLUniformLocation | null>();
  return { program, at: (name) => { if (!checked) check(); if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name)); return known.get(name)!; } };
}

export type Loaded = { array: WebGLVertexArrayObject; buffer: WebGLBuffer; count: number };
export function load(gl: Gl, { data, index }: { data: Float32Array; index: Uint16Array }, sizes: readonly number[], usage: number): Loaded {
  const array = gl.createVertexArray()!, buffer = gl.createBuffer()!;
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  const stride = sizes.reduce((sum, size) => sum + size, 0) * 4;
  let offset = 0;
  sizes.forEach((size, place) => {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, stride, offset);
    offset += size * 4;
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { array, buffer, count: index.length };
}
const SIZES = [3, 3, 3, 3, 3, 1];

/** Einmal gerechnet reicht für jede Seite, auf der er auftaucht. */
const built = new Map<boolean, Record<PartName, Mesh>>();

export type Scene = {
  pose: Pose; face: Face; left: Hand; right: Hand; time: number; since: number; lasts: number;
  /** Von wo man hinschaut, wenn das Telefon schief liegt. Die Füsse bleiben dabei stehen. */
  orbit?: number;
  elbows?: readonly [V3, V3];
  /** Der grosse Pinsel: in welcher Hand, wie gross und wie schräg. */
  brush?: { side: -1 | 1; size: number; roll: number; nod: number; along: number; /** Wohin der Körper schaut; der Pinsel dreht sich mit. */ yaw?: number };
  grips?: readonly [Grip, Grip];
  tucked?: readonly [number, number];
};
/** Das Licht der Tageszeit: wie die Luft alles färbt, und der helle Saum am Rand. */
export type Light = { air: Rgb; seam: Rgb; strength: number };
/** Von wo man ihn sieht, in seinen eigenen Massen. `mist` ist der Dunst davor: Farbe und Dichte. */
export type Stage = { view: M4; eye: V3; pixel: readonly [number, number]; line: number; grain: number; mist?: readonly [number, number, number, number]; /** Bekommt alle Teile, bevor sie gezeichnet werden: für einen Schatten, der zum Raum gehört. */ before?: (things: readonly { thing: Loaded; model: M4 }[]) => void; /** Wie kräftig der runde Schatten unter ihm ist. */ blob?: number; /** Die Tiefe des Raums, in dem er steht, und wo seine Malfläche darin liegt. */ hidden?: { deep: WebGLTexture; spot: readonly [number, number, number, number] } };
export type Figure = { draw: (scene: Scene, stage: Stage) => void; light: (now: Light) => void };
export type Painter = { draw: (scene: Scene) => void; light: (now: Light) => void; resize: (width: number, height: number) => void };

/** Für sich allein, auf einer eigenen Leinwand. Mit `hood` trägt er die Kapuze über dem Kopf. */
export function createPainter(canvas: HTMLCanvasElement, { hood = false } = {}): Painter | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const figure = createFigure(gl, { hood }), middle = (VIEW.top + VIEW.bottom) / 2, eye: V3 = [0, middle + 44, FAR];
  const view = multiply(perspective(HIGH, FAR, WIDE / HIGH), look(eye, [0, middle, 0]));
  gl.clearColor(0, 0, 0, 0);
  return {
    light: figure.light,
    draw(scene) { gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); figure.draw(scene, { view, eye, pixel: [2 / canvas.width, 2 / canvas.height], line: Math.max(1.2, (LINE * canvas.height) / HIGH), grain: canvas.height / 660 }); },
    resize(width, height) { canvas.width = width; canvas.height = height; gl.viewport(0, 0, width, height); },
  };
}

/** Vier Körnungen zum Nachlesen, in Rot, Grün, Blau und Deckung. */
export function createGrit(gl: Gl): WebGLTexture {
  const size = 256, data = new Uint8Array(size * size * 4), chance = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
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
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  return texture;
}

/** Wo der ganze Körper und wo sein Oberkörper steht: auch für Dinge, die er in den Händen hält. */
export function createFigure(gl: Gl, { hood = false } = {}): Figure {
  const body = compile(gl, BODY_VERTEX, BODY_FRAGMENT), glass = compile(gl, GLASS_VERTEX, GLASS_FRAGMENT), ground = compile(gl, SHADE_VERTEX, SHADE_FRAGMENT);
  const parts = built.get(hood) ?? buildParts({ hood });
  built.set(hood, parts);
  const grit = createGrit(gl), blank = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const still = Object.fromEntries(Object.entries(parts).map(([name, mesh]) => [name, load(gl, mesh, SIZES, gl.STATIC_DRAW)])) as Record<PartName, Loaded>;
  const pane = load(gl, screen(), [3, 2], gl.STATIC_DRAW);
  const floor = load(gl, { data: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3]) }, [2], gl.STATIC_DRAW);
  const soft = (steps: number, sides: number, color: Parameters<typeof bendable>[2], blunt = 1) => { const mesh = bendable(steps, sides, color, blunt); return { ...mesh, steps, loaded: load(gl, mesh, SIZES, gl.DYNAMIC_DRAW) }; };
  const limbs = {
    armL: soft(SLEEVE.radius.length, 18, SLEEVE.tone, 0.25), armR: soft(SLEEVE.radius.length, 18, SLEEVE.tone, 0.25),
    legL: soft(TROUSER.radius.length, 16, TROUSER.tone), legR: soft(TROUSER.radius.length, 16, TROUSER.tone),
    seams: [0, 1, 2, 3].map(() => soft(SEAM, 5, tone(INK, INK))), tail: soft(TAIL.radius.length, 10, TAIL.tone), string: soft(3, 5, TONES.white),
  };
  const torso = { data: parts.torso.data.slice(), loaded: load(gl, parts.torso, SIZES, gl.DYNAMIC_DRAW) };
  const hands = ([-1, 1] as const).map((side) => { const mesh = createHand(side); return { ...mesh, loaded: load(gl, mesh, SIZES, gl.DYNAMIC_DRAW) }; });

  const film = createFilm(), texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  gl.useProgram(body.program);
  gl.uniform3fv(body.at("light"), LIGHT); gl.uniform3fv(body.at("ink"), rgb(INK));
  gl.uniform3fv(body.at("headSize"), [HEADROOM.half[0] - 1, HEADROOM.half[1] - 1, HEADROOM.half[2]]);
  gl.useProgram(glass.program);
  gl.uniform3fv(glass.at("glass"), rgb(GLASS)); gl.uniform3fv(glass.at("dusk"), rgb(GLASS_DARK)); gl.uniform3fv(glass.at("glare"), rgb(GLASS_LIGHT));

  function draw({ pose, face, left, right, time, since, lasts, orbit = 0, elbows, brush, grips, tucked }: Scene, { view, eye, pixel, line, grain, mist = [0, 0, 0, 0], before, blob = 1, hidden }: Stage) {
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hidden?.deep ?? blank); gl.activeTexture(gl.TEXTURE0);
    for (const { program, at } of [body, glass]) { gl.useProgram(program); gl.uniform1i(at("deep"), 2); gl.uniform4fv(at("spot"), hidden?.spot ?? [0, 0, 0, 0]); }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0);
    for (const { program, at } of [body, glass, ground]) { gl.useProgram(program); gl.uniformMatrix4fv(at("view"), false, view); if (program !== ground.program) gl.uniform4fv(at("mist"), mist); }
    gl.useProgram(body.program); gl.uniform3fv(body.at("eye"), eye);
    // --- Gelenke ---
    const spine = spineOf(pose, turn(0, orbit, 0)), { whole, chest, hips } = spine, head = multiply(chest, headFrame(pose)), skull = multiply(chest, skullFrame(pose));
    bendSkin(parts.torso.data, torso.data, spine);
    gl.bindBuffer(gl.ARRAY_BUFFER, torso.loaded.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, torso.data);

    const things: [Loaded, M4, boolean, number, thin?: number][] = [[still.head, skull, false, 1.5], [torso.loaded, identity(), true, 3]];
    const bend = (limb: ReturnType<typeof soft>, lineOf: V3[], radius: number[], shaded = true, lift = 6, thin = 1) => {
      limb.bend(lineOf, radius);
      gl.bindBuffer(gl.ARRAY_BUFFER, limb.loaded.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, limb.data);
      things.push([limb.loaded, identity(), shaded, lift, thin]);
    };
    // Schaut seine Brust zu uns (1) oder von uns weg (-1)?
    const shows = dot(direction(chest, [0, 0, 1]), normal(sub(eye, [chest[12], chest[13], chest[14]])));
    for (const side of [-1, 1] as const) {
      const is = side < 0, one = is ? 0 : 1;
      const { sleeve: arm, hand, straight } = armOf({ pose, elbows, tucked }, side, spine);
      bend(is ? limbs.armL : limbs.armR, arm, SLEEVE.radius);
      // Wo er sich an den Pulli drückt, trennt eine Linie aus Tusche den Arm vom Bauch.
      for (const front of [1, -1] as const) if (front * shows > -0.25) { const { line: along, radius } = seamOf(straight, side, front, spine); if (radius.some((r) => r > 0.05)) bend(limbs.seams[2 * one + (front > 0 ? 0 : 1)], along, radius, false, 2, 0.35); }
      const mitten = hands[one], end = arm.length - 1;
      if (mitten.hold(grips?.[one] ?? GRIPS[is ? left : right])) { gl.bindBuffer(gl.ARRAY_BUFFER, mitten.loaded.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mitten.data); }
      things.push([mitten.loaded, hand, true, 0.3, 0.8], [still.hem, frame(arm[end], sub(arm[end], arm[end - 1]), direction(hand, [0, 0, 1])), false, 0]);

      if (brush && brush.side === side && brush.size > 0.02) things.push([still.brush, chain(move(...point(hand, HOLD)), turn(0, brush.yaw ?? 0, 0), turn(brush.nod, 0, brush.roll), stretch(brush.size), move(0, brush.along, 0)), false, 1]);
      const hip = hipOf(pose, side), leg = legTo(hip, ankleOf(pose, side), side, pose.seat);
      bend(is ? limbs.legL : limbs.legR, bow(hip, leg.joint, leg.end, TROUSER.radius.length).map((one) => point(whole, one)), TROUSER.radius);
      things.push([is ? still.shoeL : still.shoeR, chain(whole, move(...leg.end), turn(is ? pose.lfp : pose.rfp, is ? pose.lfw : pose.rfw, 0)), true, 3]);

      if (pose.yoyo * -side > 0.02) {
        const out = Math.abs(pose.yoyo);
        const from = point(hand, [0, 12, 3]), down = add(from, [0, -7 - 42 * out, 2]);
        bend(limbs.string, [from, add(from, times(sub(down, from), 0.5)), down], [0.7, 0.7, 0.7], false, 0);
        things.push([still.yoyo, chain(move(...down), turn(time * 26, 0.5, 0), stretch(Math.min(1, out * 4))), false, 1]);
      }
    }
    const tail = tailLine(JOINTS.tail, pose, TAIL.radius.length).map((one) => point(hips, one));
    bend(limbs.tail, tail, TAIL.radius, false, 1);
    things.push([still.spade, frame(tail[tail.length - 1], sub(tail[tail.length - 1], tail[tail.length - 3]), direction(hips, [0.25 * pose.tailSide, 0, 1])), false, 2]);

    // Unter der Kapuze braucht er keine Schlafmütze.
    if (pose.cap > 0.02 && !hood) things.push([still.nightcap, chain(skull, pivot([0, 176, 0], stretch(pose.cap))), false, 3]);
    if (pose.phones > 0.02) things.push([still.headphones, chain(skull, move(0, 44 * (1 - pose.phones), 0), pivot([0, 134, 0], stretch(0.6 + 0.4 * pose.phones))), false, 2]);
    if (pose.keys > 0.02) things.push([still.keyboard, chain(whole, move(...KEYBOARD.at(time)), turn(KEYBOARD.slope, 0, 0), stretch(pose.keys)), false, 1]);
    if (pose.gum > 0.02) { const r = 24 * pose.gum; things.push([still.gum, chain(skull, move(0, 111 - r * 0.25, 34 + r * 0.9), stretch(r, r, r * 0.95)), false, 0]); }
    if (pose.drop > 0.05) { const r = 15 * pose.drop; things.push([still.drop, chain(skull, move(8 + r * 0.4, 114 - r * 0.4, 34 + r * 0.8), stretch(r)), false, 0]); }
    if (pose.stars > 0.05) for (let step = 0; step < 4; step += 1) {
      const angle = time * 3.6 + (step * Math.PI) / 2;
      things.push([still.star, chain(skull, move(Math.cos(angle) * 76, 190 + Math.sin(angle * 2) * 3, Math.sin(angle) * 52), turn(0, time * 4 + step, 0), stretch(pose.stars)), false, 1]);
    }

    // --- Zeichnen ---
    if (before) { gl.disable(gl.CULL_FACE); before(things.map(([thing, model]) => ({ thing, model }))); gl.enable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0); }
    // Der Schatten am Boden liegt unter allem und wird kleiner, je höher er springt.
    const high = Math.max(0, pose.y), size = Math.max(0.35, 1 - high / 130);
    if (blob > 0.01) {
    gl.useProgram(ground.program); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.uniform4f(ground.at("spot"), pose.x + 6, 4 + pose.z, 56 * size, 30 * size); gl.uniform1f(ground.at("strength"), 0.34 * size * blob);
    gl.bindVertexArray(floor.array); gl.drawElements(gl.TRIANGLES, floor.count, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
    }

    gl.useProgram(body.program);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, grit); gl.uniform1i(body.at("grit"), 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(body.at("pixel"), pixel[0], pixel[1]);
    gl.uniform1f(body.at("beat"), [0, 1, 2, 1][Math.floor(time * 7) % 4]); gl.uniform1f(body.at("grain"), grain);
    const center = point(skull, [HEAD.x, HEAD.y, -2]), inverse = [0, 1, 2].flatMap((row) => [head[row * 4], head[row * 4 + 1], head[row * 4 + 2]]);
    // Die Drehung des Kopfs rückwärts: für eine reine Drehung genügt es, Zeilen und Spalten zu tauschen.
    const back = new Float32Array([inverse[0], inverse[3], inverse[6], inverse[1], inverse[4], inverse[7], inverse[2], inverse[5], inverse[8]]);
    gl.uniformMatrix3fv(body.at("headTurn"), false, back);
    for (const outline of [false, true]) {
      gl.cullFace(outline ? gl.FRONT : gl.BACK);
      gl.uniform1f(body.at("line"), outline ? line : 0);
      for (const [thing, model, shaded, lift, thin = 1] of things) {
        if (outline) gl.uniform1f(body.at("line"), line * thin);
        gl.uniform1f(body.at("lift"), lift);
        gl.uniformMatrix4fv(body.at("model"), false, model);
        gl.uniform4f(body.at("head"), ...center, shaded ? 1 : 0);
        gl.bindVertexArray(thing.array);
        gl.drawElements(gl.TRIANGLES, thing.count, gl.UNSIGNED_SHORT, 0);
      }
    }
    gl.cullFace(gl.BACK);

    gl.useProgram(glass.program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (film.draw(face, { time, since, lasts, lid: pose.lid }, pose.eyeX, pose.eyeY)) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, film.canvas);
    gl.uniformMatrix4fv(glass.at("model"), false, skull);
    // Der Glanz auf der Scheibe wandert gegen die Drehung.
    const front = direction(head, [0, 0, 1]);
    gl.uniform2f(glass.at("tilt"), front[0], front[1]);
    gl.uniform1f(glass.at("dim"), 0.34 * pose.cap);
    gl.bindVertexArray(pane.array);
    gl.drawElements(gl.TRIANGLES, pane.count, gl.UNSIGNED_SHORT, 0);
    gl.bindVertexArray(null);
  }

  const light = ({ air, seam, strength }: Light) => {
    gl.useProgram(body.program);
    gl.uniform3fv(body.at("air"), air); gl.uniform3fv(body.at("seam"), seam); gl.uniform1f(body.at("seamed"), strength);
  };
  light({ air: [1, 1, 1], seam: [1, 1, 1], strength: 0 });

  return { draw, light };
}
