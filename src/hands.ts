import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Input, JOINTS, type Hand, type Side } from './input';
import type { Puzzle } from './puzzle';

/**
 * Your hands: the standard WebXR "generic hand" models (public/models/hands, MIT). Tracked bare, each bone simply takes
 * its joint. Holding a controller, the hand sits round its handle and the fingers are curled from the buttons.
 *
 * The models' joints aren't a chain (each sits straight under the root, the way tracked joints come), so a curled finger
 * is worked out here: each joint turned about its knuckle, carrying the rest of the finger with it.
 */
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
const PARTS = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'] as const;
const THUMB = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'] as const;
const CURL = [1.35, 1.55, 0.95]; // radians at each joint, in a full fist
const THUMB_CURL = [0.25, 0.55, 0.6];
const DEPTH = 0.028; // the controller's handle sits this far in from the knuckles, toward the palm
const ALONG = 0.012;

interface Joint {
  bone: THREE.Object3D;
  p: THREE.Vector3;
  q: THREE.Quaternion;
}

const inv = new THREE.Quaternion(), gp = new THREE.Vector3(), gq = new THREE.Quaternion(), gs = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();

class HandModel {
  readonly root = new THREE.Group();
  private holder = new THREE.Group();
  private bones = new Map<string, Joint>();
  private palmDir = new THREE.Vector3();
  private across = new THREE.Vector3();
  private onGrip = new THREE.Matrix4();
  private curl = [0.2, 0.2, 0.2, 0.2, 0.1];
  /** The palm's middle in the holder's frame, on a controller. */
  private palmAt = new THREE.Vector3();

