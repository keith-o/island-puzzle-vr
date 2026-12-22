import * as THREE from 'three';

/** Little things in the air: dust when a piece lands home, petals when the last one does. */
interface Mote { at: THREE.Vector3; v: THREE.Vector3; life: number; for: number; size: number; petal: boolean; spin: number; tone: THREE.Color }

const MAX = 220;
const PETALS = [0xfff3dc, 0xf7c948, 0xe2394d, 0xf58fb0, 0xfff3dc].map((c) => new THREE.Color(c));
const DUST = new THREE.Color(0xe5cfa4);

export class Motes {
  readonly mesh: THREE.InstancedMesh;
  private list: Mote[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  constructor() {
    this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, DUST);
  }
  private add(m: Mote) {
    if (this.list.length < MAX) this.list.push(m);
  }
  dust(at: THREE.Vector3, half: number) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * 7, d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
      this.add({ at: at.clone().addScaledVector(d, half * (0.8 + Math.random() * 0.4)), v: d.multiplyScalar(0.12 + Math.random() * 0.2).setZ(0.15 + Math.random() * 0.3), life: 0, for: 0.5 + Math.random() * 0.5, size: 0.003 + Math.random() * 0.005, petal: false, spin: 0, tone: DUST });
    }
  }
  petals() {
    for (let i = 0; i < 170; i++) {
      const a = Math.random() * 7, d = 0.4 + Math.random() * 2.2;
      this.add({ at: new THREE.Vector3(Math.sin(a) * d, 3 + Math.random() * 3.4, Math.cos(a) * d - 0.4), v: new THREE.Vector3(0, -0.45 - Math.random() * 0.35, 0), life: 0, for: 9 + Math.random() * 4, size: 0.012 + Math.random() * 0.012, petal: true, spin: Math.random() * 9, tone: PETALS[i % PETALS.length] });
    }
  }
  update(dt: number) {
    this.list = this.list.filter((p) => (p.life += dt) < p.for);
    this.list.forEach((p, i) => {
      let size = p.size;
      if (p.petal) {
        if (p.at.y > 0.012) {
          p.at.addScaledVector(p.v, dt);
          p.at.x += Math.sin(p.life * 2.1 + p.spin) * 0.3 * dt;
          p.at.z += Math.cos(p.life * 1.7 + p.spin * 2) * 0.3 * dt;
          this.e.set(p.life * 2.3 + p.spin, p.spin, p.life * 1.7);
        } else this.e.set(Math.PI / 2, 0, p.spin);
        size *= Math.min(1, (p.for - p.life) / 1.5);
      } else {
        p.v.multiplyScalar(Math.exp(-dt * 3));
        p.v.y -= 0.35 * dt;
        p.at.addScaledVector(p.v, dt);
        this.e.set(0, 0, 0);
        size *= 1 - p.life / p.for;
      }
      this.m.compose(p.at, this.q.setFromEuler(this.e), new THREE.Vector3(size, p.petal ? size * 0.7 : size, size));
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, p.tone);
    });
    this.mesh.count = this.list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
