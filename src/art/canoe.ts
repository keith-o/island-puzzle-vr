import { CREAM, DEEP, FOREST, INK, LEAF, OCHRE, RED, SAND, SKY, TEAL, paint, poly, wave, weather, type Ctx } from './kit';

/**
 * The second picture, an original: a drua, Fiji's great double-hulled sailing canoe, running under a full moon with
 * dolphins alongside. Twice as wide as it's high, with a lot of sky and a lot of sea.
 */
type P = [number, number];
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function star(c: Ctx, x: number, y: number, r: number, points: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / points) * Math.PI - Math.PI / 2 + x, k = i % 2 ? r * 0.38 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
  paint(c, fill, 5);
}

function moon(c: Ctx, x: number, y: number) {
  c.save();
  c.translate(x, y);
  // Rings of light, broken into dashes.
  for (const [r, n, w, f] of [[368, 40, 16, SKY], [318, 28, 20, SAND]] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      c.beginPath();
      c.arc(0, 0, r, a, a + (Math.PI * 2 * 0.62) / n);
      c.strokeStyle = f;
      c.lineWidth = w;
      c.stroke();
    }
  c.beginPath();
  c.arc(0, 0, 268, 0, 7);
  paint(c, CREAM, 12);
  // Triangles round the rim, and a frond curled up in the middle.
  for (let i = 0; i < 26; i++) {
    c.save();
    c.rotate((i / 26) * Math.PI * 2);
    poly(c, [[-28, 252], [0, 192], [28, 252]]);
    paint(c, i % 3 ? INK : RED, 0);
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, 178, 0, 7);
  c.strokeStyle = INK;
  c.lineWidth = 8;
  c.stroke();
  c.beginPath();
  for (let a = 0; a < Math.PI * 4.4; a += 0.1) c.lineTo(Math.cos(a - 0.6) * (14 + a * 8.4), Math.sin(a - 0.6) * (14 + a * 8.4));
  c.strokeStyle = OCHRE;
  c.lineWidth = 24;
  c.lineCap = 'round';
  c.stroke();
  for (let i = 0; i < 11; i++) {
    const a = 2.2 + i * 0.52;
    c.beginPath();
    c.arc(Math.cos(a) * 152, Math.sin(a) * 152, 9, 0, 7);
    c.fillStyle = RED;
    c.fill();
  }
  c.restore();
}

