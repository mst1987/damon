import { outfitOf, type OutfitName } from "@/components/kleider";
import { GLASS, GLASS_DARK, GLASS_LIGHT, INK } from "@/components/kopf";
import { bendable, rgb, type Mesh, type Rgb } from "@/figur3d/formen";
import { createFilm, FILM } from "@/figur3d/gesicht";
import { ankleOf, armTo, bendOf, bow, handTurn, headFrame, hipOf, HOME, legTo, shoulderOf, tailLine, wristOf, type Face, type Hand, type Pose, type Prop } from "@/figur3d/haltung";
import { LOOSE_STRAP, sew } from "@/figur3d/kleider";
import { buildParts, HEAD, JOINTS, screen, SLEEVE, TAIL, TONES, TROUSER, type PartName } from "@/figur3d/koerper";
import { PROPS, PUFFS, TWO_FACED, type PropName } from "@/figur3d/requisiten";
import { add, chain, cross, direction, dot, ease, frame, identity, look, move, multiply, normal, perspective, pivot, point, stretch, sub, times, turn, type M4, type V3 } from "@/figur3d/mathe";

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
const LINE = 2.9;
const LIGHT = normal([-0.5, 0.78, 0.62]);

const BODY_VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec3 facing; layout(location=2) in vec3 rim; layout(location=3) in vec3 base; layout(location=4) in vec3 dark; layout(location=5) in float gloss;
uniform mat4 view, model; uniform vec2 pixel; uniform float line, lift, near; uniform vec3 eye;
out vec3 n, world; flat out vec3 lit, shade; flat out float shine;
void main() {
  vec4 at = model * vec4(place, 1.); world = at.xyz; n = mat3(model) * facing; lit = base; shade = dark; shine = gloss;
  // Die Kontur rückt ein Stück auf den Betrachter zu. So zeichnet sie sich auch dort ab, wo ein Arm am Bauch anliegt.
  at.xyz += normalize(eye - at.xyz) * (near + (line > 0. ? lift : 0.));
  gl_Position = view * at;
  if (line > 0.) {
    // Nur wo sich die Form vom Betrachter wegdreht, wird sie dicker. Was ihm zugewandt ist, bliebe sonst nicht glatt.
    vec3 edge = normalize(mat3(model) * rim); vec2 away = (view * vec4(edge, 0.)).xy / pixel; float flank = length(cross(edge, normalize(eye - world)));
    gl_Position.xy += normalize(away + 1e-5) * pixel * line * min(1., 2.2 * flank) * gl_Position.w;
    if (gloss < 0.) gl_Position = vec4(2., 2., 2., 1.);
  }
}`;
const BODY_FRAGMENT = `#version 300 es
precision highp float;
in vec3 n, world; flat in vec3 lit, shade; flat in float shine; out vec4 color;
uniform vec3 light, eye, ink, headSize, seam, air; uniform float seamed; uniform vec4 head, cut; uniform mat3 headTurn; uniform float line;
void main() {
  // Was hinter dem Eingriff einer Tasche ist, sieht man nicht.
  if (dot(cut.xyz, world) > cut.w) discard;
  if (line > 0.) { color = vec4(ink, 1.); return; }
  vec3 normal = normalize(n); float d = dot(normal, light), soft = max(fwidth(d), .004);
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
  color = vec4(tint, 1.);
}`;
const GLASS_VERTEX = `#version 300 es
layout(location=0) in vec3 place; layout(location=1) in vec2 film;
uniform mat4 view, model; out vec2 at;
void main() { at = film; gl_Position = view * model * vec4(place, 1.); }`;
const GLASS_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 color;
uniform sampler2D face; uniform vec3 glass, deep, glare; uniform vec2 tilt; uniform float dim;
void main() {
  vec2 q = abs((at - vec2(108., 90.4)) / vec2(52.8, 39.2)); float inside = 1. - pow(pow(q.x, 4.2) + pow(q.y, 4.2), 1. / 4.2), e = max(fwidth(inside), .002);
  vec3 tint = mix(deep, glass, smoothstep(-e, e, inside));
  float band = at.x + (at.y - 86.) * .53 - 105. - tilt.x * 74. + tilt.y * 40., s = fwidth(band);
  float stripe = smoothstep(-13. - s, -13. + s, band) - smoothstep(11. - s, 11. + s, band) + smoothstep(18. - s, 18. + s, band) - smoothstep(25. - s, 25. + s, band);
  tint = mix(tint, glare, .6 * stripe);
  vec4 mark = texture(face, (at - vec2(${FILM.x}., ${FILM.y}.)) / vec2(${FILM.width}., ${FILM.height}.));
  tint = tint * (1. - mark.a) + mark.rgb;
  color = vec4(tint * (1. - dim), 1.);
}`;
const SHADE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner; uniform mat4 view; uniform vec4 spot; out vec2 at;
void main() { at = corner; gl_Position = view * vec4(spot.x + corner.x * spot.z, 0., spot.y + corner.y * spot.w, 1.); }`;
const SHADE_FRAGMENT = `#version 300 es
precision highp float; in vec2 at; out vec4 color; uniform float strength;
void main() { float r = length(at), e = fwidth(r); float a = (1. - smoothstep(1. - e, 1., r)) * strength; color = vec4(.1 * a, .04 * a, .12 * a, a); }`;

type Gl = WebGL2RenderingContext;
type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null };

function compile(gl: Gl, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Die Zeichnung lässt sich nicht übersetzen: ${gl.getProgramInfoLog(program)} ${gl.getAttachedShaders(program)!.map((shader) => gl.getShaderInfoLog(shader)).join(" ")}`);
  const known = new Map<string, WebGLUniformLocation | null>();
  return { program, at: (name) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name)); return known.get(name)!; } };
}

