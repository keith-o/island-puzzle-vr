import * as THREE from 'three';
import { formatTime } from './clock';
import type { Hand } from './input';
import { NAME_MAX, cleanName, type Score } from './leaderboard';
import { LEVELS, type Level } from './levels';

/**
 * Everything written: the notice board on its posts, where you choose a puzzle, and the results board that comes up in
 * front of you when you finish one, with its keyboard. Buttons work by poking them with a finger or by pointing and pulling the trigger
 * (or pinching).
 */
const SERIF = 'Palatino, "Palatino Linotype", "Noto Serif", serif';
const INK = '#2a180c', CREAM = '#f3e3bf', RED = '#a93520', TEAL = '#11636c', GOLD = '#d8932b';

interface Rect { x: number; y: number; w: number; h: number }
interface Button extends Rect { label: string; act: () => void; kind?: 'main' | 'key' | 'plain'; off?: boolean }

class Panel {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial>;
  readonly ctx: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  constructor(readonly w: number, readonly h: number, readonly px: number, readonly py: number, lit: boolean) {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = py;
    this.ctx = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshLambertMaterial({ map: this.tex }) : new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false, fog: false }));
  }
  done() {
    this.tex.needsUpdate = true;
  }
}

function paper(c: CanvasRenderingContext2D, w: number, h: number) {
  // Barkcloth: cream, faintly fibrous, with a printed border.
  c.fillStyle = CREAM;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = `rgba(140, 92, 40, ${0.03 + ((i * 37) % 10) / 160})`;
    c.fillRect((i * 211) % w, (i * 97) % h, 20 + ((i * 13) % 70), 2);
  }
  const s = 34, nx = Math.round(w / s), ny = Math.round(h / s);
  c.fillStyle = INK;
  const tri = (x: number, y: number, a: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(-s / 2, 0);
    c.lineTo(s / 2, 0);
    c.lineTo(0, s * 0.7);
    c.fill();
    c.restore();
  };
  for (let i = 0; i < nx; i++) tri(((i + 0.5) * w) / nx, 0, 0), tri(((i + 0.5) * w) / nx, h, Math.PI);
  for (let i = 1; i < ny - 1; i++) tri(0, ((i + 0.5) * h) / ny, -Math.PI / 2), tri(w, ((i + 0.5) * h) / ny, Math.PI / 2);
  c.strokeStyle = RED;
  c.lineWidth = 6;
  c.strokeRect(38, 38, w - 76, h - 76);
}

/** The buttons on a panel, and the hands that work them. */
class Works {
  list: Button[] = [];
  /** Seconds until they'll answer again. */
  cool = 0;
  private glow: THREE.Mesh;
  private rays: Record<'left' | 'right', THREE.Mesh>;
  private dots: Record<'left' | 'right', THREE.Mesh>;
  private was = { left: 1, right: 1 };

