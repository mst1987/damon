/**
 * Die Kulisse hinter Damon: Köln vom rechten Rheinufer aus. Links die
 * Hohenzollernbrücke, dann Dom, Rathausturm und Groß St. Martin, hinten der
 * Colonius, rechts die Kranhäuser. Gemalt wie ein Anime-Hintergrund: ohne
 * Tusche, dafür mit Quellwolken aus zwei harten Tönen. Farben und Lichter
 * kommen aus `buehne.css` und folgen der Tageszeit.
 *
 * Sie steht in Ebenen hintereinander wie im Papiertheater. Neigt man das Telefon
 * oder scrollt, verschieben sie sich gegeneinander, und es entsteht Tiefe.
 *
 * Die Umrisse rechnet das Modul einmal beim Laden aus; das liest sich leichter
 * als zehn Kilobyte Pfaddaten.
 */

type Point = readonly [x: number, y: number];

/** Die Uferlinie im Raster von 800 × 330. */
const U = 250;
const round = (value: number) => Math.round(value * 10) / 10;
const shape = (points: readonly Point[]) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z`;

/** Ein gotischer Turm: Fialen an jeder Stufe, oben der spitze Helm. */
function spire(center: number, height: number, width: number): string {
  // Halber Umriss als Anteile von Breite und Höhe, die andere Hälfte ist gespiegelt.
  const half: Point[] = [
    [0.5, 0], [0.5, 0.42], [0.46, 0.49], [0.42, 0.42], [0.38, 0.42], [0.38, 0.6], [0.35, 0.665], [0.31, 0.6],
    [0.27, 0.6], [0.05, 0.95], [0.05, 0.965], [0.02, 0.965], [0, 1],
  ];
  const side = (sign: 1 | -1) => half.map(([x, y]): Point => [center + sign * x * width, U - y * height]);
  return shape([...side(-1), ...side(1).reverse()]);
}

const DOM = 300;
const TOWERS = [DOM + 78, DOM + 111];

function dom(): string {
  const buttress = (index: number) => {
    const x = DOM - 14 + index * 12;
    const top = U - (index > 0 ? 50 : 44);
    return shape([[x, U - 28], [x, top], [x + 1.5, top - 9], [x + 3, top], [x + 3, U - 28]]);
  };
  return [
    shape([[DOM, U], [DOM, U - 46], [DOM + 6, U - 46], [DOM + 9, U - 64], [DOM + 62, U - 64], [DOM + 62, U]]),
    shape([[DOM - 16, U], [DOM - 16, U - 34], [DOM - 8, U - 44], [DOM + 2, U - 48], [DOM + 2, U]]),
    ...Array.from({ length: 6 }, (_, index) => buttress(index)),
    shape([[DOM + 22, U - 62], [DOM + 23.5, U - 74], [DOM + 26, U - 98], [DOM + 28.5, U - 74], [DOM + 30, U - 62]]),
    ...TOWERS.map((x) => spire(x, 148, 32)),
    shape([[DOM + 88, U], [DOM + 88, U - 62], [DOM + 94.5, U - 74], [DOM + 101, U - 62], [DOM + 101, U]]),
  ].join("");
}

function domWindows(): string {
  const line = (x: number, from: number, to: number) => `M${x} ${U - from}V${U - to}`;
  return [
    ...TOWERS.flatMap((x) => [
      ...[-7, 0, 7].map((dx) => line(x + dx, 18, 54)),
      ...[-5, 5].map((dx) => line(x + dx, 66, 84)),
      line(x, 94, 116),
    ]),
    ...Array.from({ length: 5 }, (_, i) => line(DOM - 5 + i * 12, 12, 26) + line(DOM + 3 + i * 12, 38, 44)),
  ].join("");
}

function grossStMartin(c: number): string {
  const turret = (x: number) => shape([[x - 3.5, U - 40], [x - 3.5, U - 68], [x, U - 84], [x + 3.5, U - 68], [x + 3.5, U - 40]]);
  return [
    shape([[c - 15, U], [c - 15, U - 58], [c + 15, U - 58], [c + 15, U]]),
    shape([[c - 17, U - 56], [c, U - 100], [c + 17, U - 56]]),
    turret(c - 15),
    turret(c + 15),
    shape([[c - 34, U], [c - 34, U - 24], [c - 29, U - 32], [c - 13, U - 32], [c - 13, U]]),
  ].join("");
}

const rathaus = (c: number) =>
  shape([
    [c - 7, U], [c - 7, U - 46], [c - 5.5, U - 47], [c - 5.5, U - 58], [c - 4, U - 59], [c - 4, U - 66], [c, U - 80],
    [c + 4, U - 66], [c + 4, U - 59], [c + 5.5, U - 58], [c + 5.5, U - 47], [c + 7, U - 46], [c + 7, U],
  ]);

const colonius = (c: number) =>
  [
    shape([[c - 2.5, U], [c - 1.8, U - 93], [c + 1.8, U - 93], [c + 2.5, U]]),
    shape([[c - 11, U - 93], [c - 13, U - 99], [c - 9, U - 105], [c + 9, U - 105], [c + 13, U - 99], [c + 11, U - 93]]),
    shape([[c - 6, U - 105], [c - 6, U - 111], [c + 6, U - 111], [c + 6, U - 105]]),
    shape([[c - 1.4, U - 111], [c, U - 150], [c + 1.4, U - 111]]),
  ].join("");

const kranhaus = (x: number, h: number) =>
  shape([[x, U], [x, U - h], [x + 40, U - h], [x + 40, U - h + 17], [x + 14, U - h + 17], [x + 14, U]]) +
  shape([[x + 30, U], [x + 30, U - h + 17], [x + 33, U - h + 17], [x + 33, U]]);

const tower = (x: number, width: number, height: number) => shape([[x, U], [x, U - height], [x + width, U - height], [x + width, U]]);

/** Zufall, der immer gleich ausfällt: Sonst sähe jede Seite anders aus. */
function dice(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** Eine Häuserzeile aus Spitzgiebeln, Walm- und Flachdächern. */
function houses(from: number, to: number, seed: number, min: number, max: number): string {
  const next = dice(seed);
  const found: string[] = [];
  for (let x = from; x < to; ) {
    const w = 11 + next() * 9;
    const h = min + next() * (max - min);
    const kind = next();
    if (kind < 0.5) found.push(shape([[x, U], [x, U - h], [x + w / 2, U - h - w * 0.62], [x + w, U - h], [x + w, U]]));
    else if (kind < 0.75) found.push(shape([[x, U], [x, U - h], [x + w * 0.2, U - h - 6], [x + w * 0.8, U - h - 6], [x + w, U - h], [x + w, U]]));
    else found.push(tower(x, w, h + 3));
    x += w;
  }
  return found.join("");
}

function windows(from: number, to: number, seed: number, rows: number, above: number): string {
  const next = dice(seed);
  const found: string[] = [];
  for (let x = from; x < to; x += 7) {
    for (let row = 0; row < rows; row += 1) if (next() < 0.42) found.push(`M${round(x)} ${U - above - row * 8}h2.6v3.6h-2.6Z`);
  }
  return found.join("");
}

function bridge(): string {
  const found: string[] = [];
  for (let arch = 0; arch < 3; arch += 1) {
    const from = -20 + arch * 98;
    const middle = from + 49;
    found.push(`M${from} ${U - 12}Q${middle} ${U - 82} ${from + 98} ${U - 12}`, `M${from} ${U - 12}Q${middle} ${U - 66} ${from + 98} ${U - 12}`);
    for (let step = 1; step < 9; step += 1) {
      const share = step / 9;
      found.push(`M${round(from + 98 * share)} ${U - 10}V${round(U - 12 - 140 * share * (1 - share))}`);
    }
  }
  return found.join("");
}

const FAR = houses(-10, 300, 11, 14, 26) + houses(500, 812, 23, 16, 34) + colonius(590) + tower(528, 18, 62) + tower(664, 24, 60);
const NEAR =
  dom() + grossStMartin(470) + rathaus(432) + houses(258, 300, 5, 12, 18) + houses(405, 700, 71, 13, 24) + kranhaus(706, 66) + kranhaus(758, 60);
const BRIDGE = bridge();
const DOM_WINDOWS = domWindows();
const LIGHTS = windows(410, 700, 77, 2, 7) + windows(710, 744, 31, 6, 8) + windows(762, 796, 13, 5, 8) + windows(500, 560, 99, 3, 26);
const STARS = (() => {
  const next = dice(41);
  // Oben links steht die Schrift, dort bleibt der Himmel leer.
  return Array.from({ length: 80 }, () => ({ x: round(next() * 800), y: round(next() * 170 - 60), r: round(0.6 + next() * 1.1), slow: next() }))
    .filter(({ x, y }) => x > 510 || y > 78);
})();
const LIGHTSTARS = [[556, 66, 1.2], [486, 112, 0.8], [252, 108, 0.9], [676, 22, 1.4], [116, 96, 1], [738, 78, 0.8]] as const;
const SPARKLE = "M0 -7C.7 -1.6 1.6 -.7 7 0C1.6 .7 .7 1.6 0 7C-.7 1.6 -1.6 .7 -7 0C-1.6 -.7 -.7 -1.6 0 -7Z";

const circle = (x: number, y: number, r: number) =>
  `M${round(x - r)} ${round(y)}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0Z`;

/**
 * Eine Quellwolke aus Ballen: unten breit, oben ein Gipfel. Jeder Ballen kommt
 * zweimal, im Schatten ganz und im Licht etwas kleiner und nach links oben
 * gerückt. Was dazwischen übrig bleibt, ist der harte Schatten.
 */
function cumulus(left: number, base: number, width: number, height: number, seed: number) {
  const next = dice(seed);
  const balls: [number, number, number][] = [];
  const count = Math.round(width / 15);
  for (let step = 0; step <= count; step += 1) {
    const share = step / count;
    const top = Math.sin(share * Math.PI) ** 1.4 * height * (0.62 + next() * 0.38);
    const r = 9 + Math.sin(share * Math.PI) * 13 + next() * 4;
    for (let y = 0; y <= top; y += r * 0.95) balls.push([left + share * width + (next() - 0.5) * 9, base - y, r * (1 - (y / (height + 1)) * 0.3)]);
  }
  return {
    shade: balls.map(([x, y, r]) => circle(x, y, r)).join(""),
    light: balls.map(([x, y, r]) => circle(x - r * 0.16, y - r * 0.2, r * 0.84)).join(""),
  };
}
const CLOUDS = [
  { ...cumulus(208, 218, 118, 74, 17), speed: 1 },
  { ...cumulus(470, 226, 172, 112, 29), speed: 0.6 },
  { ...cumulus(-30, 224, 190, 90, 43), speed: 0.8 },
  { ...cumulus(690, 226, 160, 96, 61), speed: 1 },
];
/** Schleierwolken: flache Linsen hoch am Himmel. */
const lens = (x: number, y: number, w: number, h: number) => `M${x} ${y}Q${x + w * 0.5} ${y - h} ${x + w} ${y}Q${x + w * 0.5} ${y + h} ${x} ${y}Z`;
const WISPS = lens(250, 52, 120, 5) + lens(300, 62, 96, 4) + lens(520, 38, 150, 6) + lens(585, 49, 90, 4) + lens(60, 70, 130, 5);
const GLINTS = [
  [330, 258, 62], [352, 264, 78], [300, 270, 40], [446, 261, 38], [520, 268, 64], [120, 262, 74], [60, 272, 48], [640, 260, 44],
  [700, 270, 68], [400, 277, 54], [230, 279, 74], [560, 282, 52], [150, 284, 64], [470, 287, 76], [330, 292, 58],
].map(([x, y, w]) => lens(x, y, w, 1.8)).join("");

/** Was unter der Uferlinie liegt, damit beim Verschieben kein Himmel zwischen Stadt und Wasser blitzt. */
const GROUND = `M-20 ${U - 1}H820V${U + 50}H-20Z`;

/** Eine Ebene. `depth` geht von 0 (bei Damon) bis 1 (am Himmel). */
function Layer({ name, depth, children }: { name: string; depth: number; children: React.ReactNode }) {
  return (
    <svg className={`ebene ${name}`} style={{ "--tiefe": depth } as React.CSSProperties} viewBox="0 0 800 330" preserveAspectRatio="xMidYMax slice">
      {children}
    </svg>
  );
}

export function Scene() {
  return (
    <div className="szene" aria-hidden="true">
      <Layer name="himmelweit" depth={1}>
        <g className="sterne">
          {STARS.map(({ x, y, r, slow }, index) => (
            <circle key={index} cx={x} cy={y} r={r} className={index % 4 === 0 ? "funkelt" : undefined} style={{ animationDelay: `${-slow * 5}s` }} />
          ))}
        </g>
        <g className="lichtsterne">
          {LIGHTSTARS.map(([x, y, size], index) => (
            <g key={index} transform={`translate(${x} ${y}) scale(${size})`}><path d={SPARKLE} style={{ animationDelay: `${-index * 1.3}s` }} /></g>
          ))}
        </g>
        <path className="schleier" d={WISPS} />
        <path className="schnuppe" d="M0 0L-46 -15L-44 -13Z" />
      </Layer>
      <Layer name="wolken" depth={0.82}>
        {CLOUDS.map(({ shade, light, speed }, index) => (
          <g key={index} style={{ animationDuration: `${80 / speed}s` }}><path className="schatten" d={shade} /><path className="hell" d={light} /></g>
        ))}
      </Layer>
      <Layer name="ferne" depth={0.6}>
        <path className="fern" d={FAR + GROUND} />
      </Layer>
      <Layer name="stadt" depth={0.38}>
        <path className="bruecke" d={BRIDGE} />
        <g className="zug">
          <path d={`M0 ${U - 12}V${U - 19}Q0 ${U - 22} 4 ${U - 22}H128Q136 ${U - 22} 139 ${U - 16}L140 ${U - 12}Z`} fill="#e9e3f2" /><path d={`M0 ${U - 15}H139.5L140 ${U - 12}H0Z`} fill="#d9422a" />
          <path className="zugfenster" d={Array.from({ length: 12 }, (_, index) => `M${6 + index * 10.5} ${U - 20}h7v3.2h-7Z`).join("")} />
        </g>
        <path className="nah" d={`M-20 ${U - 12}H274V${U - 6}H-20ZM76 ${U}V${U - 8}H84V${U}ZM174 ${U}V${U - 8}H182V${U}Z${NEAR}${GROUND}`} />
        <path className="fenster dom" d={DOM_WINDOWS} />
        <path className="fenster" d={LIGHTS} />
      </Layer>
      <Layer name="rhein" depth={0.16}>
        <defs>
          <linearGradient id="wasser" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" className="w1" />
            <stop offset="1" className="w2" />
          </linearGradient>
        </defs>
        <rect x="-40" y={U} width="880" height="96" fill="url(#wasser)" />
        <path className="ufer" d={`M-40 ${U + 0.8}H840`} />
        <g className="schiff">
          <path d="M2 9L8 16H62L69 8H58V3H14V9Z" fill="#fff" />
          <path d="M5 13L8 16H62L64.5 13Z" fill="#f0573a" />
          <path className="bullaugen" d="M18 5.5h5V8h-5ZM26 5.5h5V8h-5ZM34 5.5h5V8h-5ZM42 5.5h5V8h-5ZM50 5.5h5V8h-5Z" />
        </g>
        <path className="glitzer" d={GLINTS} />
        <g className="moewen">
          {[[0, 0, 1], [22, 9, 0.8], [40, -4, 0.7]].map(([x, y, size], index) => (
            <g key={index} transform={`translate(${x} ${y}) scale(${size})`}><path d="M-9 0Q-5 -6 0 0Q5 -6 9 0" style={{ animationDelay: `${-index * 0.2}s` }} /></g>
          ))}
        </g>
      </Layer>
    </div>
  );
}

const BURSTS = [
  { x: 18, y: 24, size: 1, color: "#ffd36b", wait: 0 },
  { x: 76, y: 16, size: 1.25, color: "#ff8a6e", wait: 0.9 },
  { x: 47, y: 32, size: 0.8, color: "#a9d6f7", wait: 1.7 },
  { x: 88, y: 38, size: 0.7, color: "#c9b8ff", wait: 2.4 },
  { x: 32, y: 12, size: 0.9, color: "#8fe0b0", wait: 3.1 },
];
const RAYS = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * 2 * Math.PI;
  const at = (r: number) => `${round(Math.cos(angle) * r)} ${round(Math.sin(angle) * r)}`;
  return `M${at(5)}L${at(index % 2 === 0 ? 46 : 34)}`;
}).join("");

/** Feuerwerk über der Stadt. Zu sehen nur um den Jahreswechsel. */
export function Fireworks() {
  return (
    <div className="feuerwerk" aria-hidden="true">
      {BURSTS.map(({ x, y, size, color, wait }) => (
        <svg key={x} viewBox="-50 -50 100 100" style={{ left: `${x}%`, top: `${y}%`, width: 110 * size, "--ab": `${wait}s` } as React.CSSProperties}>
          <path d={RAYS} stroke={color} pathLength="14" />
        </svg>
      ))}
    </div>
  );
}