/** The great sail: a claw of matting, its panels fanning out from the bow, each printed differently. */
function sail(c: Ctx) {
  const tack: P = [1385, 945], peak: P = [2305, 175], clew: P = [2705, 705];
  /** Across the sail: 0 at the upper spar, 1 at the boom; and out from the tack, 1 at the hollow trailing edge. */
  const at = (across: number, out: number): P => {
    const e = mix(peak, clew, across), hollow = 1 - 0.2 * Math.sin(across * Math.PI);
    const p = mix(tack, e, out * hollow), belly = Math.sin(out * Math.PI) * 42 * (across - 0.5) * 2;
    return [p[0] + belly * 0.5, p[1] + belly];
  };
  const panel = (a0: number, a1: number, o0: number, o1: number, fill: string, line = 0) => {
    const pts: P[] = [];
    for (let i = 0; i <= 10; i++) pts.push(at(a0 + ((a1 - a0) * i) / 10, o1));
    for (let i = 0; i <= 10; i++) pts.push(at(a1, o1 + ((o0 - o1) * i) / 10));
    for (let i = 0; i <= 10; i++) pts.push(at(a1 + ((a0 - a1) * i) / 10, o0));
    for (let i = 0; i <= 10; i++) pts.push(at(a0, o0 + ((o1 - o0) * i) / 10));
    poly(c, pts);
    paint(c, fill, line);
  };
  const tri = (a: P, b: P, d: P, f: string) => (poly(c, [a, b, d]), paint(c, f, 0));
  panel(0, 1, 0, 1, SAND, 16);
  // Six gores; the bands inside each are out of step with the next.
  const gores = 6, tones = [CREAM, OCHRE, CREAM, RED, CREAM, OCHRE];
  for (let g = 0; g < gores; g++) {
    const a0 = g / gores, a1 = (g + 1) / gores, mid = (a0 + a1) / 2;
    panel(a0, a1, 0, 1, tones[g], 7);
    const dark = tones[g] === CREAM ? [INK, RED, INK, TEAL][g % 4] : INK, light = tones[g] === CREAM ? OCHRE : CREAM;
    const n = 9;
    for (let k = 2; k < n; k++) {
      const o0 = (k + (g % 2) * 0.5) / (n + 0.5), o1 = o0 + 0.075;
      if (o1 > 0.985) continue;
      const kind = (g * 2 + k) % 4;
      if (kind === 0) {
        tri(at(a0 + 0.012, o0), at(mid, o1), at(a0 + 0.012, o1), dark);
        tri(at(a1 - 0.012, o0), at(mid, o1), at(a1 - 0.012, o1), dark);
      } else if (kind === 1) {
        poly(c, [at(mid, o0), at(a1 - 0.025, (o0 + o1) / 2), at(mid, o1), at(a0 + 0.025, (o0 + o1) / 2)]);
        paint(c, light === CREAM ? CREAM : RED, 6);
      } else if (kind === 2) {
        panel(a0 + 0.012, a1 - 0.012, o0, o0 + 0.022, dark);
        panel(a0 + 0.012, a1 - 0.012, o0 + 0.042, o0 + 0.064, dark);
      } else for (let i = 0; i < 3; i++) tri(at(a0 + ((i + 0.08) / 3) / gores, o1), at(a0 + ((i + 0.92) / 3) / gores, o1), at(a0 + ((i + 0.5) / 3) / gores, o0), dark);
    }
  }
  // Spars, lashed on, and a streamer from each end.
  for (const [across, end, fill] of [[0, peak, FOREST], [1, clew, LEAF]] as const) {
    for (const [w, f] of [[40, INK], [24, fill]] as const) {
      c.beginPath();
      c.moveTo(...mix(tack, end, -0.04));
      for (let i = 0; i <= 12; i++) c.lineTo(...at(across, i / 12));
      c.lineTo(...mix(tack, end, 1.045));
      c.strokeStyle = f;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.stroke();
    }
    for (let i = 1; i < 12; i++) {
      const [x, y] = at(across, i / 12);
      c.beginPath();
      c.arc(x, y, 15, 0, 7);
      paint(c, CREAM, 5);
    }
  }
  for (const [[x, y], f] of [[mix(tack, peak, 1.045), RED], [mix(tack, clew, 1.045), OCHRE]] as [P, string][]) {
    c.beginPath();
    c.moveTo(x, y - 16);
    c.bezierCurveTo(x + 80, y - 70, x + 130, y + 40, x + 235, y - 22);
    c.bezierCurveTo(x + 150, y + 72, x + 80, y - 6, x, y + 18);
    c.closePath();
    paint(c, f, 7);
  }
}

function person(c: Ctx, x: number, y: number, k: number, wrap: string, arm: P) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  for (const [w, f] of [[34, INK], [18, '#7a4a2c']] as const) {
    c.beginPath();
    c.moveTo(0, -128);
    c.quadraticCurveTo(arm[0] * 0.5, arm[1] * 0.35 - 110, ...arm);
    c.strokeStyle = f;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke();
  }
  poly(c, [[-34, -140], [34, -140], [24, -66], [-24, -66]]);
  paint(c, '#7a4a2c', 8);
  poly(c, [[-28, -72], [28, -72], [42, 4], [-42, 4]]);
  paint(c, wrap, 8);
  poly(c, [[-30, -44], [-14, -62], [2, -44], [16, -62], [32, -44], [16, -26], [2, -44], [-14, -26]]);
  paint(c, CREAM, 0);
  c.beginPath();
  c.arc(0, -178, 30, 0, 7);
  paint(c, '#7a4a2c', 8);
  c.beginPath();
  c.arc(0, -190, 36, Math.PI * 0.94, Math.PI * 2.06);
  c.closePath();
  paint(c, INK, 4);
  c.restore();
}