  /** `shy`: only show where a hand is pointing when it's at a button. */
  constructor(scene: THREE.Scene, private root: THREE.Object3D, private p: Panel, private click: (at: THREE.Vector3) => void, private shy = false) {
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
    this.glow.position.z = 0.0015;
    this.root.add(this.glow);
    const ray = () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0022, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.65 }));
      scene.add(m);
      return m;
    };
    const dot = () => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.006, 16), new THREE.MeshBasicMaterial({ color: 0xa93520 }));
      this.root.add(m);
      return m;
    };
    this.rays = { left: ray(), right: ray() };
    this.dots = { left: dot(), right: dot() };
    this.hide();
  }

  hide() {
    this.glow.visible = false;
    for (const s of ['left', 'right'] as const) this.rays[s].visible = this.dots[s].visible = false;
  }

  draw() {
    const c = this.p.ctx;
    for (const b of this.list) {
      const key = b.kind === 'key';
      c.beginPath();
      c.roundRect(b.x, b.y, b.w, b.h, key ? 14 : 22);
      c.fillStyle = b.off ? '#c9b48c' : b.kind === 'main' ? RED : key ? '#fff5da' : TEAL;
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = b.off ? '#a8946c' : INK;
      c.stroke();
      c.fillStyle = key ? INK : CREAM;
      c.textAlign = 'center';
      c.font = `700 ${key ? 48 : 46}px ${SERIF}`;
      c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 16);
    }
  }

  /** Press a button by its label, for the tests. */
  press(label: string) {
    const b = this.list.find((q) => q.label === label);
    if (b && !b.off) b.act();
    return !!b;
  }

  update(dt: number, hands: Hand[]) {
    const { px: W, py: H } = this.p;
    this.cool -= dt;
    const inv = this.root.matrixWorld.clone().invert(), half = [this.p.w / 2, this.p.h / 2];
    const find = (x: number, y: number) => {
      const px = (x / this.p.w + 0.5) * W, py = (0.5 - y / this.p.h) * H;
      return this.list.find((b) => !b.off && px >= b.x - 4 && px <= b.x + b.w + 4 && py >= b.y - 4 && py <= b.y + b.h + 4);
    };
    let lit: Button | undefined;
    for (const hand of hands) {
      const ray = this.rays[hand.side], dot = this.dots[hand.side];
      ray.visible = dot.visible = false;
      if (!hand.connected) continue;
      // A fingertip close to the board pokes; from farther off, the hand points.
      const tip = hand.probes[1].clone().applyMatrix4(inv), z0 = this.was[hand.side];
      this.was[hand.side] = tip.z;
      const over = Math.abs(tip.x) < half[0] + 0.03 && Math.abs(tip.y) < half[1] + 0.03;
      if (over && tip.z < 0.09 && tip.z > -0.08) {
        const b = find(tip.x, tip.y);
        lit ??= b;
        if (b && z0 > 0.004 && tip.z <= 0.004) this.hit(b, hand);
        continue;
      }
      const o = hand.rayFrom.clone().applyMatrix4(inv), d = hand.rayDir.clone().transformDirection(inv);
      const k = -o.z / d.z;
      if (o.z < 0 || d.z > -0.05) continue;
      const x = o.x + d.x * k, y = o.y + d.y * k;
      if (Math.abs(x) > half[0] || Math.abs(y) > half[1]) continue;
      const b = find(x, y);
      if (this.shy && !b) continue;
      dot.visible = ray.visible = true;
      dot.position.set(x, y, 0.003);
      const end = new THREE.Vector3(x, y, 0).applyMatrix4(this.root.matrixWorld);
      ray.position.copy(hand.rayFrom);
      ray.lookAt(end);
      ray.scale.set(1, 1, hand.rayFrom.distanceTo(end));
      lit ??= b;
      if (b && hand.pressDown) this.hit(b, hand);
    }
    this.glow.visible = !!lit;
    if (lit) {
      this.glow.position.set(((lit.x + lit.w / 2) / W - 0.5) * this.p.w, (0.5 - (lit.y + lit.h / 2) / H) * this.p.h, 0.0015);
      this.glow.scale.set((lit.w / W) * this.p.w, (lit.h / H) * this.p.h, 1);
    }
  }

  private hit(b: Button, hand: Hand) {
    if (this.cool > 0) return;
    this.cool = 0.1;
    hand.pulse(0.5, 25);
    this.click(hand.probes[1]);
    b.act();
  }
}

function rows(c: CanvasRenderingContext2D, board: readonly Score[], x: number, y: number, w: number, step: number, count: number, mine: string | null, size: number) {
  board.slice(0, count).forEach((s, i) => {
    const by = y + i * step, me = mine !== null && s.name.toLowerCase() === mine.toLowerCase();
    if (me) (c.fillStyle = 'rgba(216, 147, 43, 0.42)'), c.fillRect(x - 14, by - step * 0.72, w + 28, step * 0.94);
    c.font = `${me ? 700 : 400} ${size}px ${SERIF}`;
    c.fillStyle = i === 0 ? RED : INK;
    c.textAlign = 'right';
    c.fillText(`${i + 1}`, x + size * 1.1, by);
    c.textAlign = 'left';
    c.fillText(s.name, x + size * 1.7, by);
    c.textAlign = 'right';
    c.fillText(formatTime(s.ms), x + w, by);
  });
}

