import { between, rng } from './rng';

/**
 * The picture on the puzzle, an original: a sea turtle (vonu, in Fijian) swimming up out of the surf, under a big sun, past volcanic
 * islands, in a border of printed-barkcloth shapes. Painted in a few flat colors with dark carved lines. Nothing in it
 * is symmetrical, so every piece shows where it belongs and which way is up.
 */
const INK = '#21140d', CREAM = '#f1dfb6', OCHRE = '#dd9430', RED = '#b33a20', TEAL = '#14707a', DEEP = '#0c4652', LEAF = '#5b8a3a', FOREST = '#2f5a35', SAND = '#e7c27d', SKY = '#79b9b0';

type Ctx = CanvasRenderingContext2D;

const poly = (c: Ctx, pts: [number, number][]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};
const paint = (c: Ctx, fill: string, line = 9) => {
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = INK;
    c.lineWidth = line;
    c.stroke();
  }
};

function sun(c: Ctx, x: number, y: number) {
  c.save();
  c.translate(x, y);
  const n = 22;
  for (let i = 0; i < n; i++) {
    c.save();
    c.rotate((i / n) * Math.PI * 2 + 0.07);
    const long = i % 2 ? 330 : 430;
    poly(c, [[-26, 175], [0, long], [26, 175]]);
    paint(c, i % 2 ? RED : OCHRE, 8);
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, 178, 0, 7);
  paint(c, OCHRE, 11);
  c.beginPath();
  c.arc(0, 0, 128, 0, 7);
  paint(c, CREAM, 8);
  // A spiral at its heart.
  c.beginPath();
  for (let a = 0; a < Math.PI * 5; a += 0.1) {
    const r = 12 + a * 5.6;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.strokeStyle = RED;
  c.lineWidth = 15;
  c.stroke();
  c.restore();
}

function islands(c: Ctx, sea: number) {
  poly(c, [[90, sea], [210, sea - 210], [300, sea - 260], [365, sea - 465], [420, sea - 500], [470, sea - 440], [540, sea - 330], [610, sea - 300], [700, sea - 130], [830, sea - 70], [900, sea]]);
  paint(c, FOREST, 11);
  poly(c, [[365, sea - 465], [420, sea - 500], [470, sea - 440], [450, sea - 330], [430, sea - 390], [400, sea - 280], [385, sea - 370]]);
  paint(c, LEAF, 6);
  poly(c, [[210, sea - 210], [300, sea - 260], [290, sea - 120], [255, sea - 170], [230, sea - 60]]);
  paint(c, LEAF, 6);
  poly(c, [[600, sea - 250], [700, sea - 130], [640, sea - 60], [630, sea - 140]]);
  paint(c, LEAF, 6);
  // The small one, far right.
  poly(c, [[1560, sea], [1650, sea - 90], [1720, sea - 100], [1790, sea - 170], [1850, sea - 120], [1960, sea]]);
  paint(c, FOREST, 9);
}

function wave(c: Ctx, y: number, amp: number, n: number, shift: number, fill: string, foam: string, w: number) {
  const step = w / n;
  c.beginPath();
  c.moveTo(-100, 2100);
  for (let i = -2; i <= n + 1; i++) {
    const x = i * step + shift;
    c.lineTo(x, y + amp * 0.55);
    c.bezierCurveTo(x + step * 0.35, y + amp * 0.5, x + step * 0.42, y - amp * 0.8, x + step * 0.82, y - amp * 0.55);
    c.bezierCurveTo(x + step * 1.06, y - amp * 0.4, x + step * 1.0, y + amp * 0.22, x + step * 0.8, y + amp * 0.06);
    c.bezierCurveTo(x + step * 0.74, y + amp * 0.35, x + step * 0.86, y + amp * 0.55, x + step, y + amp * 0.55);
  }
  c.lineTo(w + 100, 2100);
  c.closePath();
  paint(c, fill, 10);
  for (let i = -2; i <= n + 1; i++) {
    const x = i * step + shift;
    c.beginPath();
    c.moveTo(x + step * 0.2, y + amp * 0.75);
    c.bezierCurveTo(x + step * 0.45, y + amp * 0.55, x + step * 0.5, y - amp * 0.3, x + step * 0.78, y - amp * 0.3);
    c.strokeStyle = foam;
    c.lineWidth = amp * 0.13;
    c.lineCap = 'round';
    c.stroke();
  }
}

function turtle(c: Ctx) {
  // Drawn head up, shell about 380 by 480, then turned to swim up and to the right.
  const flipper = (pts: number[][], cells: number[][][], fill: string) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 3) c.bezierCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], pts[i + 2][0], pts[i + 2][1]);
    c.closePath();
    paint(c, fill, 13);
    for (const cell of cells) {
      poly(c, cell as [number, number][]);
      paint(c, SAND, 5);
    }
  };
  // Back flippers.
  flipper([[-120, 215], [-190, 230], [-260, 300], [-262, 400], [-200, 400], [-120, 340], [-70, 262]], [[[-205, 300], [-165, 280], [-150, 320], [-195, 350]], [[-225, 340], [-205, 362], [-235, 382]]], TEAL);
  flipper([[120, 215], [190, 230], [250, 320], [230, 420], [170, 405], [105, 340], [70, 262]], [[[190, 300], [150, 280], [140, 325], [180, 355]]], TEAL);
  // Front flippers, one swept forward and one trailing: it's mid-stroke.
  flipper([[-150, -150], [-260, -260], [-430, -330], [-560, -270], [-520, -190], [-380, -90], [-185, -20]],
    [[[-250, -190], [-300, -215], [-330, -165], [-265, -130]], [[-330, -235], [-395, -255], [-405, -200], [-355, -170]], [[-425, -262], [-485, -262], [-480, -225], [-430, -205]], [[-215, -140], [-235, -100], [-195, -75]]], TEAL);
  flipper([[150, -150], [270, -190], [420, -130], [500, 40], [420, 60], [290, 10], [180, -20]],
    [[[230, -130], [285, -125], [290, -70], [235, -70]], [[310, -112], [365, -80], [360, -35], [310, -58]], [[385, -58], [435, 0], [395, 8]]], TEAL);
  // Tail, neck and head.
  poly(c, [[-26, 270], [0, 345], [26, 270]]);
  paint(c, TEAL, 11);
  c.beginPath();
  c.moveTo(-72, -215);
  c.bezierCurveTo(-88, -300, -84, -400, 0, -432);
  c.bezierCurveTo(84, -400, 88, -300, 72, -215);
  c.closePath();
  paint(c, TEAL, 13);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 46, -345, 17, 22, s * 0.3, 0, 7);
    paint(c, CREAM, 6);
    c.beginPath();
    c.arc(s * 48, -347, 9, 0, 7);
    c.fillStyle = INK;
    c.fill();
  }
  poly(c, [[0, -405], [22, -372], [0, -335], [-22, -372]]);
  paint(c, OCHRE, 5);
  poly(c, [[-30, -318], [30, -318], [38, -262], [-38, -262]]);
  paint(c, SAND, 5);

  // Shell.
  const shell = (k: number) => {
    c.beginPath();
    c.moveTo(0, -245 * k);
    c.bezierCurveTo(140 * k, -245 * k, 225 * k, -110 * k, 200 * k, 40 * k);
    c.bezierCurveTo(180 * k, 170 * k, 80 * k, 262 * k, 0, 290 * k);
    c.bezierCurveTo(-80 * k, 262 * k, -180 * k, 170 * k, -200 * k, 40 * k);
    c.bezierCurveTo(-225 * k, -110 * k, -140 * k, -245 * k, 0, -245 * k);
    c.closePath();
  };
  shell(1.06);
  paint(c, OCHRE, 14);
  // Rim scutes.
  c.save();
  shell(1.06);
  c.clip();
  for (let i = 0; i < 24; i++) {
    c.save();
    c.translate(0, 15);
    c.rotate((i / 24) * Math.PI * 2);
    c.fillStyle = INK;
    c.fillRect(-4, 0, 8, 400);
    c.restore();
  }
  c.restore();
  shell(0.86);
  paint(c, INK, 0);
  c.save();
  shell(0.84);
  c.clip();
  const plate = (pts: [number, number][], fill: string, mark: string) => {
    poly(c, pts);
    paint(c, fill, 9);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    for (const [k, f] of [[0.62, mark], [0.3, fill]] as const) {
      poly(c, pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]));
      c.fillStyle = f;
      c.fill();
    }
  };
  for (const s of [-1, 1]) {
    plate([[s * 40, -190], [s * 75, -120], [s * 52, -65], [s * 185, -85], [s * 190, -200]], LEAF, CREAM);
    plate([[s * 52, -65], [s * 80, -8], [s * 55, 45], [s * 215, 65], [s * 215, -85]], s < 0 ? RED : LEAF, CREAM);
    plate([[s * 55, 45], [s * 72, 100], [s * 45, 150], [s * 190, 200], [s * 215, 65]], s < 0 ? LEAF : RED, CREAM);
    plate([[s * 45, 150], [s * 40, 205], [0, 250], [s * 150, 260], [s * 190, 200]], LEAF, SAND);
  }
  plate([[-40, -190], [0, -225], [40, -190], [75, -120], [52, -65], [-52, -65], [-75, -120]], RED, CREAM);
  plate([[-52, -65], [52, -65], [80, -8], [55, 45], [-55, 45], [-80, -8]], OCHRE, INK);
  plate([[-55, 45], [55, 45], [72, 100], [45, 150], [-45, 150], [-72, 100]], RED, CREAM);
  plate([[-45, 150], [45, 150], [40, 205], [0, 250], [-40, 205]], OCHRE, INK);
  c.restore();
}

