import * as THREE from 'three';

const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.75 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.95 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd4d8, roughness: 0.22, metalness: 1 });
const glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1a20, roughness: 0.06, metalness: 0.2, clearcoat: 1 });
const lampF = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cf, emissiveIntensity: 1.6 });
const lampR = new THREE.MeshStandardMaterial({ color: 0x7a0c0c, emissive: 0xff1c10, emissiveIntensity: 0.7 });
const seat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.8 });

// Extrusão do perfil lateral, com a frente apontando para +Z.
function extrude(shape, width, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 14,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}
// Estreita a peça conforme sobe, para o carro não parecer uma caixa.
function taper(g, y0, amount) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, p.getY(i) - y0) * amount;
    p.setX(i, p.getX(i) * (1 - k));
  }
  g.computeVertexNormals();
  return g;
}
const polygon = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));

export function buildCar(spec, color = spec.color) {
  const group = new THREE.Group();
  const shell = new THREE.Group();
  group.add(shell);
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const add = (g, m, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    shell.add(mesh);
    return mesh;
  };
  const box = (w, hh, d, m, x, y, z) => add(new THREE.BoxGeometry(w, hh, d), m, x, y, z);

  const W = spec.width, R = spec.wheel;
  const zR = spec.axleRear, zF = spec.axleRear + spec.wheelbase;
  const arch = R + 0.07;
  const b = spec.body;
  const yb = Math.min(b[0][1], b.at(-1)[1]);
  const s = new THREE.Shape();
  s.moveTo(b[0][0], b[0][1]);
  for (const z of [zR, zF]) {
    const dy = yb - R, half = Math.sqrt(Math.max(0.01, arch * arch - dy * dy));
    const a = Math.atan2(dy, half);
    s.lineTo(z - half, yb);
    s.absarc(z, R, arch, Math.PI - a, a, true);
  }
  for (let i = b.length - 1; i > 0; i--) s.lineTo(b[i][0], b[i][1]);
  add(taper(extrude(s, W, 0.07), 0.62, 0.16), paint);

  const rear = b[1][0], front = b.at(-2)[0], hood = b.at(-2)[1], tail = b[2][1];
  box(W * 0.8, 0.2, spec.wheelbase - arch * 2, dark, 0, yb - 0.02, (zR + zF) / 2);
  box(W * 0.55, R, spec.wheelbase + 0.4, dark, 0, R + 0.08, (zR + zF) / 2);
  // Para-choques, faróis e lanternas
  box(W * 0.94, 0.16, 0.16, dark, 0, yb + 0.02, front);
  box(W * 0.94, 0.16, 0.16, dark, 0, yb + 0.04, rear);
  box(W * 0.42, 0.11, 0.1, dark, 0, hood - 0.08, front + 0.03);
  for (const x of [-1, 1]) {
    if (spec.cage) {
      const l = add(new THREE.CylinderGeometry(0.12, 0.09, 0.14, 18), lampF, x * W * 0.3, hood + 0.1, front - 0.02);
      l.rotation.x = Math.PI / 2;
    } else box(W * 0.2, 0.1, 0.12, lampF, x * W * 0.35, hood - 0.04, front - 0.02);
    box(W * 0.2, 0.09, 0.08, lampR, x * W * 0.35, Math.min(tail, 0.95) - 0.14, rear + 0.0);
    if (!spec.cage) {
      const mz = spec.cabin.at(-1)[0] - 0.3;
      box(0.18, 0.12, 0.09, paint, x * (W / 2 + 0.06), spec.cabin[0][1] + 0.12, mz);
    }
    const ex = add(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), chrome, x * W * 0.24, yb - 0.04, rear);
    ex.rotation.x = Math.PI / 2;
  }

  if (spec.cabin) {
    const c = spec.cabin, y0 = c[0][1];
    const cw = W * 0.86;
    add(taper(extrude(polygon(c), cw, 0.03), y0, 0.4), glass);
    // Teto e colunas na cor da carroceria
    const [r0, r1, r2, r3] = c;
    const roof = polygon([[r1[0] - 0.06, r1[1] - 0.02], [r1[0], r1[1] + 0.035], [r2[0], r2[1] + 0.035], [r2[0] + 0.1, r2[1] - 0.03]]);
    add(taper(extrude(roof, cw + 0.03, 0.02), y0, 0.4), paint);
    const pillar = (p, q, w) => {
      for (const side of [-1, 1]) {
        const k = (y) => (cw / 2 + 0.005) * (1 - (y - y0) * 0.4);
        const A = new THREE.Vector3(side * k(p[1]), p[1], p[0]);
        const B = new THREE.Vector3(side * k(q[1]), q[1], q[0]);
        const m = add(new THREE.BoxGeometry(0.05, A.distanceTo(B), w), paint);
        m.position.copy(A).lerp(B, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      }
    };
    pillar(r0, r1, 0.16);
    pillar(r3, r2, 0.08);
    const mid = (r1[0] + r2[0]) / 2 - 0.05;
    pillar([mid, y0], [mid, r2[1]], 0.09);
  }
  if (spec.spoiler) {
    box(W * 0.84, 0.04, 0.26, paint, 0, tail + 0.17, rear + 0.2);
    for (const x of [-0.5, 0.5]) box(0.05, 0.17, 0.12, dark, x, tail + 0.08, rear + 0.2);
  }
  if (spec.bed) {
    const z0 = rear + 0.16, z1 = spec.cabin[0][0] - 0.05;
    box(W * 0.78, 0.02, z1 - z0, dark, 0, b[1][1] + 0.075, (z0 + z1) / 2);
    const bar = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.4, metalness: 0.6 });
    for (const x of [-1, 1]) box(0.07, 0.58, 0.07, bar, x * W * 0.36, b[1][1] + 0.3, z1 - 0.15);
    box(W * 0.76, 0.07, 0.07, bar, 0, b[1][1] + 0.58, z1 - 0.15);
    // Prancha de surfe na caçamba
    const board = add(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshPhysicalMaterial({ color: 0xffe9c4, clearcoat: 1, roughness: 0.4 }), 0.3, b[1][1] + 0.5, z0 + 0.75);
    board.scale.set(0.26, 0.035, 1.15);
    board.rotation.x = -0.36;
  }
  if (spec.cage) {
    const tube = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.4, metalness: 0.6 });
    const hw = W * 0.4;
    const path = (pts) => {
      const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.15);
      add(new THREE.TubeGeometry(cv, 32, 0.035, 8), tube);
    };
    path([[-hw, 0.95, 0.62], [-hw * 0.9, 1.62, 0.18], [hw * 0.9, 1.62, 0.18], [hw, 0.95, 0.62]]);
    path([[-hw, 0.95, -0.85], [-hw * 0.9, 1.66, -0.62], [hw * 0.9, 1.66, -0.62], [hw, 0.95, -0.85]]);
    for (const x of [-1, 1]) {
      path([[x * hw * 0.9, 1.62, 0.18], [x * hw * 0.9, 1.66, -0.62], [x * hw * 0.9, 1.0, -1.45]]);
      box(0.5, 0.12, 0.5, seat, x * 0.33, 0.8, -0.3);
      const back = box(0.5, 0.62, 0.12, seat, x * 0.33, 1.12, -0.6);
      back.rotation.x = -0.15;
    }
    const wheel = add(new THREE.TorusGeometry(0.17, 0.022, 8, 24), dark, 0.33, 1.08, 0.18);
    wheel.rotation.x = -0.5;
    const ws = add(new THREE.PlaneGeometry(W * 0.74, 0.42), new THREE.MeshPhysicalMaterial({ color: 0xbfe6ea, transparent: true, opacity: 0.25, roughness: 0.05, side: 2 }), 0, 1.2, 0.5);
    ws.rotation.x = -0.55;
    ws.castShadow = false;
  }

  // Rodas
  const tyre = new THREE.CylinderGeometry(R, R, spec.wheelWidth, 28).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(R * 0.64, R * 0.64, spec.wheelWidth + 0.015, 24).rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(spec.wheelWidth + 0.04, R * 1.16, 0.06);
  const wheels = [];
  for (const [z, frontAxle] of [[zF, true], [zR, false]]) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * (W / 2 - spec.wheelWidth / 2 + 0.02), R, z);
      const spin = new THREE.Group();
      const t = new THREE.Mesh(tyre, rubber);
      t.castShadow = true;
      spin.add(t, new THREE.Mesh(rim, dark));
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(spoke, chrome);
        m.rotation.x = (i / 5) * Math.PI;
        spin.add(m);
      }
      pivot.add(spin);
      group.add(pivot);
      wheels.push({ pivot, spin, front: frontAxle });
    }
  }
  return { group, shell, wheels, paint, lampR: lampR };
}