/** What the boards know of the leaderboard. */
export interface BoardState {
  scores: Score[];
  shared: boolean;
  status: 'loading' | 'ready' | 'failed';
}

const emptyLine = (b: BoardState) => (b.status === 'loading' ? 'Fetching times…' : b.status === 'failed' ? 'Couldn’t reach the leaderboard.' : 'No times yet. Set the first one.');

export class Notice {
  private p: Panel;
  private works: Works;
  readonly mesh: THREE.Mesh;
  private board: BoardState = { scores: [], shared: true, status: 'loading' };
  private level: Level = LEVELS[0];
  /** The puzzle asked for while a run is on: it takes a second press to give the run up. */
  private asked: Level | null = null;
  private forget = 0;

  /** `running`: is there a run to lose? */
  constructor(scene: THREE.Scene, w: number, h: number, private act: { choose(level: Level): void; running(): boolean; click(at: THREE.Vector3): void }) {
    this.p = new Panel(w, h, 1024, Math.round((1024 * h) / w), true);
    this.mesh = this.p.mesh;
    this.mesh.receiveShadow = true;
    this.works = new Works(scene, this.mesh, this.p, act.click, true);
    scene.add(this.mesh);
  }

  show(level: Level, b: BoardState) {
    if (level !== this.level) this.asked = null;
    this.level = level;
    this.board = b;
    this.draw();
  }

  private choose(l: Level) {
    if (this.act.running() && this.asked !== l) {
      this.asked = l;
      this.forget = 5;
      return this.draw();
    }
    this.asked = null;
    this.draw();
    this.act.choose(l);
  }

  press(label: string) {
    return this.works.press(label);
  }
  get buttons() {
    return this.works.list;
  }

  /** `free`: the hands with nothing in them. */
  update(dt: number, free: Hand[]) {
    if (this.asked && (this.forget -= dt) < 0) (this.asked = null), this.draw();
    this.works.hide();
    this.works.update(dt, free);
  }

  private draw() {
    const { ctx: c, px: w, py: h } = this.p, b = this.board;
    paper(c, w, h);
    c.textAlign = 'center';
    c.fillStyle = RED;
    c.font = `700 88px ${SERIF}`;
    c.fillText('Island Puzzle', w / 2, 146);
    c.fillStyle = INK;
    c.font = `400 42px ${SERIF}`;
    ['Line a piece up with its place,', 'then push it straight in.', 'The clock starts at your first touch.'].forEach((t, i) => c.fillText(t, w / 2, 226 + i * 54));
    const wide = 270, gap = 24, x0 = (w - LEVELS.length * (wide + gap) + gap) / 2;
    this.works.list = LEVELS.map((l, i) => ({
      x: x0 + i * (wide + gap), y: 386, w: wide, h: 100, label: this.asked === l ? 'Sure?' : `${i + 1} ${l.name}`, kind: l === this.level ? 'main' : 'plain', act: () => this.choose(l),
    }));
    this.works.draw();
    c.textAlign = 'center';
    c.fillStyle = this.asked ? RED : INK;
    c.font = `italic 400 38px ${SERIF}`;
    c.fillText(this.asked ? 'Press again to give up this run.' : `${this.level.count} pieces`, w / 2, 540);
    c.fillStyle = TEAL;
    c.font = `700 54px ${SERIF}`;
    c.fillText('Fastest times', w / 2, 636);
    if (b.scores.length) rows(c, b.scores, 100, 714, w - 200, 70, 7, null, 50);
    else (c.fillStyle = INK), (c.font = `italic 400 40px ${SERIF}`), c.fillText(emptyLine(b), w / 2, 714);
    if (!b.shared) (c.textAlign = 'center'), (c.fillStyle = INK), (c.font = `italic 400 32px ${SERIF}`), c.fillText('Kept on this headset only', w / 2, h - 62);
    this.p.done();
  }
}