type V4 = readonly [number, number, number, number];
/** Hier wird nichts abgeschnitten. */
const WHOLE: V4 = [0, 0, 0, 1];
type Piece = {
  thing: Loaded; at: M4;
  /** Ob der Kopf Schatten darauf wirft, und wie weit die Kontur vorrückt. */
  shaded?: boolean; lift?: number;
  /** Gespiegelt: Dann laufen die Dreiecke andersherum. */
  flip?: boolean;
  /** Die Ebene, hinter der nichts mehr zu sehen ist. */
  cut?: V4;
  /** Wie weit es vor allem anderen gezeichnet wird, auch wenn es darin steckt. Im Bild bleibt es an seinem Platz. */
  near?: number;
};
type Loaded = { array: WebGLVertexArrayObject; buffer: WebGLBuffer; indices: WebGLBuffer; count: number };
function load(gl: Gl, { data, index }: { data: Float32Array; index: Uint16Array }, sizes: readonly number[], usage: number): Loaded {
  const array = gl.createVertexArray()!, buffer = gl.createBuffer()!, indices = gl.createBuffer()!;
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
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { array, buffer, indices, count: index.length };
}
const SIZES = [3, 3, 3, 3, 3, 1];

/** Wohin die Ballen eines Wölkchens ziehen, und wie gross jeder ist. */
const PUFFY: readonly V4[] = [[0, 0.1, 0.9, 1], [0.8, 0.3, 0.45, 0.86], [-0.8, 0.22, 0.5, 0.92], [0.36, 0.84, 0.4, 0.84], [-0.42, 0.8, 0.45, 0.78], [0.46, -0.68, 0.5, 0.82], [-0.5, -0.66, 0.45, 0.88], [1.02, -0.3, 0, 0.6], [-1.02, -0.26, 0, 0.56]];

/** Einmal gerechnet reicht für jede Seite, auf der er auftaucht. */
let parts: Record<PartName, Mesh> | null = null;