  constructor(scene: THREE.Object3D, readonly side: Side, skin: THREE.Material) {
    scene.traverse((o) => {
      if ((JOINTS as readonly string[]).includes(o.name)) this.bones.set(o.name, { bone: o, p: o.position.clone(), q: o.quaternion.clone() });
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.material = skin;
        m.frustumCulled = false;
        m.castShadow = true;
      }
    });
    const at = (n: string) => this.bones.get(n)!.p;
    const index = at('index-finger-phalanx-proximal'), pinky = at('pinky-finger-phalanx-proximal'), middle = at('middle-finger-phalanx-proximal');
    this.across.copy(pinky).sub(index).normalize();
    const along = at('middle-finger-tip').clone().sub(middle).normalize();
    this.palmDir.crossVectors(along, this.across).normalize();
    if (at('thumb-tip').clone().sub(at('middle-finger-metacarpal')).dot(this.palmDir) < 0) this.palmDir.negate();
    // On the controller: the knuckle line along its handle, the palm against its side.
    const knuckles = index.clone().add(pinky).multiplyScalar(0.5);
    const from = new THREE.Matrix4().makeBasis(this.across, this.palmDir, new THREE.Vector3().crossVectors(this.across, this.palmDir));
    const z = new THREE.Vector3(0, 0, 1), px = new THREE.Vector3(side === 'right' ? -1 : 1, 0, 0);
    const to = new THREE.Matrix4().makeBasis(z, px, new THREE.Vector3().crossVectors(z, px));
    const rot = new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.invert()));
    const grip = knuckles.clone().addScaledVector(this.palmDir, DEPTH).addScaledVector(along, ALONG);
    this.onGrip.compose(grip.applyQuaternion(rot).negate(), rot, one);
    this.palmAt.copy(knuckles).lerp(at('wrist'), 0.35).addScaledVector(this.palmDir, 0.025);
    this.holder.add(scene);
    this.root.add(this.holder);
    this.root.matrixAutoUpdate = false;
    this.holder.matrixAutoUpdate = false;
    this.root.visible = false;
  }

  private set(name: string, p: THREE.Vector3, q: THREE.Quaternion) {
    const { bone } = this.bones.get(name)!;
    bone.position.copy(p);
    bone.quaternion.copy(q);
  }

  /** Pose from the hand's input, and tell the hand where its palm and fingertips are. `rig`: the player's space. */
  pose(hand: Hand, rig: THREE.Matrix4, holding: boolean, dt: number) {
    this.root.visible = hand.connected;
    if (!hand.connected) return;
    if (hand.tracked) {
      this.root.matrix.copy(rig);
      this.holder.matrix.identity();
      for (const name of JOINTS) {
        hand.joints.get(name)!.decompose(gp, gq, gs);
        this.set(name, gp, gq);
      }
      const w = hand.joints.get('wrist')!, k = hand.joints.get('middle-finger-phalanx-proximal')!;
      // A joint's own -Y points out of the palm.
      hand.palm.setFromMatrixPosition(k).lerp(gp.setFromMatrixPosition(w), 0.4);
      hand.palm.addScaledVector(gp.set(0, -1, 0).transformDirection(k), 0.03).applyMatrix4(rig);
      hand.quat.setFromRotationMatrix(m1.multiplyMatrices(rig, w).extractRotation(m1));
    } else {
      m1.compose(hand.gripPos, hand.gripQuat, one);
      this.root.matrix.multiplyMatrices(rig, m1);
      this.holder.matrix.copy(this.onGrip);
      // Round a board as thick as these, the fingers hook rather than close.
      const rest = 0.16, hook = 0.42;
      const g = holding ? hook : Math.max(rest, hand.gripValue), t = holding ? hook : Math.max(rest * 0.6, hand.triggerValue * 0.75);
      this.bend([t, g, g, g, holding ? 0.35 : hand.thumbDown ? 0.9 : Math.max(0.1, hand.gripValue * 0.7)], dt);
      m2.multiplyMatrices(this.root.matrix, this.holder.matrix);
      hand.palm.copy(this.palmAt).applyMatrix4(m2);
      hand.quat.setFromRotationMatrix(m1.extractRotation(this.root.matrix));
    }
    m2.multiplyMatrices(this.root.matrix, this.holder.matrix);
    hand.probes[0].copy(hand.palm);
    ['index', 'middle', 'thumb'].forEach((f, i) => {
      const { bone } = this.bones.get(f === 'thumb' ? 'thumb-tip' : `${f}-finger-tip`)!;
      hand.probes[i + 1].copy(bone.position).applyMatrix4(m2);
    });
  }

  private bend(target: number[], dt: number) {
    const k = 1 - Math.exp(-dt / 0.05);
    target.forEach((t, i) => (this.curl[i] += (t - this.curl[i]) * k));
    FINGERS.forEach((f, i) => this.curlChain(PARTS.map((p) => `${f}-finger-${p}`), CURL.map((c) => c * this.curl[i]), 1, this.palmDir));
    this.curlChain(THUMB, THUMB_CURL.map((c) => c * this.curl[4]), 0, this.palmDir);
  }

  /** Every joint of a finger folds about one axis, set from the open finger, toward the palm. */
  private curlChain(names: readonly string[], angles: number[], first: number, toward: THREE.Vector3) {
    const P = names.map((n) => this.bones.get(n)!.p.clone()), Q = names.map((n) => this.bones.get(n)!.q.clone());
    const axis = P[first + 1].clone().sub(P[first]).normalize().cross(toward).normalize();
    angles.forEach((a, n) => {
      const j0 = first + n;
      if (j0 >= names.length - 1) return;
      const r = inv.setFromAxisAngle(axis, a);
      for (let j = j0; j < P.length; j++) {
        if (j > j0) P[j].sub(P[j0]).applyQuaternion(r).add(P[j0]);
        Q[j].premultiply(r);
      }
    });
    names.forEach((n, i) => this.set(n, P[i], Q[i]));
  }

  /** Holding a piece, the hand is drawn on the piece, exactly where it took hold. */
  stick(hand: Hand, puzzle: Puzzle) {
    if (!this.root.visible || !puzzle.gripPose(hand, gp, gq)) return;
    // Move the whole model by what takes the real hand to the gripping one.
    m1.compose(hand.palm, hand.quat, one).invert();
    m2.compose(gp, gq, one).multiply(m1);
    this.root.matrix.premultiply(m2);
  }
}

export class Hands {
  private models: Partial<Record<Side, HandModel>> = {};

  constructor(private scene: THREE.Scene, private input: Input, private rig: THREE.Object3D) {}

  async load() {
    const loader = new GLTFLoader();
    const skin = new THREE.MeshStandardMaterial({ color: 0xc08a66, roughness: 0.8, metalness: 0 });
    await Promise.all((['left', 'right'] as const).map(async (side) => {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/hands/${side}.glb`);
      const m = new HandModel(gltf.scene, side, skin);
      this.models[side] = m;
      this.scene.add(m.root);
    }));
  }

  /** Before the puzzle moves: hands posed from input, palms and fingertips worked out. */
  read(puzzle: Puzzle, dt: number) {
    for (const h of this.input.hands) this.models[h.side]?.pose(h, this.rig.matrixWorld, !!puzzle.heldBy(h), dt);
  }
  /** After it: hands that hold a piece go where the piece is. */
  follow(puzzle: Puzzle) {
    for (const h of this.input.hands) this.models[h.side]?.stick(h, puzzle);
  }
}