function hull(c: Ctx, x0: number, x1: number, y: number, deep: number, rise: number, fill: string, stripe: string, mark: string) {
  const w = x1 - x0;
  const line = (k: number, d: number) => {
    // Along the hull at a fraction of its depth, swept up at both ends.
    const q = Math.abs(2 * k - 1) ** 3.2;
    return [x0 + w * k, y - rise * q + deep * d * (1 - q * 0.92)] as P;
  };
  const strip = (d0: number, d1: number, f: string, ink: number) => {
    const pts: P[] = [];
    for (let i = 0; i <= 40; i++) pts.push(line(i / 40, d0));
    for (let i = 40; i >= 0; i--) pts.push(line(i / 40, d1));
    poly(c, pts);
    paint(c, f, ink);
  };
  strip(0, 1, fill, 13);
  strip(0.12, 0.42, stripe, 6);
  const n = Math.round(w / 62);
  for (let i = 1; i < n - 1; i++) {
    poly(c, [line((i + 0.08) / n, 0.42), line((i + 0.92) / n, 0.42), line((i + 0.5) / n, 0.12)]);
    paint(c, i % 5 === 2 ? RED : mark, 0);
  }
  for (const s of [0, 1]) {
    const [x, y1] = line(s, 0);
    c.beginPath();
    c.ellipse(x, y1, 34, 24, s ? -0.5 : 0.5, 0, 7);
    paint(c, CREAM, 8);
  }
}

function canoe(c: Ctx) {
  // Mast and stays, behind the sail.
  for (const [a, b, w, f] of [[[2010, 960], [1960, 400], 34, INK], [[2010, 960], [1960, 400], 18, SAND], [[1960, 410], [2790, 930], 7, INK], [[1960, 410], [1290, 930], 7, INK]] as [P, P, number, string][]) {
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    c.strokeStyle = f;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke();
  }
  sail(c);
  hull(c, 1210, 2890, 985, 130, 95, FOREST, SAND, INK);
  // Deck, its thatched shelter, and the crew.
  poly(c, [[1690, 940], [2440, 940], [2470, 985], [1660, 985]]);
  paint(c, OCHRE, 10);
  for (let i = 0; i < 12; i++) c.fillRect(1712 + i * 62, 942, 8, 40), (c.fillStyle = INK);
  poly(c, [[2080, 940], [2080, 850], [2300, 850], [2300, 940]]);
  paint(c, CREAM, 9);
  for (let i = 0; i < 4; i++) {
    poly(c, [[2090 + i * 52, 932], [2116 + i * 52, 862], [2142 + i * 52, 932]]);
    paint(c, i % 2 ? RED : INK, 0);
  }
  poly(c, [[2040, 858], [2110, 770], [2270, 770], [2340, 858]]);
  paint(c, LEAF, 10);
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.moveTo(2122 + i * 23, 776);
    c.lineTo(2072 + i * 40, 852);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.stroke();
  }
  // The steering oar, long and broad.
  for (const [w, f] of [[30, INK], [15, SAND]] as const) {
    c.beginPath();
    c.moveTo(2520, 800);
    c.lineTo(2800, 1150);
    c.strokeStyle = f;
    c.lineWidth = w;
    c.stroke();
  }
  person(c, 2500, 948, 0.98, TEAL, [44, -120]);
  person(c, 1800, 946, 0.9, RED, [-92, -190]);
  person(c, 1925, 946, 0.8, OCHRE, [64, -88]);
  // The smaller hull, nearer us, and the beams out to it.
  for (const x of [1700, 1960, 2220, 2430]) {
    poly(c, [[x, 975], [x + 34, 975], [x + 2, 1130], [x - 32, 1130]]);
    paint(c, SAND, 8);
  }
  hull(c, 1420, 2650, 1120, 92, 62, RED, CREAM, INK);
}

