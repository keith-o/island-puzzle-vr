import * as THREE from 'three';
import { Sound } from './audio';
import { Notice, Results, type BoardState } from './boards';
import { RunClock, formatTime } from './clock';
import { Motes } from './effects';
import { Hands } from './hands';
import { Input } from './input';
import { openStore, placeOf } from './leaderboard';
import { PieceView } from './pieces';
import { Puzzle, initPhysics } from './puzzle';
import { DECK, FRAME, PUZZLE, TABLE } from './tuning';
import { Turner } from './turner';
import { makeWood } from './wood';
import { wind } from './world/geo';
import { makeLand } from './world/land';
import { NOTICE, TIMER_POST, makePlatform } from './world/platform';
import { HAZE, SUN, makeSky } from './world/sky';
import { Wildlife } from './world/wildlife';

const params = new URLSearchParams(location.search);
if (import.meta.env.DEV && params.has('emulate')) {
  // A pretend Quest 3, for trying the real WebXR path without a headset (tools/play.js drives it).
  const { XRDevice, metaQuest3 } = await import('iwer');
  const device = new XRDevice(metaQuest3);
  device.installRuntime({ forceInstall: true });
  (window as any).__xr = device;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(0.7);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(HAZE, 25, 460);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.03, 1000);
rig.add(camera);
scene.add(rig);

const sky = makeSky(renderer);
scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer);
const skyOnly = new THREE.Scene();
skyOnly.add(sky.clone());
const env = pmrem.fromScene(skyOnly, 0, 0.1, 1000).texture;