export type Scene = {
  pose: Pose; face: Face; left: Hand; right: Hand; time: number; since: number; lasts: number;
  /** Von wo man hinschaut, wenn das Telefon schief liegt. Die Füsse bleiben dabei stehen. */
  orbit?: number;
  elbows?: readonly [V3, V3];
  props?: readonly Prop[];
  tuck?: readonly [number, number];
};
/** Das Licht der Tageszeit: wie die Luft alles färbt, und der helle Saum am Rand. */
export type Light = { air: Rgb; seam: Rgb; strength: number };
export type Painter = {
  draw: (scene: Scene) => void;
  /** Zieht ihn um. */
  dress: (name: OutfitName) => void;
  light: (now: Light) => void; resize: (width: number, height: number) => void;
};

export function createPainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const body = compile(gl, BODY_VERTEX, BODY_FRAGMENT), glass = compile(gl, GLASS_VERTEX, GLASS_FRAGMENT), ground = compile(gl, SHADE_VERTEX, SHADE_FRAGMENT);
  parts ??= buildParts();
  const still = Object.fromEntries(Object.entries(parts).map(([name, mesh]) => [name, load(gl, mesh, SIZES, gl.STATIC_DRAW)])) as Record<PartName, Loaded>;
  const pane = load(gl, screen(), [3, 2], gl.STATIC_DRAW);
  const floor = load(gl, { data: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3]) }, [2], gl.STATIC_DRAW);
  const soft = (steps: number, sides: number) => { const mesh = bendable(steps, sides); return { ...mesh, loaded: load(gl, mesh, SIZES, gl.DYNAMIC_DRAW) }; };
  const limbs = { armL: soft(SLEEVE.length, 14), armR: soft(SLEEVE.length, 14), legL: soft(TROUSER.length, 14), legR: soft(TROUSER.length, 14), tail: soft(TAIL.length, 10), string: soft(3, 5), strapL: soft(8, 7), strapR: soft(8, 7) };
  limbs.tail.dye(() => TONES.red);
  limbs.string.dye(() => TONES.white);
  for (const strap of [limbs.strapL, limbs.strapR]) strap.dye(() => LOOSE_STRAP.tone);

  /** Was er gerade anhat. */
  let worn: { name: OutfitName; torso: Loaded; head: Loaded | null; cuff: Loaded | null } | null = null;
  function dress(name: OutfitName) {
    if (worn?.name === name) return;
    for (const old of [worn?.torso, worn?.head, worn?.cuff]) if (old) { gl!.deleteVertexArray(old.array); gl!.deleteBuffer(old.buffer); gl!.deleteBuffer(old.indices); }
    const { torso, head, cuff, sleeve, leg } = sew(outfitOf(name)), keep = (mesh: Mesh | null) => mesh && load(gl!, mesh, SIZES, gl!.STATIC_DRAW);
    worn = { name, torso: load(gl!, torso, SIZES, gl!.STATIC_DRAW), head: keep(head), cuff: keep(cuff) };
    for (const arm of [limbs.armL, limbs.armR]) arm.dye(sleeve);
    for (const trouser of [limbs.legL, limbs.legR]) trouser.dye(leg);
  }
  dress("standard");
  /** Ein Ding wird erst gebaut, wenn er es zum ersten Mal in die Hand nimmt. */
  const things = new Map<PropName, Loaded>();
  const thing = (name: PropName) => { if (!things.has(name)) things.set(name, load(gl!, PROPS[name](), SIZES, gl!.STATIC_DRAW)); return things.get(name)!; };

  const film = createFilm(), texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  const middle = (VIEW.top + VIEW.bottom) / 2, eye: V3 = [0, middle + 44, FAR];
  const view = multiply(perspective(HIGH, FAR, WIDE / HIGH), look(eye, [0, middle, 0]));
  let pixel: [number, number] = [0.01, 0.01], line = 2;

  gl.useProgram(body.program);
  gl.uniform3fv(body.at("light"), LIGHT); gl.uniform3fv(body.at("eye"), eye); gl.uniform3fv(body.at("ink"), rgb(INK));
  gl.uniform3fv(body.at("headSize"), [HEAD.half[0] - 1, HEAD.half[1] - 1, 42]);
  gl.useProgram(glass.program);
  gl.uniform3fv(glass.at("glass"), rgb(GLASS)); gl.uniform3fv(glass.at("deep"), rgb(GLASS_DARK)); gl.uniform3fv(glass.at("glare"), rgb(GLASS_LIGHT));
  for (const { program, at } of [body, glass, ground]) { gl.useProgram(program); gl.uniformMatrix4fv(at("view"), false, view); }
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);

  function draw({ pose, face, left, right, time, since, lasts, orbit = 0, elbows, props = [], tuck = [0, 0] }: Scene) {
    // --- Gelenke ---
    const wide = 1 + pose.squash * 0.55;
    const whole = chain(turn(0, orbit, 0), move(pose.x, pose.y, pose.z), stretch(wide, 1 - pose.squash, wide), pivot(JOINTS.middle, turn(pose.pitch, pose.yaw, pose.roll)));
    const upper = chain(whole, move(pose.hipX, pose.hip, pose.hipZ), pivot(JOINTS.hip, turn(pose.lean, pose.twist, pose.sway)));
    const chest = chain(upper, pivot([0, 30, 0], stretch(1 + pose.breath * 0.7, 1 + pose.breath, 1 + pose.breath)));
    const neck = headFrame(pose), head = multiply(upper, neck);

    const { torso, head: hat, cuff } = worn!, { hands, worn: gear = [] } = outfitOf(worn!.name);
    const list: Piece[] = [], grips = {} as Record<"l" | "r", M4>;
    const put = (thing: Loaded, at: M4, more: Omit<Piece, "thing" | "at"> = {}) => list.push({ thing, at, ...more });
    put(still.head, head, { lift: 1.5 });
    put(torso, chest, { shaded: true, lift: 3 });
    const bend = (limb: (typeof limbs)[keyof typeof limbs], lineOf: V3[], radius: number[], more: Omit<Piece, "thing" | "at"> = { shaded: true, lift: 6 }) => {
      limb.bend(lineOf, radius);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, limb.loaded.buffer);
      gl!.bufferSubData(gl!.ARRAY_BUFFER, 0, limb.data);
      put(limb.loaded, identity(), more);
    };
    /** Der Eingriff der Tasche, in der diese Hand steckt: die Ebene durch die Naht und unser Auge, damit man nie in den Ärmel hineinsieht. */
    const pocket = (side: -1 | 1): V4 => {
      const { seam } = HOME[hands];
      if (!seam) return WHOLE;
      const [a, b] = seam.map(([x, y, z]) => point(chest, [side * x, y, z])), inward = times(normal(cross(sub(b, a), sub(eye, a))), side);
      return [...inward, dot(inward, a) + 0.3];
    };
    for (const side of [-1, 1] as const) {
      const is = side < 0, socket = shoulderOf(side), shoulder = point(chest, socket);
      // Gerechnet wird im Oberkörper, damit der Ellbogen mitkommt, wenn er sich dreht.
      const within = tuck[is ? 0 : 1], { joint, end } = armTo(socket, wristOf(pose, side, neck, within), side, elbows?.[is ? 0 : 1] ?? (is ? pose.lElbow : pose.rElbow));
      const arm = bow(shoulder, point(upper, joint), point(upper, end), SLEEVE.length);
      // Steckt die Hand in der Tasche, liegt der Arm am Bauch an. Gezeichnet wird er davor, sonst verliefe beides ineinander.
      const near = 24 * ease(within), cut = within > 0 ? pocket(side) : WHOLE;
      bend(is ? limbs.armL : limbs.armR, arm, SLEEVE, { shaded: true, lift: 6, cut, near });
      // Wie die Hand sitzt, folgt aus Ober- und Unterarm. In der Tasche liegt sie flach.
      const along = sub(arm[arm.length - 1], arm[arm.length - 3]), { back } = handTurn(along, direction(upper, bendOf(socket, joint, end)), side, is ? pose.lp : pose.rp), big = is ? pose.lBig : pose.rBig, flat = 1 - 0.6 * Math.min(1, within * 2);
      const hand = multiply(frame(arm[arm.length - 1], along, back), multiply(turn(0, 0, is ? pose.lw : pose.rw), stretch(big * (0.5 + 0.5 * flat), big, big * flat)));
      grips[is ? "l" : "r"] = hand;
      put(still[`${is ? left : right}${is ? "L" : "R"}`], hand, { shaded: true, lift: 4, cut, near });
      if (cuff) put(cuff, hand, { shaded: true, lift: 4, cut, near });

      const hip = hipOf(pose, side), leg = legTo(hip, ankleOf(pose, side), side);
      bend(is ? limbs.legL : limbs.legR, bow(hip, leg.joint, leg.end, TROUSER.length).map((one) => point(whole, one)), TROUSER);
      put(is ? still.shoeL : still.shoeR, chain(whole, move(...leg.end), turn(is ? pose.lfp : pose.rfp, is ? pose.lfw : pose.rfw, 0)), { shaded: true, lift: 3 });

      if (pose.yoyo * -side > 0.02) {
        const out = Math.abs(pose.yoyo);
        const from = point(hand, [0, 15, 2]), down = add(from, [0, -7 - 42 * out, 2]);
        bend(limbs.string, [from, add(from, times(sub(down, from), 0.5)), down], [0.7, 0.7, 0.7], {});
        put(still.yoyo, chain(move(...down), turn(time * 26, 0.5, 0), stretch(Math.min(1, out * 4))), { lift: 1 });
      }
    }
    const tail = tailLine(JOINTS.tail, pose, TAIL.length).map((one) => point(upper, one));
    bend(limbs.tail, tail, TAIL, { lift: 6 });
    put(still.spade, frame(tail[tail.length - 1], sub(tail[tail.length - 1], tail[tail.length - 3]), direction(upper, [0.25 * pose.tailSide, 0, 1])), { lift: 2 });

    // Zum Schlafen nimmt er den Hut ab und setzt die Mütze auf.
    if (hat && pose.cap < 0.98) put(hat, chain(head, pivot([0, 176, 0], stretch(1 - pose.cap))), { lift: 2.4 });
    if (pose.cap > 0.02) put(still.nightcap, chain(head, pivot([0, 176, 0], stretch(pose.cap))), { lift: 3 });
    if (pose.phones > 0.02) put(still.headphones, chain(head, move(0, 44 * (1 - pose.phones), 0), pivot([0, 134, 0], stretch(0.6 + 0.4 * pose.phones))), { lift: 2 });
    if (pose.gum > 0.02) { const r = 24 * pose.gum; put(still.gum, chain(head, move(0, 111 - r * 0.25, 34 + r * 0.9), stretch(r, r, r * 0.95))); }
    if (pose.drop > 0.05) { const r = 15 * pose.drop; put(still.drop, chain(head, move(8 + r * 0.4, 114 - r * 0.4, 34 + r * 0.8), stretch(r))); }
    // Aufrecht wie er selbst, aber dort, wo die Hand ist. Zwischen beiden Händen folgt es ihrer Linie.
    const palm = (hand: M4) => point(hand, [0, 9.5, 0]), upright = (at: V3) => { const copy = new Float32Array(upper); copy.set(at, 12); return copy; };
    const between = (share: number) => {
      const [l, r] = [palm(grips.l), palm(grips.r)], line = sub(r, l), flat = direction(whole, [1, 0, 0]), aside = direction(whole, [0, 0, 1]), loose = 1 - Math.abs(share);
      return chain(upright(add(l, times(line, 0.5 + 0.5 * share))), turn(0, -Math.atan2(dot(line, aside), dot(line, flat)) * loose, Math.atan2(line[1], Math.max(8, dot(line, flat))) * loose));
    };
    /** Was er umhängen hat, nimmt er von dort in die Hand, und danach hängt es wieder da. */
    const camera = gear.includes("kamera") ? { rest: chain(chest, move(0, 59, 36), turn(0.05, 0, 0)), held: null as M4 | null } : null;
    for (const { name, by, at, turn: [nod, yaw, roll], size, flip: other = false, share = 0, grip = false, grown = 1, puff } of props) {
      const turned = other && TWO_FACED.has(name), flip = other && !turned;
      const from = by === "body" ? upper : by === "ground" ? whole : by === "both" ? between(share) : grip ? multiply(grips[by], move(0, 9.5, 0)) : upright(palm(grips[by]));
      const place = chain(from, move(...at), turn(nod, yaw, roll), turned ? turn(0, Math.PI, 0) : identity(), stretch(flip ? -size : size, size, size));
      if (camera && name === "kamera") { if (grown > 0.5) camera.held = place; continue; }
      if (grown > 0.02) put(thing(name), chain(place, stretch(grown)), { lift: 1.5, flip });
      if (puff === undefined) continue;
      // Das Wölkchen: Ballen, die auseinandergehen und dabei kleiner werden. Es steht vor dem Ding, egal wie das gedreht ist.
      const [[mx, my, mz], r] = PUFFS[name]!, middle = point(chain(from, move(...at), turn(nod, yaw, roll)), times([other ? -mx : mx, my, mz], size)), away = 1 - (1 - puff) ** 2, full = (0.45 + 0.55 * ease(puff, 0, 0.14)) * (1 - ease(puff, 0.3, 1));
      for (const [x, y, z, much] of PUFFY) {
        const ball = r * size * 0.62 * much * full;
        // Ganz klein bliebe von einem Ballen nur die Tusche übrig.
        if (ball > 4) put(thing("wolke"), chain(move(...add(middle, times([x, y + 0.3 * puff, z], r * size * (0.42 + 0.72 * away)))), stretch(ball)), { lift: 1.5 });
      }
    }
    if (camera) {
      const at = camera.held ?? camera.rest;
      put(thing("kamera"), at, { shaded: true, lift: 2 });
      // Der Gurt läuft vom Nacken vorn herunter und hinauf zur Kamera.
      for (const side of [-1, 1] as const) {
        const from = point(chest, [side * 19, 87, 8]), end = point(at, [side * 14, 7, -2]), low = Math.min(from[1], end[1]);
        bend(side < 0 ? limbs.strapL : limbs.strapR, bow(from, add(times(add(from, end), 0.5), [side * 2, low + 3 - (from[1] + end[1]) / 2, Math.abs(end[2] - from[2]) / 2 + 2]), end, 8), Array.from({ length: 8 }, () => LOOSE_STRAP.r), { lift: 2 });
      }
    }
    if (gear.includes("gitarre") && !props.some(({ name, grown = 1 }) => name === "gitarre" && grown > 0.5)) put(thing("gitarre"), chain(chest, move(7, 47, -34), turn(0, Math.PI, -1.16), stretch(1.12)), { shaded: true, lift: 2 });
    if (pose.stars > 0.05) for (let step = 0; step < 4; step += 1) {
      const angle = time * 3.6 + (step * Math.PI) / 2;
      put(still.star, chain(head, move(Math.cos(angle) * 76, 190 + Math.sin(angle * 2) * 3, Math.sin(angle) * 52), turn(0, time * 4 + step, 0), stretch(pose.stars)), { lift: 1 });
    }

    // --- Zeichnen ---
    gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
    // Der Schatten am Boden liegt unter allem und wird kleiner, je höher er springt.
    const high = Math.max(0, pose.y), size = Math.max(0.35, 1 - high / 130);
    gl!.useProgram(ground.program); gl!.enable(gl!.BLEND); gl!.blendFunc(gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA); gl!.depthMask(false); gl!.disable(gl!.CULL_FACE);
    gl!.uniform4f(ground.at("spot"), pose.x + 6, 4 + pose.z, 56 * size, 30 * size); gl!.uniform1f(ground.at("strength"), 0.34 * size);
    gl!.bindVertexArray(floor.array); gl!.drawElements(gl!.TRIANGLES, floor.count, gl!.UNSIGNED_SHORT, 0);
    gl!.disable(gl!.BLEND); gl!.depthMask(true); gl!.enable(gl!.CULL_FACE);

    gl!.useProgram(body.program);
    gl!.uniform2f(body.at("pixel"), ...pixel);
    const center = point(head, [HEAD.x, HEAD.y, -2]), inverse = [0, 1, 2].flatMap((row) => [head[row * 4], head[row * 4 + 1], head[row * 4 + 2]]);
    // Die Drehung des Kopfs rückwärts: für eine reine Drehung genügt es, Zeilen und Spalten zu tauschen.
    const back = new Float32Array([inverse[0], inverse[3], inverse[6], inverse[1], inverse[4], inverse[7], inverse[2], inverse[5], inverse[8]]);
    gl!.uniformMatrix3fv(body.at("headTurn"), false, back);
    for (const outline of [false, true]) {
      gl!.cullFace(outline ? gl!.FRONT : gl!.BACK);
      gl!.uniform1f(body.at("line"), outline ? line : 0);
      for (const { thing, at, shaded = false, lift = 0, flip = false, cut = WHOLE, near = 0 } of list) {
        gl!.frontFace(flip ? gl!.CW : gl!.CCW);
        gl!.uniform1f(body.at("lift"), lift);
        gl!.uniform1f(body.at("near"), near);
        gl!.uniformMatrix4fv(body.at("model"), false, at);
        gl!.uniform4f(body.at("cut"), ...cut);
        gl!.uniform4f(body.at("head"), ...center, shaded ? 1 : 0);
        gl!.bindVertexArray(thing.array);
        gl!.drawElements(gl!.TRIANGLES, thing.count, gl!.UNSIGNED_SHORT, 0);
      }
    }
    gl!.cullFace(gl!.BACK);
    gl!.frontFace(gl!.CCW);

    gl!.useProgram(glass.program);
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    if (film.draw(face, { time, since, lasts, lid: pose.lid }, pose.eyeX, pose.eyeY)) gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, film.canvas);
    gl!.uniformMatrix4fv(glass.at("model"), false, head);
    // Der Glanz auf der Scheibe wandert gegen die Drehung.
    const front = direction(head, [0, 0, 1]);
    gl!.uniform2f(glass.at("tilt"), front[0], front[1]);
    gl!.uniform1f(glass.at("dim"), 0.34 * pose.cap);
    gl!.bindVertexArray(pane.array);
    gl!.drawElements(gl!.TRIANGLES, pane.count, gl!.UNSIGNED_SHORT, 0);
    gl!.bindVertexArray(null);
  }

  const light = ({ air, seam, strength }: Light) => {
    gl.useProgram(body.program);
    gl.uniform3fv(body.at("air"), air); gl.uniform3fv(body.at("seam"), seam); gl.uniform1f(body.at("seamed"), strength);
  };
  light({ air: [1, 1, 1], seam: [1, 1, 1], strength: 0 });

  return {
    draw,
    dress,
    light,
    resize(width, height) {
      canvas.width = width; canvas.height = height;
      gl.viewport(0, 0, width, height);
      pixel = [2 / width, 2 / height];
      line = Math.max(1.2, (LINE * height) / HIGH);
    },
  };
}