export interface ResultsActions {
  save(name: string): Promise<void>;
  again(): void;
  next(): void;
  click(at: THREE.Vector3): void;
}

const W = 1280, H = 1000;

export class Results {
  readonly root = new THREE.Group();
  private p = new Panel(0.86, (0.86 * H) / W, W, H, false);
  private works: Works;
  private level: Level = LEVELS[0];
  private appear = 0;
  private ms = 0;
  private place = 1;
  private name = '';
  private saved: string | null = null;
  private typing = false;
  private message = '';
  private busy = false;
  private board: BoardState = { scores: [], shared: false, status: 'loading' };

  constructor(scene: THREE.Scene, private act: ResultsActions) {
    this.root.add(this.p.mesh);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, (0.86 * H) / W + 0.04, 0.02), new THREE.MeshLambertMaterial({ color: 0x5f432b }));
    back.position.z = -0.012;
    this.root.add(back);
    this.works = new Works(scene, this.root, this.p, act.click);
    scene.add(this.root);
    this.hide();
  }

  get open() {
    return this.root.visible;
  }

  show(level: Level, ms: number, place: number, name: string, board: BoardState, eye: THREE.Vector3, yaw: number) {
    Object.assign(this, { level, ms, place, name, board, saved: null, typing: false, message: '', busy: false, appear: 0 });
    this.works.cool = 0.6;
    this.root.visible = true;
    // Within a hand's reach, a little under eye level, tipped up to face you.
    this.root.position.set(eye.x - Math.sin(yaw) * 0.62, Math.max(0.95, eye.y - 0.28), eye.z - Math.cos(yaw) * 0.62);
    this.root.lookAt(eye.x, eye.y - 0.06, eye.z);
    this.draw();
  }
  hide() {
    this.root.visible = false;
    this.works.hide();
  }
  setBoard(b: BoardState, place: number) {
    this.board = b;
    if (this.saved === null) this.place = place;
    if (this.open) this.draw();
  }

  private async save() {
    const name = cleanName(this.name);
    if (!name || this.busy) return;
    this.busy = true;
    this.message = 'Saving…';
    this.draw();
    try {
      await this.act.save(name);
      this.saved = name;
      this.typing = false;
      this.message = '';
    } catch (e) {
      console.warn(e);
      this.message = 'Couldn’t save it. Check the Wi-Fi and press Save again.';
    }
    this.busy = false;
    this.draw();
  }

  private type(ch: string) {
    if (this.name.length >= NAME_MAX) return;
    const start = !this.name || this.name.endsWith(' ');
    this.name += start ? ch.toUpperCase() : ch.toLowerCase();
    this.message = '';
    this.draw();
  }

  private draw() {
    const c = this.p.ctx;
    paper(c, W, H);
    this.works.list = [];
    c.textAlign = 'center';
    if (this.typing) this.drawKeys(c);
    else this.drawTimes(c);
    this.works.draw();
    this.p.done();
  }

  private drawTimes(c: CanvasRenderingContext2D) {
    c.fillStyle = INK;
    c.font = `400 44px ${SERIF}`;
    c.fillText(`${this.level.name}: your time`, W / 2, 118);
    c.fillStyle = RED;
    c.font = `700 142px ${SERIF}`;
    c.fillText(formatTime(this.ms), W / 2, 252);
    c.fillStyle = INK;
    c.font = `italic 400 40px ${SERIF}`;
    const n = this.place, nth = `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
    const line = this.saved ? `You’re on the board, ${this.saved}.` : this.board.status !== 'ready' ? emptyLine(this.board) : n === 1 ? 'The fastest yet!' : `That would be ${nth} place.`;
    c.fillText(line, W / 2, 314);
    c.fillStyle = TEAL;
    c.font = `700 46px ${SERIF}`;
    c.fillText('Fastest times', W / 2, 402);
    if (this.board.scores.length) rows(c, this.board.scores, 250, 468, W - 500, 57, 6, this.saved, 42);
    else (c.fillStyle = INK), (c.font = `italic 400 38px ${SERIF}`), c.fillText(emptyLine(this.board), W / 2, 480);
    if (!this.board.shared) (c.textAlign = 'center'), (c.fillStyle = INK), (c.font = `italic 400 30px ${SERIF}`), c.fillText('Kept on this headset only', W / 2, 816);
    const choices: Omit<Button, 'x' | 'y' | 'w' | 'h'>[] = [];
    if (!this.saved) choices.push({ label: 'Add my name', kind: 'main', act: () => ((this.typing = true), this.draw()) });
    choices.push({ label: 'Play again', kind: 'plain', act: () => this.act.again() });
    if (this.level !== LEVELS[LEVELS.length - 1]) choices.push({ label: 'Next puzzle', kind: this.saved ? 'main' : 'plain', act: () => this.act.next() });
    const w = choices.length > 2 ? 340 : 440, gap = 30, x0 = (W - choices.length * (w + gap) + gap) / 2;
    choices.forEach((b, i) => this.works.list.push({ ...b, x: x0 + i * (w + gap), y: 836, w, h: 100 }));
  }

  private drawKeys(c: CanvasRenderingContext2D) {
    c.fillStyle = INK;
    c.font = `400 44px ${SERIF}`;
    c.fillText(`Your name, for ${formatTime(this.ms)}`, W / 2, 122);
    c.fillStyle = '#fff5da';
    c.fillRect(250, 156, W - 500, 116);
    c.strokeStyle = GOLD;
    c.lineWidth = 6;
    c.strokeRect(250, 156, W - 500, 116);
    c.fillStyle = INK;
    c.font = `700 72px ${SERIF}`;
    c.fillText(`${this.name}${this.name.length < NAME_MAX ? '|' : ''}`, W / 2, 238);
    c.fillStyle = RED;
    c.font = `italic 400 34px ${SERIF}`;
    c.fillText(this.message, W / 2, 322);
    const k = 104, gap = 10, y0 = 348;
    ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].forEach((row, r) => {
      const n = row.length + (r === 2 ? 1.6 : 0), x0 = (W - n * (k + gap) + gap) / 2;
      [...row].forEach((ch, i) => this.works.list.push({ x: x0 + i * (k + gap), y: y0 + r * (k + gap), w: k, h: k, label: ch, kind: 'key', act: () => this.type(ch) }));
      if (r === 2) this.works.list.push({ x: x0 + row.length * (k + gap), y: y0 + r * (k + gap), w: k * 1.65, h: k, label: 'Delete', kind: 'key', act: () => ((this.name = this.name.slice(0, -1)), this.draw()) });
    });
    this.works.list.push({ x: 345, y: y0 + 3 * (k + gap), w: 590, h: 92, label: 'Space', kind: 'key', act: () => this.name && !this.name.endsWith(' ') && this.type(' ') });
    this.works.list.push({ x: 150, y: 812, w: 400, h: 112, label: 'Back', kind: 'plain', act: () => ((this.typing = false), (this.message = ''), this.draw()) });
    this.works.list.push({ x: 730, y: 812, w: 400, h: 112, label: 'Save', kind: 'main', off: !cleanName(this.name) || this.busy, act: () => void this.save() });
  }

  press(label: string) {
    return this.works.press(label);
  }
  get buttons() {
    return this.works.list;
  }

  update(dt: number, hands: Hand[]) {
    if (!this.open) return;
    this.appear = Math.min(1, this.appear + dt / 0.45);
    this.root.scale.setScalar(0.6 + 0.4 * (1 - (1 - this.appear) ** 3));
    this.root.updateMatrixWorld();
    this.works.update(dt, hands);
  }
}
