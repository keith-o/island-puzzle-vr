import * as THREE from 'three';

/**
 * All sound is recorded (public/sounds; who and where in CREDITS.md there). The forest is Fiji's own: two rainforest
 * recordings, from Viti Levu and Kadavu, and collared lories from Vanua Levu. Sounds that come from somewhere are placed there, so a
 * piece knocks where it knocks, and the forest stays put when you turn your head.
 */
const LOOPS = ['forest', 'kadavu', 'surf', 'drag'] as const;
const KNOCKS = ['knock1', 'knock2', 'knock3', 'knock4', 'knock5', 'knock6', 'knock7', 'knock8'] as const;
const TAPS = ['tap1', 'tap2', 'tap3'] as const;
const HOME = ['home1', 'home2', 'home3'] as const;
const LORIES = ['lory1', 'lory2', 'lory3', 'lory4', 'lory5', 'lory6'] as const;
const NAMES = [...LOOPS, ...KNOCKS, ...TAPS, ...HOME, ...LORIES, 'wings', 'conch', 'lali1', 'lali2'] as const;
type Name = (typeof NAMES)[number];

/** The loops repeat this much of themselves at each end (tools/make_sounds.py), to loop inside the file seamlessly. */
const LOOP_PAD = 0.25;

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private files = new Map<Name, Promise<ArrayBuffer | null>>();
  private buffers = new Map<Name, AudioBuffer>();
  private lastOf = new Map<readonly Name[], Name>();
  private drag: { gain: GainNode; source: AudioBufferSourceNode; pan: PannerNode } | null = null;
  private dragTo = 0;
  private dragRate = 1;
  private nextBird = 9;
  private lastKnock = 0;

  constructor() {
    // Fetched straight away, so they're ready by the time anyone enters VR; decoded once there's something to play on.
    for (const n of NAMES)
      this.files.set(n, fetch(`${import.meta.env.BASE_URL}sounds/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`)))).catch((e) => (console.warn(`Sound ${n}:`, e), null)));
  }

  /** Browsers only allow sound after a press or on entering VR. */
  resume() {
    if (!this.ctx) void this.build();
    void this.ctx!.resume();
  }

  private async build() {
    const x = (this.ctx = new AudioContext());
    // Only the very loudest moments are held back, so the forest doesn't duck every time wood knocks.
    const limit = x.createDynamicsCompressor();
    limit.threshold.value = -5;
    limit.knee.value = 4;
    limit.ratio.value = 14;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    this.out = x.createGain();
    this.out.gain.value = 0.8;
    this.out.connect(limit).connect(x.destination);
    await Promise.all([...this.files].map(async ([n, file]) => {
      const data = await file;
      if (data) this.buffers.set(n, await x.decodeAudioData(data));
    }));

    // Each forest recording is stereo: its two sides stand opposite each other among the trees, one pair across the other.
    this.around('forest', 0.42, [[-15, 5, 3], [15, 5, -3]]);
    this.around('kadavu', 0.36, [[3, 5, 15], [-3, 5, -15]]);
    this.around('surf', 0.26, [[-34, 0, -24]]);
    const source = this.loop('drag');
    if (source) {
      const gain = x.createGain(), pan = this.place(new THREE.Vector3(0, 1.2, -1.2), 1);
      gain.gain.value = 0;
      source.connect(gain).connect(pan);
      this.drag = { gain, source, pan };
    }
  }

  private loop(name: Name) {
    const buffer = this.buffers.get(name);
    if (!buffer) return null;
    const s = this.ctx!.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = LOOP_PAD / 2;
    s.loopEnd = buffer.duration - (1.5 * LOOP_PAD);
    s.start(0, rand(LOOP_PAD, s.loopEnd));
    return s;
  }

  /** A bed of sound, one channel to each place, faded up gently. */
  private around(name: Name, level: number, places: [number, number, number][]) {
    const s = this.loop(name), x = this.ctx!;
    if (!s) return;
    const g = x.createGain(), split = x.createChannelSplitter(2);
    g.gain.setValueAtTime(0, x.currentTime);
    g.gain.linearRampToValueAtTime(level, x.currentTime + 2.5);
    s.connect(g).connect(split);
    places.forEach((p, i) => {
      const at = new THREE.Vector3(...p);
      split.connect(this.place(at, at.length()), i);
    });
  }

  private place(at: THREE.Vector3, near = 1) {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = near;
    p.positionX.value = at.x;
    p.positionY.value = at.y;
    p.positionZ.value = at.z;
    p.connect(this.out);
    return p;
  }

  private play(name: Name, at: THREE.Vector3, level: number, rate = 1, near = 1, when = 0) {
    const x = this.ctx, buffer = this.buffers.get(name);
    if (!x || x.state !== 'running' || !buffer) return;
    const s = x.createBufferSource(), g = x.createGain(), p = this.place(at, near);
    s.buffer = buffer;
    s.playbackRate.value = rate;
    g.gain.value = level;
    s.connect(g).connect(p);
    s.onended = () => p.disconnect();
    s.start(x.currentTime + when);
  }

  /** Any of these but the one just heard: the ear catches a repeat at once. */
  private one<T extends Name>(list: readonly T[]): T {
    const fresh = list.filter((n) => n !== this.lastOf.get(list)), n = fresh[Math.floor(Math.random() * fresh.length)];
    this.lastOf.set(list, n);
    return n;
  }

  knock(at: THREE.Vector3, speed: number) {
    const now = performance.now();
    if (now - this.lastKnock < 45) return;
    this.lastKnock = now;
    // Played a little low: these are bigger blocks than the ones recorded.
    this.play(this.one(KNOCKS), at, 0.22 + 0.9 * Math.min(1, speed / 2.5), rand(0.68, 0.88));
  }
  touch(at: THREE.Vector3) {
    this.play(this.one(TAPS), at, 0.4, rand(0.75, 0.9));
  }
  catch(at: THREE.Vector3) {
    this.play(this.one(TAPS), at, 1.5, rand(0.9, 1));
  }
  /** Home: the heavy one. */
  thunk(at: THREE.Vector3) {
    this.play(this.one(HOME), at, 1.35, rand(0.92, 1.02));
  }
  click(at: THREE.Vector3) {
    this.play(this.one(TAPS), at, 0.7, rand(1.15, 1.3));
  }

  /** Call each frame wood is dragging on wood. */
  scraping(at: THREE.Vector3, speed: number) {
    this.dragTo = Math.min(1.5, 0.12 + speed * 2.6);
    this.dragRate = 0.85 + Math.min(1, speed) * 0.4;
    if (!this.drag) return;
    this.drag.pan.positionX.value = at.x;
    this.drag.pan.positionY.value = at.y;
  }

  squawk(at: THREE.Vector3, level = 1) {
    this.play(this.one(LORIES), at, level, rand(0.96, 1.04), 2.5);
  }
  flutter(at: THREE.Vector3) {
    this.play('wings', at, 1.5, rand(0.95, 1.05), 1.2);
    this.play('wings', at, 0.9, rand(1.05, 1.15), 1.2, 0.4);
  }

  /** Finished: a shell horn, and a wooden slit drum under it. */
  triumph(at: THREE.Vector3) {
    this.play('conch', at, 0.36, 1, 2.5, 0.15);
    [0, 0.3, 0.6, 0.75, 0.9, 1.2, 1.5, 1.8, 1.95, 2.1, 2.4, 2.55, 2.7, 2.85, 3, 3.3, 3.45, 3.6].forEach((t, i) =>
      this.play(i % 3 === 1 ? 'lali2' : 'lali1', at, 0.34 + 0.02 * i, i % 3 === 1 ? 0.8 : 0.72, 2.5, 0.3 + t));
  }

  update(dt: number, head: THREE.Vector3, turn: THREE.Quaternion) {
    const x = this.ctx;
    if (!x) return;
    if (this.drag) {
      const g = this.drag.gain.gain, k = 1 - Math.exp(-dt / 0.03);
      g.value += (this.dragTo - g.value) * k;
      this.drag.source.playbackRate.value += (this.dragRate - this.drag.source.playbackRate.value) * k;
    }
    this.dragTo = 0;
    const l = x.listener, f = new THREE.Vector3(0, 0, -1).applyQuaternion(turn), u = new THREE.Vector3(0, 1, 0).applyQuaternion(turn);
    if (l.positionX) {
      l.positionX.value = head.x, l.positionY.value = head.y, l.positionZ.value = head.z;
      l.forwardX.value = f.x, l.forwardY.value = f.y, l.forwardZ.value = f.z;
      l.upX.value = u.x, l.upY.value = u.y, l.upZ.value = u.z;
    } else {
      l.setPosition(head.x, head.y, head.z);
      l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
    // Now and then another lory, off in the trees.
    if ((this.nextBird -= dt) < 0) {
      this.nextBird = rand(12, 35);
      const a = Math.random() * 7, d = rand(14, 24);
      this.squawk(new THREE.Vector3(Math.sin(a) * d, 5, Math.cos(a) * d), 1.6);
    }
  }
}