scene.add(new THREE.HemisphereLight(0xcfe6f5, 0x8a7d52, 1.75));
const sun = new THREE.DirectionalLight(0xffe2b4, 3.1);
sun.position.copy(SUN).multiplyScalar(12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 2, far: 24 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.012;
scene.add(sun, sun.target);

const wood = makeWood();
await initPhysics();
const platform = makePlatform(wood);
const { land, grass } = makeLand();
scene.add(platform.group, land);

const sound = new Sound();
const wildlife = new Wildlife({ squawk: (at) => sound.squawk(at), flutter: (at) => sound.flutter(at) });
scene.add(wildlife.group);

const eye = new THREE.Vector3(0, 1.6, 0), gaze = new THREE.Quaternion();
const turner = new Turner(env);
turner.root.position.copy(TIMER_POST);
turner.root.rotation.y = Math.atan2(-TIMER_POST.x, 0.15 - TIMER_POST.z);
scene.add(turner.root);

const motes = new Motes();
scene.add(motes.mesh);

// --- the game --------------------------------------------------------------------------------------------------------

const clock = new RunClock();
const input = new Input(renderer, rig);
const hands = new Hands(scene, input, rig);
let finishedFor = -1; // seconds since the last piece went in; -1 while there's a puzzle to do
let tumbling = 0; // seconds until the pieces may be touched

const buzz = (k: number, ms: number, p: { holds: { hand: unknown }[]; pos: THREE.Vector3 }) => {
  for (const h of input.hands) if (p.holds.some((x) => x.hand === h) || h.palm.distanceTo(p.pos) < 0.3) h.pulse(k, ms);
};
const puzzle = new Puzzle({
  touch(hand, p) {
    clock.start();
    input[hand.side].pulse(0.18, 12);
    sound.touch(hand.palm);
    void p;
  },
  grab: (hand) => input[hand.side].pulse(0.45, 28),
  catch(p) {
    buzz(0.55, 30, p);
    sound.catch(p.pos);
  },
  slide(p, speed) {
    buzz(Math.min(0.45, 0.08 + speed * 0.7), 20, p);
    sound.scraping(p.pos, speed);
  },
  seat(p) {
    buzz(1, 90, p);
    sound.thunk(p.pos);
    motes.dust(new THREE.Vector3(p.pos.x, p.pos.y, FRAME.front + 0.01), PUZZLE.cell / 2);
  },
  knock(p, speed) {
    sound.knock(p.pos, speed);
    if (p.state === 'held') buzz(Math.min(0.6, speed * 0.3), 18, p);
  },
  complete() {
    clock.stop();
    finishedFor = 0;
    sound.triumph(new THREE.Vector3(0, 1.6, -1.6));
    motes.petals();
    wildlife.startle();
    void fetchBoard();
  },
});
puzzle.settle();
const pieces = new PieceView(puzzle, wood);
scene.add(pieces.group);

// --- the boards ------------------------------------------------------------------------------------------------------

const store = openStore();
let board: BoardState = { scores: [], shared: store.shared, status: 'loading' };
const notice = new Notice(NOTICE.w, NOTICE.h);
notice.mesh.position.copy(NOTICE.at);
notice.mesh.rotation.y = NOTICE.yaw;
scene.add(notice.mesh);

const remembered = 'island-puzzle:name';
const results = new Results(scene, {
  async save(name) {
    await store.add({ name, ms: clock.ms });
    localStorage.setItem(remembered, name);
    await fetchBoard();
  },
  again() {
    results.hide();
    finishedFor = -1;
    tumbling = 1.5;
    clock.reset();
    puzzle.scatter();
  },
  click: (at) => sound.click(at),
});

async function fetchBoard() {
  try {
    board = { scores: await store.list(), shared: store.shared, status: 'ready' };
  } catch (e) {
    console.warn('Leaderboard:', e);
    board = { ...board, status: 'failed' };
  }
  notice.draw(board);
  results.setBoard(board, placeOf(clock.ms, board.scores));
  drawPage();
}

function drawPage() {
  const list = document.getElementById('times')!;
  list.replaceChildren(
    ...board.scores.slice(0, 10).map((s) => {
      const li = document.createElement('li'), t = document.createElement('span');
      li.textContent = s.name;
      t.textContent = formatTime(s.ms);
      li.append(t);
      return li;
    }),
  );
  document.getElementById('note')!.textContent =
    board.status === 'failed' ? 'Couldn’t reach the leaderboard.' : !board.scores.length ? 'No times yet. Set the first one.' : board.shared ? '' : 'Kept on this device only.';
}
notice.draw(board);
void fetchBoard();

// --- getting about ---------------------------------------------------------------------------------------------------

let snapped = false, settledIn = 0;
/** Left stick walks (never through the tables or off the deck), right stick turns in steps. */
function locomotion(dt: number) {
  const s = input.left.stick;
  if (Math.hypot(s.x, s.y) > 0.18) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gaze).setY(0).normalize(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const step = fwd.multiplyScalar(-s.y).addScaledVector(right, s.x).multiplyScalar(1.3 * dt);
    const free = (x: number, z: number) => Math.abs(x) < DECK.x - 0.25 && z < DECK.front - 0.25 && z > FRAME.front + 0.3 && !(Math.abs(x) > TABLE.inner - 0.1 && Math.abs(z - TABLE.z) < TABLE.length / 2 + 0.12);
    if (free(eye.x + step.x, eye.z) || !free(eye.x, eye.z)) rig.position.x += step.x;
    if (free(eye.x, eye.z + step.z) || !free(eye.x, eye.z)) rig.position.z += step.z;
  }
  const t = input.right.stick.x;
  if (Math.abs(t) < 0.4) snapped = false;
  else if (!snapped && Math.abs(t) > 0.7) {
    snapped = true;
    const a = -Math.sign(t) * (Math.PI / 6);
    rig.position.sub(eye).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(eye);
    rig.position.y = lift;
    rig.rotation.y += a;
  }
  rig.updateMatrixWorld(true);
}

/** Sitting down (or small), you're raised so the top row is in reach, and dropped pieces come back up to you. */
let lift = 0;
function fitToPlayer(dt: number) {
  if (settledIn < 0) return;
  settledIn += dt;
  if (settledIn < 1 || eye.y < 0.4) return;
  settledIn = -1;
  if (eye.y < 1.25) {
    lift = 1.45 - eye.y;
    puzzle.returnFromDeck = true;
  }
  rig.position.y = lift;
}

const enter = document.getElementById('enter') as HTMLButtonElement;
const say = (t: string) => (enter.textContent = t);
async function readyButton() {
  if (!navigator.xr || !(await navigator.xr.isSessionSupported('immersive-vr').catch(() => false))) {
    say('Open this page in a VR headset to play');
    return;
  }
  say('Enter VR');
  enter.disabled = false;
  enter.onclick = async () => {
    sound.resume();
    const live = renderer.xr.getSession();
    if (live) return void live.end();
    try {
      await renderer.xr.setSession((await navigator.xr!.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking'] })) as any);
    } catch (e) {
      console.warn(e);
      say('Couldn’t start VR. Try again');
    }
  };
}
const look = { yaw: 0.0, pitch: -0.12 };
renderer.xr.addEventListener('sessionstart', () => {
  document.body.classList.add('playing');
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  lift = 0;
  settledIn = 0;
  pace.settling = 4;
  puzzle.returnFromDeck = false;
  say('Leave VR');
});
renderer.xr.addEventListener('sessionend', () => {
  document.body.classList.remove('playing');
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  say('Enter VR');
});

// On a computer or phone: drag to look round.
addEventListener('pointermove', (e) => {
  if (!e.buttons || renderer.xr.isPresenting || (e.target as Element).tagName !== 'CANVAS') return;
  look.yaw += e.movementX * 0.0032;
  look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch + e.movementY * 0.0032));
});
addEventListener('pointerdown', () => sound.resume());
addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// --- every frame -----------------------------------------------------------------------------------------------------