function border(c: Ctx, w: number, h: number, b: number) {
  c.fillStyle = CREAM;
  c.beginPath();
  c.rect(0, 0, w, h);
  c.rect(b, b, w - 2 * b, h - 2 * b);
  c.fill('evenodd');
  // Each side has its own motif, so an edge piece says which edge it's from.
  const tri = (x: number, y: number, s: number, f: string) => (poly(c, [[x, y + s], [x + s / 2, y], [x + s, y + s]]), paint(c, f, 5));
  const n = 18, s = (w - 2 * b) / n;
  for (let i = 0; i < n; i++) {
    const x = b + i * s;
    // Top: teeth, light and dark by turns.
    tri(x, 18, s, i % 3 === 0 ? RED : INK);
    c.fillStyle = INK;
    c.fillRect(x, b - 24, s * 0.62, 12);
    // Bottom: diamonds.
    const y = h - b / 2;
    poly(c, [[x + s / 2, y - 44], [x + s - 6, y], [x + s / 2, y + 44], [x + 6, y]]);
    paint(c, i % 4 === 1 ? TEAL : INK, 5);
    poly(c, [[x + s / 2, y - 18], [x + s / 2 + 20, y], [x + s / 2, y + 18], [x + s / 2 - 20, y]]);
    paint(c, CREAM, 0);
  }
  const m = 14, t = (h - 2 * b) / m;
  for (let i = 0; i < m; i++) {
    const y = b + i * t;
    // Left: zigzags.
    c.beginPath();
    c.moveTo(22, y);
    c.lineTo(b - 26, y + t / 2);
    c.lineTo(22, y + t);
    c.strokeStyle = i % 4 === 2 ? RED : INK;
    c.lineWidth = 17;
    c.lineJoin = 'miter';
    c.stroke();
    // Right: four-petal flowers.
    const cx = w - b / 2, cy = y + t / 2;
    for (let k = 0; k < 4; k++) {
      c.save();
      c.translate(cx, cy);
      c.rotate(Math.PI / 4 + (k * Math.PI) / 2);
      c.beginPath();
      c.ellipse(26, 0, 25, 11, 0, 0, 7);
      c.fillStyle = i % 3 === 1 ? OCHRE : INK;
      c.fill();
      c.restore();
    }
  }
  const corners: [number, number, string][] = [[0, 0, RED], [w - b, 0, TEAL], [0, h - b, OCHRE], [w - b, h - b, INK]];
  corners.forEach(([x, y, f], i) => {
    c.beginPath();
    c.rect(x + 8, y + 8, b - 16, b - 16);
    paint(c, f, 6);
    for (let k = 1; k <= 3; k++) {
      c.beginPath();
      c.arc(x + (i % 2 ? b - 14 : 14), y + (i > 1 ? b - 14 : 14), k * 27, 0, 7);
      c.save();
      c.beginPath();
      c.rect(x + 12, y + 12, b - 24, b - 24);
      c.clip();
      c.beginPath();
      c.arc(x + (i % 2 ? b - 14 : 14), y + (i > 1 ? b - 14 : 14), k * 27, 0, 7);
      c.strokeStyle = CREAM;
      c.lineWidth = 9;
      c.stroke();
      c.restore();
    }
  });
  c.beginPath();
  c.rect(b, b, w - 2 * b, h - 2 * b);
  c.strokeStyle = INK;
  c.lineWidth = 14;
  c.stroke();
}