function dolphin(c: Ctx, x: number, y: number, k: number, turn: number, back: string) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(k, k);
  // Tail first, so the body covers its root.
  poly(c, [[-250, 72], [-352, 62], [-388, 118], [-330, 120], [-338, 180], [-262, 132]]);
  paint(c, back, 10);
  const body = () => {
    c.beginPath();
    c.moveTo(310, 58);
    c.bezierCurveTo(250, 30, 235, -10, 170, -50);
    c.bezierCurveTo(40, -122, -150, -70, -282, 96);
    c.bezierCurveTo(-180, 70, -60, 78, 40, 86);
    c.bezierCurveTo(130, 96, 220, 92, 310, 58);
    c.closePath();
  };
  body();
  paint(c, back, 12);
  c.save();
  body();
  c.clip();
  c.beginPath();
  c.moveTo(330, 66);
  c.bezierCurveTo(160, 40, 0, 30, -260, 100);
  c.lineTo(-100, 200);
  c.lineTo(330, 160);
  c.closePath();
  paint(c, CREAM, 8);
  for (let i = 0; i < 7; i++) {
    poly(c, [[-150 + i * 46, 18 - i * 3], [-127 + i * 46, -28 - 14 * Math.sin((i + 1) / 2.4)], [-104 + i * 46, 14 - i * 3]]);
    paint(c, i % 3 === 1 ? OCHRE : SAND, 0);
  }
  c.restore();
  poly(c, [[-30, -86], [-92, -168], [-98, -74]]);
  paint(c, back, 10);
  poly(c, [[88, 66], [28, 164], [22, 68]]);
  paint(c, back, 9);
  c.beginPath();
  c.arc(196, 4, 13, 0, 7);
  paint(c, CREAM, 6);
  c.restore();
}

function palms(c: Ctx, sea: number) {
  poly(c, [[2790, sea], [2860, sea - 70], [2960, sea - 118], [3060, sea - 96], [3180, sea - 160], [3400, sea - 130], [3400, sea]]);
  paint(c, FOREST, 10);
  poly(c, [[2880, sea - 14], [2965, sea - 88], [3030, sea - 62], [3090, sea - 14]]);
  paint(c, LEAF, 6);
  for (const [x, y, lean, k] of [[2935, sea - 100, -46, 1], [3055, sea - 100, 40, 0.78]]) {
    const tx = x + lean, ty = y - 210 * k;
    for (const [w, f] of [[24, INK], [11, SAND]] as const) {
      c.beginPath();
      c.moveTo(x, y + 14);
      c.quadraticCurveTo(x, y - 110 * k, tx, ty);
      c.strokeStyle = f;
      c.lineWidth = w;
      c.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI + (i / 6) * Math.PI, ex = tx + Math.cos(a) * 128 * k, ey = ty + Math.sin(a) * 74 * k + 46 * k;
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo(tx + Math.cos(a) * 78 * k, ty + Math.sin(a) * 104 * k - 14, ex, ey);
      c.quadraticCurveTo(tx + Math.cos(a) * 52 * k, ty + Math.sin(a) * 58 * k + 16, tx, ty);
      paint(c, i % 2 ? LEAF : FOREST, 6);
    }
  }
}

function border(c: Ctx, w: number, h: number, b: number) {
  c.fillStyle = CREAM;
  c.beginPath();
  c.rect(0, 0, w, h);
  c.rect(b, b, w - 2 * b, h - 2 * b);
  c.fill('evenodd');
  const n = 26, s = (w - 2 * b) / n;
  for (let i = 0; i < n; i++) {
    const x = b + i * s, m = x + s / 2;
    // Top: arrowheads, one inside another.
    poly(c, [[x + 8, 20], [m, 92], [x + s - 8, 20], [x + s - 34, 20], [m, 58], [x + 34, 20]]);
    paint(c, i % 5 === 2 ? TEAL : RED, 0);
    c.fillStyle = INK;
    c.fillRect(m - 9, 18, 18, 18);
    // Bottom: scales, like a fish's.
    for (const [r, f] of [[s / 2 - 5, i % 4 === 3 ? RED : INK], [s / 2 - 21, CREAM], [s / 2 - 34, OCHRE]] as const) {
      c.beginPath();
      c.arc(m, h - 26, r, Math.PI, 0);
      c.closePath();
      c.fillStyle = f;
      c.fill();
    }
    c.fillStyle = INK;
    c.fillRect(x, h - b + 16, s * 0.55, 10);
  }
  const m = 12, t = (h - 2 * b) / m;
  for (let i = 0; i < m; i++) {
    const y = b + i * t, cy = y + t / 2;
    // Left: hourglasses.
    poly(c, [[22, y + 8], [b - 24, y + 8], [b / 2 + 6, cy], [b - 24, y + t - 8], [22, y + t - 8], [b / 2 - 8, cy]]);
    paint(c, i % 3 === 1 ? OCHRE : INK, 0);
    // Right: steps.
    const x = w - b + 22;
    c.fillStyle = i % 4 === 2 ? TEAL : INK;
    for (let k = 0; k < 4; k++) c.fillRect(x + k * 19, y + 10 + k * (t / 5), 19, t - 20 - k * (t / 5));
  }
  const corners: [number, number, string, string][] = [[0, 0, TEAL, CREAM], [w - b, 0, OCHRE, INK], [0, h - b, INK, OCHRE], [w - b, h - b, RED, CREAM]];
  for (const [x, y, f, mark] of corners) {
    c.beginPath();
    c.rect(x + 8, y + 8, b - 16, b - 16);
    paint(c, f, 6);
    star(c, x + b / 2, y + b / 2, 40, 8, mark);
  }
  c.beginPath();
  c.rect(b, b, w - 2 * b, h - 2 * b);
  c.strokeStyle = INK;
  c.lineWidth = 14;
  c.stroke();
}