let last = performance.now(), frames = 0, frozen: { eye: THREE.Vector3; at: THREE.Vector3 } | null = null;
let stirred = true;

/** If the headset can't keep up, thin the grass and redraw shadows less often, a step at a time. Nothing in the game changes. */
const pace = { time: 0, frames: 0, step: 0, settling: 4 };
const fullGrass = grass.count;
function keepUp(dt: number) {
  if ((pace.settling -= dt) > 0) return; // The first seconds of a session are always rough.
  pace.time += dt;
  pace.frames++;
  if (pace.time < 3) return;
  const fps = pace.frames / pace.time;
  if (fps < 64 && pace.step < 3) {
    pace.step++;
    grass.count = Math.round(fullGrass * [1, 0.6, 0.35, 0.15][pace.step]);
    console.info(`${fps.toFixed(0)} frames a second: easing off, step ${pace.step}`);
  }
  pace.time = pace.frames = 0;
}

function frame(now: number) {
  const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000));
  last = now;
  frames++;
  wind.value += dt;

  if (renderer.xr.isPresenting) {
    const pose = renderer.xr.getFrame()?.getViewerPose(renderer.xr.getReferenceSpace()!);
    if (pose) {
      eye.copy(pose.transform.position as any).applyMatrix4(rig.matrixWorld);
      gaze.copy(rig.quaternion).multiply(new THREE.Quaternion().copy(pose.transform.orientation as any));
    }
    fitToPlayer(dt);
  } else {
    camera.position.set(0.06, 1.62, 1.05);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    if (frozen) camera.position.copy(frozen.eye), camera.lookAt(frozen.at);
    camera.getWorldPosition(eye);
    camera.getWorldQuaternion(gaze);
  }
  input.update();
  if (renderer.xr.isPresenting) locomotion(dt), keepUp(dt);

  tumbling = Math.max(0, tumbling - dt);
  puzzle.live = tumbling === 0 && finishedFor < 0;
  hands.read(puzzle, dt);
  puzzle.update(dt, input.hands);
  hands.follow(puzzle);
  stirred = pieces.update() || stirred;

  if (finishedFor >= 0) {
    const was = finishedFor;
    finishedFor += dt;
    platform.flare.value = 1 + 1.3 * Math.exp(-finishedFor / 2.5) * Math.min(1, finishedFor * 6);
    // First the finished picture, then the board.
    if (was < 3.2 && finishedFor >= 3.2) {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(gaze);
      results.show(clock.ms, placeOf(clock.ms, board.scores), localStorage.getItem(remembered) ?? '', board, eye, Math.atan2(-fwd.x, -fwd.z));
    }
  } else platform.flare.value = 1;

  turner.update(clock.ms, clock.running, dt);
  results.update(dt, input.hands);
  wildlife.update(dt, eye, eye);
  motes.update(dt);
  sound.update(dt, eye, gaze);
  sky.position.set(eye.x, 0, eye.z);

  // Shadows are redrawn when something under the sun has moved, and otherwise only every other frame, for hands and birds.
  if ((stirred && pace.step < 2) || frames % (2 + pace.step) === 0) renderer.shadowMap.needsUpdate = true;
  stirred = false;
  renderer.render(scene, camera);
}

await hands.load();
await readyButton();
renderer.setAnimationLoop(frame);
requestAnimationFrame(() => requestAnimationFrame(() => {
  document.body.classList.add('loaded');
  (window as any).__ready = true;
}));

// For the console and tools/shot.mjs.
(window as any).__game = {
  THREE, renderer, scene, puzzle, clock, input, results, wildlife, sound, rig, camera, turner,
  look: (e: number[], a: number[]) => (frozen = { eye: new THREE.Vector3(...e), at: new THREE.Vector3(...a) }),
  /** Put every piece but `left` home at once. */
  fill(left = 0) {
    for (const p of puzzle.pieces.slice(0, puzzle.pieces.length - left)) if (p.state !== 'seated') (puzzle as any).seat(p);
  },
};
