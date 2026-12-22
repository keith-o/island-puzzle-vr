import * as THREE from 'three';
import type { GrabHand } from './puzzle';

export type Side = 'left' | 'right';
export const JOINTS = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  ...['index', 'middle', 'ring', 'pinky'].flatMap((f) =>
    ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((p) => `${f}-finger-${p}`),
  ),
] as const;

/**
 * One hand, whether it's holding a controller or tracked bare. `grab` is the grip or the trigger on a controller; bare,
 * it's closing the hand (or a pinch). The drawn hand (hands.ts) fills in the palm and fingertips, so what you see
 * touch a piece is what touches it.
 */
export class Hand implements GrabHand {
  connected = false;
  tracked = false;
  readonly palm = new THREE.Vector3(0, -10, 0);
  readonly quat = new THREE.Quaternion();
  readonly probes = Array.from({ length: 4 }, () => new THREE.Vector3(0, -10, 0));
  grab = false;
  grabDown = false;
  /** Pointing and pressing, for the boards: the ray, and trigger or pinch. */
  readonly rayFrom = new THREE.Vector3();
  readonly rayDir = new THREE.Vector3(0, 0, -1);
  press = false;
  pressDown = false;
  /** 0..1, for the drawn fingers. */
  triggerValue = 0;
  gripValue = 0;
  thumbDown = false;
  readonly stick = new THREE.Vector2();
  /** The controller's grip, in the rig; or the tracked joints, in the rig. */
  readonly gripPos = new THREE.Vector3();
  readonly gripQuat = new THREE.Quaternion();
  readonly joints = new Map<string, THREE.Matrix4>();
  source: XRInputSource | null = null;

  constructor(readonly side: Side) {
    for (const j of JOINTS) this.joints.set(j, new THREE.Matrix4());
  }

  setButtons(grab: boolean, press: boolean) {
    this.grabDown = grab && !this.grab;
    this.pressDown = press && !this.press;
    this.grab = grab;
    this.press = press;
  }

  pulse(strength: number, ms: number) {
    const gp = this.source?.gamepad as any;
    if (!gp || this.tracked) return;
    const k = Math.min(1, Math.max(0, strength));
    try {
      const act = gp.hapticActuators?.[0];
      if (act?.pulse) void act.pulse(k, ms);
      else void gp.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k });
    } catch {
      /* no rumble is fine */
    }
  }
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();

export class Input {
  readonly left = new Hand('left');
  readonly right = new Hand('right');
  readonly hands = [this.left, this.right];

  constructor(private renderer: THREE.WebGLRenderer, private rig: THREE.Object3D) {}

  /**
   * Read both hands straight from the XR frame. (Going by handedness each frame, not by controller slot: a Quest can
   * swap slots, or trade controllers for bare hands, in the middle of a session.)
   */
  update() {
    const session = this.renderer.xr.getSession();
    const frame = this.renderer.xr.getFrame();
    const space = this.renderer.xr.getReferenceSpace();
    const seen = new Set<Hand>();
    if (session && frame && space) {
      for (const source of session.inputSources) {
        if (source.handedness === 'none') continue;
        const hand = source.handedness === 'left' ? this.left : this.right;
        if (seen.has(hand)) continue;
        if (source.hand ? this.readBare(hand, source, frame, space) : this.readController(hand, source, frame, space)) {
          const ray = frame.getPose(source.targetRaySpace, space);
          if (ray) {
            hand.rayFrom.copy(ray.transform.position as any).applyMatrix4(this.rig.matrixWorld);
            hand.rayDir.set(0, 0, -1).applyQuaternion(ray.transform.orientation as any).transformDirection(this.rig.matrixWorld);
          }
          hand.source = source;
          seen.add(hand);
        }
      }
    }
    for (const h of this.hands) {
      h.connected = seen.has(h);
      if (!h.connected) h.setButtons(false, false), h.stick.set(0, 0);
    }
  }

  private readController(hand: Hand, source: XRInputSource, frame: XRFrame, space: XRReferenceSpace) {
    const pose = source.gripSpace && frame.getPose(source.gripSpace, space);
    if (!pose) return false;
    hand.tracked = false;
    hand.gripPos.copy(pose.transform.position as any);
    hand.gripQuat.copy(pose.transform.orientation as any);
    const gp = source.gamepad;
    const value = (i: number) => gp?.buttons[i]?.value ?? 0;
    hand.triggerValue = value(0);
    hand.gripValue = value(1);
    hand.thumbDown = [3, 4, 5].some((i) => gp?.buttons[i]?.touched || gp?.buttons[i]?.pressed);
    hand.stick.set(gp?.axes[2] ?? 0, gp?.axes[3] ?? 0);
    // Squeezed past a third it holds; it has to come most of the way off to let go.
    const squeeze = Math.max(hand.triggerValue, hand.gripValue);
    hand.setButtons(squeeze > (hand.grab ? 0.15 : 0.35), hand.triggerValue > (hand.press ? 0.2 : 0.5));
    return true;
  }

  private readBare(hand: Hand, source: XRInputSource, frame: XRFrame, space: XRReferenceSpace) {
    if (!frame.getJointPose) return false;
    for (const name of JOINTS) {
      const joint = source.hand!.get(name as XRHandJoint);
      const pose = joint && frame.getJointPose(joint, space);
      if (!pose) return false;
      hand.joints.get(name)!.fromArray(pose.transform.matrix);
    }
    hand.tracked = true;
    const at = (n: string, v: THREE.Vector3) => v.setFromMatrixPosition(hand.joints.get(n)!);
    const pinch = at('thumb-tip', a).distanceTo(at('index-finger-tip', b));
    // How closed the hand is: fingertips' distance from the wrist, against the hand's own size. About 1.8 flat open,
    // 1.3 round a thick board, under 1 in a fist.
    const wrist = at('wrist', a);
    const size = at('middle-finger-phalanx-proximal', b).distanceTo(wrist) || 0.09;
    let reach = 0;
    for (const f of ['middle', 'ring', 'pinky']) reach += at(`${f}-finger-tip`, c).distanceTo(wrist) / size / 3;
    const closed = reach < (hand.grab ? 1.5 : 1.3) || pinch < (hand.grab ? 0.045 : 0.022);
    hand.setButtons(closed, pinch < (hand.press ? 0.032 : 0.018));
    hand.stick.set(0, 0);
    return true;
  }
}