/** 3277 by 1638 units. */
export function drawCanoe(c: Ctx, W: number, H: number, wood: HTMLCanvasElement) {
  const sea = 960;
  // Dusk, in flat bands.
  [[0, DEEP], [300, TEAL], [560, '#4c9a93'], [730, '#d9a45c'], [860, '#d9763a']].forEach(([y, f]) => {
    c.fillStyle = f as string;
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W + 32; x += 32) c.lineTo(x, (y as number) + Math.sin(x / 260 + (y as number)) * 22);
    c.lineTo(W, H);
    c.fill();
  });
  const stars: [number, number, number, number, string][] = [
    [240, 210, 26, 4, CREAM], [330, 420, 34, 8, OCHRE], [205, 610, 24, 5, CREAM], [1190, 190, 38, 8, CREAM], [1330, 330, 22, 4, OCHRE], [1240, 520, 28, 5, CREAM], [1510, 210, 28, 5, CREAM],
    [1480, 470, 24, 4, SAND], [1690, 330, 34, 8, OCHRE], [1840, 190, 24, 4, CREAM], [2050, 260, 28, 5, SAND], [2640, 200, 36, 8, CREAM], [2780, 370, 24, 4, OCHRE], [2920, 220, 28, 5, CREAM],
    [3060, 400, 34, 8, SAND], [2890, 560, 26, 5, CREAM], [3090, 190, 22, 4, OCHRE], [2610, 460, 24, 4, CREAM],
  ];
  for (const [x, y, r, n, f] of stars) star(c, x, y, r, n, f);
  moon(c, 745, 470);
  palms(c, sea + 14);
  wave(c, sea + 40, 58, 17, -30, SKY, CREAM, W);
  // The moon's track on the water.
  for (let i = 0; i < 6; i++) {
    c.beginPath();
    c.ellipse(745 + (i % 2 ? 46 : -40), sea + 24 + i * 23, 150 - i * 15, 8, 0, 0, 7);
    c.fillStyle = CREAM;
    c.fill();
  }
  wave(c, sea + 165, 70, 13, 50, TEAL, SKY, W);
  canoe(c);
  dolphin(c, 520, 1075, 0.92, -0.32, DEEP);
  dolphin(c, 975, 1175, 0.78, 0.2, FOREST);
  wave(c, sea + 330, 88, 11, -110, DEEP, SKY, W);
  wave(c, sea + 480, 78, 15, 40, OCHRE, CREAM, W);
  // Flying fish, skipping over the near swell.
  for (const [x, y, k, f] of [[1330, 1330, 1, RED], [2790, 1300, -0.95, CREAM], [2130, 1375, 0.8, SAND]] as const) {
    c.save();
    c.translate(x, y);
    c.scale(k, Math.abs(k));
    poly(c, [[-20, -8], [-104, -92], [30, -22]]);
    paint(c, SKY, 7);
    c.beginPath();
    c.moveTo(105, 0);
    c.quadraticCurveTo(20, -44, -84, 0);
    c.lineTo(-134, -34);
    c.lineTo(-122, 34);
    c.lineTo(-84, 6);
    c.quadraticCurveTo(20, 38, 105, 0);
    paint(c, f, 8);
    c.beginPath();
    c.arc(68, -5, 7, 0, 7);
    c.fillStyle = INK;
    c.fill();
    c.restore();
  }
  border(c, W, H, 118);
  weather(c, W, H, wood, 1440);
}
