// Plays a whole game in the emulated headset, through real WebXR input: run it with
//   node tools/shot.mjs "/?emulate&puzzle=1" out.png tools/play.js
// MODE is 'controller' or 'hand' (set window.__mode first to change it); pictures go to window.__shots.
const g = __game, xr = __xr, { THREE } = g, dir = window.__shots ?? '/tmp', mode = window.__mode ?? 'controller';
const V = (...a) => new THREE.Vector3(...a), Q = () => new THREE.Quaternion();
const tick = (n = 1) => new Promise((r) => { const f = () => (n-- > 0 ? setTimeout(f, 12) : r()); f(); });
const log = [];
document.getElementById('enter').click();
for (let i = 0; i < 100 && !g.renderer.xr.isPresenting; i++) await tick(5);
if (!g.renderer.xr.isPresenting) return 'no session';
xr.position.set(0, 1.62, 0.1);
xr.primaryInputMode = mode;
const dev = (s) => (mode === 'hand' ? xr.hands : xr.controllers)[s];
const put = (s, p, q) => { dev(s).position.set(p.x, p.y, p.z); if (q) dev(s).quaternion.set(q.x, q.y, q.z, q.w); };
const squeeze = (s, on) => (mode === 'hand' ? xr.hands[s].updatePinchValue(on ? 1 : 0) : xr.controllers[s].updateButtonValue('squeeze', on ? 1 : 0));
put('right', V(0.25, 1.1, -0.2), Q());
put('left', V(-0.25, 1.1, -0.2), Q());
await tick(20);
const R = g.input.right;
log.push(`presenting; hands connected ${g.input.left.connected} ${R.connected}, tracked ${R.tracked}, clock ${g.clock.ms}`);
await shot(`${dir}/${mode}-1-start.png`);

/** Move the right hand so its palm goes to `p`, turned to `q`, over n steps. */
const pose = () => { const d = dev('right'); return { p: V(d.position.x, d.position.y, d.position.z), q: Q().set(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w) }; };
const go = async (p, q, n) => {
  const a = pose();
  for (let i = 1; i <= n; i++) { put('right', a.p.clone().lerp(p, i / n), a.q.clone().slerp(q, i / n)); await tick(); }
};
/** The device pose that puts the piece at (p, q), given how it's being held now. */
const holding = (piece, p, q) => {
  const h = piece.holds.find((x) => x.hand === R), d = pose();
  if (!h) { fumbles++; return d; } // Torn loose on the way: carry on, and the next try picks it up again.
  const palmLocal = R.palm.clone().sub(d.p).applyQuaternion(d.q.clone().invert());
  const turnLocal = d.q.clone().invert().multiply(R.quat);
  const hq = q.clone().multiply(h.turn), dq = hq.clone().multiply(turnLocal.clone().invert());
  return { p: p.clone().add(h.at.clone().applyQuaternion(q)).sub(palmLocal.clone().applyQuaternion(dq)), q: dq };
};
let fumbles = 0;
const lost = [];
const drop0 = g.puzzle.letGo.bind(g.puzzle);
g.puzzle.letGo = (p, h) => {
  if (h.hand.grab && h.hand.connected) lost.push(`${p.cut.index}:${p.state} hand ${h.hand.palm.toArray().map((x) => x.toFixed(2))} piece ${p.pos.toArray().map((x) => x.toFixed(2))}`);
  drop0(p, h);
};
const place = async (piece, pics) => {
  for (let tries = 0; tries < 5 && piece.state !== 'seated'; tries++) {
    // Reach over it, down to it, and take hold.
    const q = Q().setFromEuler(new THREE.Euler(-0.9, 0, 0));
    put('right', piece.pos.clone().add(V(0, 0.4, 0.1)), q);
    await tick(4);
    for (let i = 0; i < 3; i++) { const d = pose(); put('right', d.p.add(piece.pos.clone().add(V(0, 0.07, 0.02)).sub(R.palm)), q); await tick(4); }
    squeeze('right', true);
    await tick(5);
    const got = g.puzzle.heldBy(R);
    if (got !== piece) {
      // Something was lying on top: put it down on the deck behind and try again.
      if (got) { const t = holding(got, V((tries % 2 ? 0.3 : -0.3), 0.5, 1.0), Q()); await go(pose().p.add(V(0, 0.4, 0)), pose().q, 8); await go(t.p, t.q, 14); }
      squeeze('right', false);
      await tick(8);
      continue;
    }
    if (pics) await shot(`${dir}/${mode}-2-grab.png`);
    let t = holding(piece, V(piece.pos.x * 0.6, 1.35, -0.35), Q());
    await go(t.p, t.q, 22);
    await tick(8);
    if (pics) await shot(`${dir}/${mode}-3-carry.png`);
    const slot = g.puzzle.slotAt(piece, 0, V());
    t = holding(piece, slot.clone().add(V(0.012, -0.01, 0.16)), Q().setFromEuler(new THREE.Euler(0.05, -0.06, 0.05)));
    await go(t.p, t.q, 18);
    await tick(10);
    t = holding(piece, slot.clone().add(V(0.012, -0.01, -0.05)), Q());
    await go(t.p, t.q, 14);
    await tick(4);
    if (pics) { log.push(`part way: ${piece.state} depth ${piece.depth.toFixed(3)}`); await shot(`${dir}/${mode}-4-slide.png`); }
    const d = pose();
    await go(d.p.add(V(0, 0, -0.09)), d.q, 10);
    await tick(6);
    squeeze('right', false);
    await tick(4);
  }
  return piece.state === 'seated';
};
const count = window.__count ?? g.puzzle.pieces.length;
let placed = 0;
if (window.__left) g.fill(window.__left);
// In an order that always has something to hang the next one on.
const todo = new Set(g.puzzle.pieces.filter((p) => p.state !== 'seated'));
while (todo.size && placed < count) {
  const piece = [...todo].find((p) => p.cut.grounded || p.cut.neighbors.some((n) => g.puzzle.pieces[n].state === 'seated')) ?? [...todo][0];
  todo.delete(piece);
  // Go and stand by it if it's out of reach from the middle, as anyone would.
  const near = (x, z) => { xr.position.set(x, 1.62, z); };
  near(Math.sign(piece.pos.x) * Math.min(0.5, Math.abs(piece.pos.x)), Math.max(-0.3, Math.min(1.2, piece.pos.z)));
  if (await place(piece, placed === 1)) placed++;
  else log.push(`piece ${piece.cut.index} left ${piece.state}`);
}
log.push(`on the deck: ${g.puzzle.pieces.filter((p) => p.state === 'loose' && p.pos.y < 0.5).map((p) => p.cut.index)}`);
log.push(`placed ${placed}, fumbles ${fumbles}, seated ${g.puzzle.seated}, clock ${(g.clock.ms / 1000).toFixed(2)} s, running ${g.clock.running}`);
if (lost.length) log.push(`torn loose: ${lost.join(' | ')}`);
if (count < g.puzzle.pieces.length || window.__buildOnly) return log.join('\n');
put('right', V(0.3, 1.1, -0.1), Q());
await tick(60);
await shot(`${dir}/${mode}-5-done.png`);
for (let i = 0; i < 80 && !g.results.open; i++) await tick(5);
await tick(60);
await shot(`${dir}/${mode}-6-results.png`);