/** Paint the picture into the top left w by h of a canvas, over wood. (Laid out for 2048 by 1638.) */
export function drawArt(c: Ctx, w: number, h: number, wood: HTMLCanvasElement) {
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.scale(w / 2048, w / 2048);
  const W = 2048, H = (h * 2048) / w, sea = 900;
  // Sky in flat bands, warming to the horizon.
  [[0, SKY], [330, '#a9c7a0'], [560, '#e0c987'], [740, '#e6a758']].forEach(([y, f]) => {
    c.fillStyle = f as string;
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 32) c.lineTo(x, (y as number) + Math.sin(x / 210 + (y as number)) * 20);
    c.lineTo(W, H);
    c.fill();
  });
  sun(c, 1510, 440);
  // Clouds, left of the sun.
  for (const [x, y, k] of [[300, 235, 1], [860, 330, 0.75]]) {
    c.beginPath();
    c.moveTo(x - 150 * k, y + 40 * k);
    c.bezierCurveTo(x - 190 * k, y - 30 * k, x - 90 * k, y - 60 * k, x - 60 * k, y - 30 * k);
    c.bezierCurveTo(x - 30 * k, y - 110 * k, x + 70 * k, y - 90 * k, x + 70 * k, y - 25 * k);
    c.bezierCurveTo(x + 140 * k, y - 60 * k, x + 200 * k, y + 0, x + 160 * k, y + 40 * k);
    c.closePath();
    paint(c, CREAM, 8);
  }
  // Two frigatebirds.
  for (const [x, y, k] of [[640, 200, 1], [1040, 215, 0.7]]) {
    c.beginPath();
    c.moveTo(x - 90 * k, y + 14 * k);
    c.quadraticCurveTo(x - 40 * k, y - 46 * k, x, y);
    c.quadraticCurveTo(x + 46 * k, y - 42 * k, x + 96 * k, y + 22 * k);
    c.quadraticCurveTo(x + 40 * k, y - 8 * k, x, y + 30 * k);
    c.quadraticCurveTo(x - 40 * k, y - 10 * k, x - 90 * k, y + 14 * k);
    c.fillStyle = INK;
    c.fill();
  }
  islands(c, sea + 20);
  wave(c, sea + 40, 60, 11, -40, SKY, CREAM, W);
  wave(c, sea + 190, 85, 8, 60, TEAL, SKY, W);
  c.save();
  c.translate(960, 890);
  c.rotate(0.62);
  c.scale(1.12, 1.12);
  turtle(c);
  c.restore();
  // Surf in front, over its trailing flippers.
  wave(c, sea + 440, 100, 7, -120, DEEP, SKY, W);
  wave(c, sea + 590, 80, 9, 30, RED, OCHRE, W);
  // Red fish in the near water.
  for (const [x, y, k] of [[430, 1290, 1], [1640, 1235, -1.15]]) {
    c.save();
    c.translate(x, y);
    c.scale(k, Math.abs(k));
    c.beginPath();
    c.moveTo(-85, 0);
    c.quadraticCurveTo(-10, -62, 70, 0);
    c.lineTo(112, -38);
    c.lineTo(104, 40);
    c.lineTo(70, 0);
    c.quadraticCurveTo(-10, 62, -85, 0);
    paint(c, OCHRE, 8);
    c.beginPath();
    c.arc(-48, -8, 9, 0, 7);
    c.fillStyle = INK;
    c.fill();
    for (const q of [-15, 15, 42]) {
      c.beginPath();
      c.moveTo(q, -26);
      c.quadraticCurveTo(q + 16, 0, q, 26);
      c.strokeStyle = INK;
      c.lineWidth = 7;
      c.stroke();
    }
    c.restore();
  }
  border(c, W, H, 118);

  // The wood under the paint: grain through every color, and paint worn off in flecks along it.
  c.globalCompositeOperation = 'multiply';
  for (let y = 0; y < H; y += 768) for (let x = 0; x < W; x += 1024) c.drawImage(wood, x, y, 1024, 768);
  c.globalCompositeOperation = 'source-over';
  const r = rng(77);
  for (let i = 0; i < 900; i++) {
    c.fillStyle = `rgba(214, 170, 112, ${between(r, 0.2, 0.75)})`;
    c.fillRect(r() * W, r() * H, between(r, 6, 60), between(r, 1, 3.5));
  }
  c.restore();
}