// Press buttons as a player would: point at them and pull the trigger (or pinch); and once by poking.
const press = async (label, poke) => {
  const b = g.results.buttons.find((x) => x.label === label);
  if (!b) return log.push(`no button ${label}`);
  const root = g.results.root, at = V(((b.x + b.w / 2) / 1280 - 0.5) * 0.86, (0.5 - (b.y + b.h / 2) / 1000) * 0.671875, 0).applyMatrix4(root.matrixWorld);
  const n = V(0, 0, 1).transformDirection(root.matrixWorld);
  if (poke) {
    const q = Q().setFromEuler(new THREE.Euler(0.2, 0, 0));
    for (const out of [0.12, 0.05, -0.012, 0.12]) {
      for (let i = 0; i < 3; i++) { const d = pose(); put('right', d.p.add(at.clone().addScaledVector(n, out).sub(R.probes[1])), q); await tick(3); }
    }
    return;
  }
  const from = at.clone().addScaledVector(n, 0.34).add(V(0.06, -0.12, 0));
  // Turn the hand until its ray meets the button.
  put('right', from, Q());
  await tick(3);
  for (let i = 0; i < 6; i++) {
    const d = pose(), fix = Q().setFromUnitVectors(R.rayDir.clone(), at.clone().sub(R.rayFrom).normalize());
    put('right', d.p, fix.multiply(d.q));
    await tick(3);
  }
  if (label === 'Add my name') await shot(`${dir}/${mode}-7-point.png`);
  if (mode === 'hand') xr.hands.right.updatePinchValue(1); else xr.controllers.right.updateButtonValue('trigger', 1);
  await tick(5);
  if (mode === 'hand') xr.hands.right.updatePinchValue(0); else xr.controllers.right.updateButtonValue('trigger', 0);
  await tick(5);
};
await press('Add my name');
const poking = mode === 'controller';
for (const ch of ['K', 'E', 'I']) await press(ch, poking);
log.push(`typed "${g.results.name}"`);
await shot(`${dir}/${mode}-8-keys.png`);
await press('Save');
await tick(30);
await shot(`${dir}/${mode}-9-saved.png`);
log.push(`saved: ${JSON.stringify(g.results.board.scores)}`);
if (window.__next) {
  await press('Next puzzle');
  await tick(200);
  log.push(`next: ${g.level.id}, ${g.puzzle.pieces.length} pieces, seated ${g.puzzle.seated}, clock ${g.clock.ms}, times ${JSON.stringify(g.notice.board.scores)}, standing ${xr.position.x.toFixed(2)} ${xr.position.z.toFixed(2)}`);
  await shot(`${dir}/${mode}-10-next.png`);
  return log.join('\n');
}
await press('Play again');
await tick(170);
log.push(`again: seated ${g.puzzle.seated}, clock ${g.clock.ms}, board open ${g.results.open}, lost ${g.puzzle.pieces.filter((p) => p.pos.y < 0.7).length}`);
await shot(`${dir}/${mode}-10-again.png`);
return log.join('\n');
