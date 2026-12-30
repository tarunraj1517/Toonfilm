import {
  THREE,
  V,
  rng,
  mat,
  glow,
  gold,
  box,
  cyl,
  ball,
  at,
  tube,
  spline,
  brick,
  plaster,
  wood,
  stone,
  mitti,
  fabric,
  glowSprite,
  canvasTex,
} from './cinemaUtil';

const PI = Math.PI;

const sh = (g: THREE.Group) => {
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const m = o as THREE.Mesh;
      if (!(m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        m.receiveShadow = true;
        m.castShadow = !m.userData.nc;
      }
    }
  });
  return g;
};

const nc = <T extends THREE.Object3D>(o: T): T => {
  o.userData.nc = true;
  return o;
};

const M = {
  wood: (c?: string, r?: [number, number]) => mat({ map: wood(c, r), roughness: 0.75 }),
  iron: () => mat({ color: '#2b2a30', metalness: 0.5, roughness: 0.5 }),
  brass: () => gold(),
};

export const PROPS = {
  diya(lit = true) {
    const g = new THREE.Group();
    const m = mat({ color: '#a4522a', roughness: 0.8 });
    const pts = [
      [0, 0.02],
      [0.16, 0.02],
      [0.27, 0.1],
      [0.33, 0.2],
      [0.29, 0.19],
      [0.18, 0.11],
      [0, 0.09],
    ].map((p) => new THREE.Vector2(p[0], p[1]));
    const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), m);
    b.material.side = THREE.DoubleSide;
    g.add(b);
    g.add(at(cyl(0.24, 0.24, 0.01, mat({ color: '#3a1c08', roughness: 0.2 }), 16), 0, 0.155, 0));
    if (lit) {
      const f = ball(0.07, glow('#ffc24a', 1.5), 1, 2.3, 1, 10);
      at(f, 0.16, 0.36, 0.06);
      const c = ball(0.035, glow('#fff3c8', 1.4), 1, 2.2, 1, 8);
      at(c, 0.16, 0.31, 0.09);
      const s = glowSprite('#ff8a2a', 2.2, 0.78);
      at(s, 0.16, 0.36, 0.1);
      g.add(f, c, s);
      g.userData.tick = (t: number) => {
        const k = 1 + 0.12 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23);
        f.scale.set(1 / k, 2.3 * k, 1 / k);
        f.position.x = 0.16 + 0.012 * Math.sin(t * 7);
        s.material.opacity = 0.62 + 0.12 * k;
      };
    }
    return sh(g);
  },

  lantern(hang = 0, ph = 0) {
    const g = new THREE.Group();
    const b = M.brass();
    g.add(
      at(cyl(0.2, 0.24, 0.1, b, 14), 0, 0.05, 0),
      at(cyl(0.12, 0.2, 0.12, b, 14), 0, 0.72, 0),
      at(cyl(0.14, 0.17, 0.44, glow('#ffd46a', 1.3), 14), 0, 0.38, 0)
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257;
      g.add(at(cyl(0.012, 0.012, 0.5, b, 6), Math.cos(a) * 0.19, 0.38, Math.sin(a) * 0.19));
    }
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.014, 6, 18, PI), b);
    r.position.y = 0.78;
    g.add(r);
    const s = glowSprite('#ff9a3a', 2.8, 0.65);
    s.position.y = 0.4;
    g.add(s);
    const pl = new THREE.PointLight('#ff9e44', 3.2, 11);
    pl.position.set(0, 0.35, 0.2);
    g.add(pl);
    if (hang) g.add(at(cyl(0.012, 0.012, hang, M.iron(), 6), 0, 0.95 + hang / 2, 0));
    g.userData.tick = (t: number) => {
      const f = 1 + 0.12 * Math.sin(t * 9 + ph) + 0.07 * Math.sin(t * 17);
      s.material.opacity = 0.54 + 0.08 * f;
      pl.intensity = 3.0 * f;
      if (hang) g.rotation.z = 0.035 * Math.sin(t * 1.3 + ph);
    };
    return sh(g);
  },

  door(w = 3.4, h = 6.3, color = '#7a3b1a') {
    const g = new THREE.Group();
    const m = M.wood(color);
    const fr = M.wood('#4a2715');
    const ir = M.brass();
    g.add(
      at(box(0.34, h + 0.3, 0.5, fr), -w / 2 - 0.17, h / 2, 0),
      at(box(0.34, h + 0.3, 0.5, fr), w / 2 + 0.17, h / 2, 0),
      at(box(w + 1.1, 0.42, 0.6, fr), 0, h + 0.2, 0)
    );
    for (const s of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set((s * w) / 2, 0, 0);
      p.add(at(box(w / 2 - 0.02, h, 0.16, m), (-s * w) / 4, h / 2, 0));
      for (let r = 0; r < 4; r++) {
        p.add(at(box(w / 2 - 0.35, h / 4 - 0.35, 0.08, m), (-s * w) / 4, (h * (r + 0.5)) / 4, 0.1));
      }
      const k = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 20), ir);
      at(k, -s * (w / 2 - 0.32), h * 0.47, 0.18);
      p.add(k);
      g.add(p);
    }
    return sh(g);
  },

  toran(w = 4.2) {
    const g = new THREE.Group();
    const c = ['#f59a1b', '#ffc02e', '#e8641b'].map((q) => mat({ color: q, roughness: 0.9 }));
    const leaf = mat({ color: '#2f6b2a', side: THREE.DoubleSide });
    for (let i = 0; i <= 22; i++) {
      const u = i / 22;
      const x = (u - 0.5) * w;
      const y = -0.34 * (1 - Math.abs(((u * 3) % 1) * 2 - 1) ** 2);
      g.add(at(ball(0.105, c[i % 3], 1, 0.9, 1, 8), x, y, 0));
    }
    for (let i = 0; i <= 6; i++) {
      const x = (i / 6 - 0.5) * w;
      const n = i % 2 ? 3 : 5;
      for (let k = 0; k < n; k++) g.add(at(ball(0.085, c[k % 3], 1, 0.9, 1, 8), x, -0.14 - k * 0.15, 0.03));
      g.add(at(ball(0.11, leaf, 0.55, 1.6, 0.2, 8), x, -0.14 - n * 0.15 - 0.1, 0.03));
    }
    return sh(g);
  },

  tulsi() {
    const g = new THREE.Group();
    const m = mat({ map: plaster('#b5562d') });
    g.add(at(box(1.5, 0.35, 1.5, m), 0, 0.17, 0), at(box(1.1, 1.1, 1.1, m), 0, 0.9, 0), at(box(1.4, 0.22, 1.4, m), 0, 1.55, 0));
    const r = rng('tulsi');
    const l = [mat({ color: '#3f8a3a' }), mat({ color: '#2d6b34' })];
    for (let i = 0; i < 48; i++) {
      const a = r() * 6.3;
      const q = r() * 0.62;
      g.add(at(ball(0.11, l[i % 2], 1, 0.5, 1.3, 6), Math.cos(a) * q, 1.75 + r() * 1.2 * (1 - q * 0.7), Math.sin(a) * q, r(), r() * 6, r()));
    }
    return sh(g);
  },

  matka(color = '#a3502c') {
    const p = [
      [0.0, 0],
      [0.28, 0.0],
      [0.5, 0.25],
      [0.56, 0.5],
      [0.42, 0.78],
      [0.24, 0.9],
      [0.24, 0.98],
      [0.32, 1.05],
      [0.28, 1.06],
      [0.18, 0.96],
    ].map((q) => new THREE.Vector2(q[0], q[1]));
    const m = new THREE.Mesh(new THREE.LatheGeometry(p, 22), mat({ color, side: THREE.DoubleSide }));
    const g = new THREE.Group();
    g.add(m);
    return sh(g);
  },

  charpai() {
    const g = new THREE.Group();
    const w = M.wood('#6b3a1c');
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(at(cyl(0.12, 0.09, 1.3, w, 12), x * 1.3, 0.65, z * 2.4));
    for (const x of [-1, 1]) g.add(at(cyl(0.09, 0.09, 4.8, w, 10), x * 1.3, 1.0, 0, PI / 2));
    for (const z of [-1, 1]) g.add(at(cyl(0.09, 0.09, 2.6, w, 10), 0, 1.0, z * 2.4, 0, 0, PI / 2));
    g.add(at(box(2.5, 0.05, 4.7, mat({ map: fabric('leheriya', '#d8c39a', '#9a7a45', [3, 5]) })), 0, 1.03, 0));
    g.add(
      at(ball(1, mat({ map: fabric('phool', '#7a1f3a', '#f0c060', [4, 4]) }), 1.2, 0.28, 1.9, 14), 0, 1.12, 0.35),
      at(ball(0.6, mat({ color: '#e9dfc8' }), 1.4, 0.35, 0.6, 12), 0, 1.25, -1.8)
    );
    return sh(g);
  },

  sandook() {
    const g = new THREE.Group();
    const m = M.wood('#7a2f1c');
    const b = M.brass();
    g.add(at(box(2.6, 1.2, 1.5, m), 0, 0.6, 0));
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.6, 16, 1, false, 0, PI), m);
    c.rotation.z = PI / 2;
    c.scale.set(0.55, 1, 1);
    at(c, 0, 1.2, 0, 0, 0, PI / 2);
    g.add(c);
    for (const x of [-0.95, 0, 0.95]) g.add(at(box(0.14, 1.22, 1.54, b), x, 0.6, 0));
    g.add(at(box(0.34, 0.4, 0.1, b), 0, 1.05, 0.8));
    return sh(g);
  },

  aaina(w = 1.9, h = 2.6) {
    const g = new THREE.Group();
    const b = M.wood('#5a2c14');
    const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 10, 36), b);
    t.scale.set(w, h, 1);
    t.position.y = h + 0.3;
    g.add(t);
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(1, 36),
      new THREE.MeshStandardMaterial({
        color: '#7da0cc',
        metalness: 0.4,
        roughness: 0.1,
        emissive: '#233f6b',
        emissiveIntensity: 1.05,
      })
    );
    m.scale.set(w, h, 1);
    m.position.set(0, h + 0.3, 0.02);
    g.add(m);
    const sp = glowSprite('#7aa8ff', 4.8, 0.42);
    sp.position.set(0, h + 0.3, 0.15);
    g.add(sp);
    const pl = new THREE.PointLight('#6b9dff', 2.8, 12);
    pl.position.set(0, h + 0.3, 0.6);
    g.add(pl);
    g.userData.tick = (tm: number) => {
      sp.material.opacity = 0.28 + 0.15 * Math.sin(tm * 3.1);
      pl.intensity = 2.4 + 0.8 * Math.sin(tm * 3.1);
    };
    return sh(g);
  },

  chulha() {
    const g = new THREE.Group();
    const m = mat({ map: mitti('#8a5230', [1, 1]) });
    for (const s of [-1, 1]) g.add(at(box(0.5, 1, 1.6, m), s * 0.75, 0.5, 0));
    g.add(at(box(2, 1, 0.4, m), 0, 0.5, -0.7), at(cyl(0.95, 0.95, 0.07, M.iron(), 24), 0, 1.05, 0.1));
    const f = glowSprite('#ff6a1a', 2.6, 0.9);
    at(f, 0, 0.4, 0.5);
    g.add(f);
    const pl = new THREE.PointLight('#ff6a1a', 3.4, 12);
    pl.position.set(0, 0.8, 0.8);
    g.add(pl);
    g.userData.tick = (t: number) => {
      f.material.opacity = 0.7 + 0.2 * Math.sin(t * 13);
      pl.intensity = 3.0 + 0.8 * Math.sin(t * 13);
    };
    return sh(g);
  },

  ped(seed = 1) {
    const g = new THREE.Group();
    const b = mat({ map: wood('#4b3626', [2, 2]) });
    const r = rng('ped' + seed);
    g.add(tube(spline([V(0, -0.2, 0), V(0.2, 3, 0), V(-0.2, 6, 0.1), V(0.3, 9, 0)], 14), (v) => 1.35 * (1 - v * 0.55), b, 12));
    for (let i = 0; i < 12; i++) {
      const a = i * 1.1;
      const y = 5 + r() * 4;
      g.add(
        tube(
          spline([V(0, y, 0), V(Math.cos(a) * 3, y + 1.4, Math.sin(a) * 3), V(Math.cos(a) * 6, y + 1 + r() * 2, Math.sin(a) * 6)], 8),
          (v) => 0.42 * (1 - v * 0.8),
          b,
          6
        )
      );
    }
    for (let i = 0; i < 20; i++) {
      const a = r() * 6.3;
      const q = 1.6 + r() * 4;
      const y = 9 + r();
      g.add(
        tube(
          spline([V(Math.cos(a) * q, y, Math.sin(a) * q), V(Math.cos(a) * q + 0.2, y * 0.5, Math.sin(a) * q), V(Math.cos(a) * q, r() * 3, Math.sin(a) * q)], 8),
          0.05,
          b,
          4
        )
      );
    }
    const l = [mat({ color: '#1f4a2c' }), mat({ color: '#2b5c33' }), mat({ color: '#183a2a' })];
    for (let i = 0; i < 72; i++) {
      const a = r() * 6.3;
      const q = r() * 7.5;
      g.add(at(ball(0.9 + r() * 0.7, l[i % 3], 1.3, 0.6, 1.2, 6), Math.cos(a) * q, 9.5 + r() * 3.5 - q * 0.15, Math.sin(a) * q));
    }
    const red = mat({ color: '#c4121c' });
    for (let i = 0; i < 7; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(1.25 - 0.02 * i, 0.03, 5, 24), red);
      at(t, 0.13, 2.1 + i * 0.13, 0, PI / 2 + 0.05 * Math.sin(i * 2), 0.04 * Math.cos(i), 0);
      g.add(t);
    }
    return sh(g);
  },
};

const addSky = (g: THREE.Group, o: { a?: string; b?: string; c?: string; din?: boolean } = {}) => {
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(90, 20, 14),
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
      map: canvasTex('sky' + (o.a || ''), 16, 256, (x, w, h) => {
        const q = x.createLinearGradient(0, 0, 0, h);
        q.addColorStop(0, o.a || '#060a20');
        q.addColorStop(0.45, o.b || '#142452');
        q.addColorStop(0.56, o.c || '#2d3f78');
        q.addColorStop(1, '#0a0f22');
        x.fillStyle = q;
        x.fillRect(0, 0, w, h);
      }),
    })
  );
  g.add(s);
  if (!o.din) {
    const r = rng('tara');
    const p: number[] = [];
    for (let i = 0; i < 180; i++) {
      const a = r() * 6.3;
      const e = 0.08 + r() * 1.2;
      p.push(Math.cos(a) * Math.cos(e) * 80, Math.sin(e) * 80, Math.sin(a) * Math.cos(e) * 80);
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.add(new THREE.Points(q, new THREE.PointsMaterial({ color: '#cfdcff', size: 0.42, fog: false })));
  }
};

const addMoon = (g: THREE.Group, x = 6, y = 17, z = -40, s = 3) => {
  const m = ball(s, new THREE.MeshBasicMaterial({ color: '#fff3d0', fog: false }), 1, 1, 1, 14);
  at(m, x, y, z);
  g.add(m);
  const h = glowSprite('#b9c8ff', s * 7, 0.35);
  at(h, x, y, z + 1);
  h.material.fog = false;
  g.add(h);
};

const addFloor = (g: THREE.Group, m: THREE.Material, s = 60) => {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m);
  f.rotation.x = -PI / 2;
  f.receiveShadow = true;
  g.add(f);
};

const addStringLights = (g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, n = 14, sag = 1) => {
  const w = mat({ color: '#1a1410' });
  const c = [glow('#ffd27a', 1.3), glow('#ff7a4a', 1.2), glow('#ffe9b0', 1.3)];
  const p: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const q = a.clone().lerp(b, u);
    q.y -= Math.sin(u * PI) * sag;
    p.push(q);
    const l = ball(0.1, c[i % 3], 1, 1.3, 1, 6);
    l.position.copy(q).add(V(0, -0.13, 0));
    g.add(l);
  }
  g.add(tube(p, 0.018, w, 4));
};

const makeArch = (w: number, h: number, d: number, m: THREE.Material) => {
  const s = new THREE.Shape();
  const W = w * 1.75;
  const H = h + w * 0.95;
  s.moveTo(-W / 2, 0);
  s.lineTo(-W / 2, H);
  s.lineTo(W / 2, H);
  s.lineTo(W / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.bezierCurveTo(w / 2, h + w * 0.42, w * 0.12, h + w * 0.42, 0, h + w * 0.62);
  s.bezierCurveTo(-w * 0.12, h + w * 0.42, -w / 2, h + w * 0.42, -w / 2, h);
  s.lineTo(-w / 2, 0);
  const e = new THREE.ExtrudeGeometry(s, {
    depth: d,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
    curveSegments: 12,
  });
  const uv = e.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.14, uv.getY(i) * 0.14);
  return new THREE.Mesh(e, m);
};

export interface BuiltSet {
  g: THREE.Group;
  tick: (t: number) => void;
}

export type SetKey = 'chaukhat' | 'kamra' | 'saloon' | 'gali' | 'peepal' | 'haveli' | 'rasoi';

export const SETS: Record<SetKey, () => BuiltSet> = {
  chaukhat() {
    const g = new THREE.Group();
    addSky(g);
    addMoon(g, -9, 16, -42);
    addFloor(g, mat({ map: stone('#6a5f63', [9, 9]) }));
    const w = mat({ map: plaster('#2b7a86', [2, 1]) });
    g.add(
      at(box(9, 11, 0.6, w), -6.55, 5.5, -2.8),
      at(box(9, 11, 0.6, w), 6.55, 5.5, -2.8),
      at(box(4.3, 4.2, 0.6, w), 0, 8.95, -2.8)
    );
    const base = mat({ map: plaster('#7a2b22', [2, 0.3]) });
    for (const s of [-1, 1]) g.add(at(box(9, 1.5, 0.7, base), s * 6.55, 0.75, -2.75));
    g.add(at(box(8, 0.35, 3, mat({ map: stone('#8a7d78', [2, 1]) })), 0, 0.17, -1.2));
    g.add(at(PROPS.door(3.4, 6.3, '#7a3b1a'), 0, 0.35, -2.65));
    g.add(at(PROPS.toran(4.4), 0, 7.15, -2.2));
    const l1 = PROPS.lantern(1.2, 0);
    at(l1, -3.2, 5.3, -1.7);
    const l2 = PROPS.lantern(1.2, 2);
    at(l2, 3.2, 5.3, -1.7);
    g.add(l1, l2);
    g.add(at(PROPS.tulsi(), -5.2, 0, 0.4));
    const mk = PROPS.matka();
    at(mk, 4.5, 0, -1.2);
    mk.scale.setScalar(1.4);
    g.add(mk);
    g.add(at(box(24, 0.35, 2.8, mat({ map: wood('#4a2414', [6, 1]) })), 0, 10.6, -1.7, 0.12));
    addStringLights(g, V(-8, 9.4, -0.4), V(8, 9.4, -0.4), 18, 1.1);
    return { g: sh(g), tick: (t) => [l1, l2].forEach((q) => q.userData.tick?.(t)) };
  },

  kamra() {
    const g = new THREE.Group();
    addFloor(g, mat({ map: mitti('#7c4a30', [6, 6]) }));
    const w = mat({ map: brick('#8c3f2a', '#3a1a14', [3, 2]) });
    g.add(nc(at(box(22, 12, 0.5, w), 0, 6, -5)));
    for (const s of [-1, 1]) g.add(nc(at(box(0.5, 12, 20, w), s * 7.5, 6, 3)));
    const beam = M.wood('#3e2010', [4, 1]);
    for (let i = 0; i < 4; i++) g.add(nc(at(box(16, 0.45, 0.45, beam), 0, 10.4, -4 + i * 3)));
    const nich = mat({ color: '#2a120a' });
    const D: THREE.Group[] = [];
    for (const x of [-4.2, 4.2]) {
      g.add(at(box(1.5, 1.9, 0.1, nich), x, 5.2, -4.73), at(box(1.9, 0.18, 0.6, beam), x, 4.2, -4.6));
      const d = PROPS.diya();
      at(d, x, 4.3, -4.45);
      g.add(d);
      D.push(d);
    }
    const lan = PROPS.lantern(1.8, 0.7);
    at(lan, 0, 7.6, -2.2);
    g.add(lan);
    D.push(lan);
    const wn = new THREE.Group();
    wn.add(at(box(2.6, 3.2, 0.1, new THREE.MeshBasicMaterial({ color: '#20386e' })), 0, 0, 0));
    for (let i = -2; i <= 2; i++) wn.add(at(cyl(0.05, 0.05, 3.2, M.iron(), 8), i * 0.5, 0, 0.12));
    for (const s of [-1, 1]) {
      wn.add(at(box(0.2, 3.5, 0.3, beam), s * 1.4, 0, 0.1), at(box(3, 0.2, 0.3, beam), 0, s * 1.7, 0.1));
    }
    at(wn, 0, 6.6, -4.7);
    g.add(wn);
    g.add(at(PROPS.charpai(), -4.4, 0, -1.6));
    g.add(at(PROPS.sandook(), 4.4, 0, -3.4, 0, -0.2));
    g.add(at(PROPS.matka(), 2.4, 0, -4));
    return { g: sh(g), tick: (t) => D.forEach((d) => d.userData.tick?.(t)) };
  },

  saloon() {
    const g = new THREE.Group();
    addFloor(g, mat({ map: fabric('checks', '#2b2826', '#46413d', [10, 10]), roughness: 0.55 }));
    const w = mat({ map: plaster('#3c4a52', [2, 1.4]) });
    g.add(nc(at(box(22, 12, 0.5, w), 0, 6, -4.8)));
    for (const s of [-1, 1]) g.add(nc(at(box(0.5, 12, 20, w), s * 7.2, 6, 3)));
    const counter = M.wood('#4a2614');
    g.add(at(box(9.5, 1.7, 1.4, counter), 0, 0.85, -3.9));
    const mir = PROPS.aaina(2.0, 2.6);
    at(mir, 0, 2.0, -4.45);
    g.add(mir);
    const tubeLight = at(box(4.6, 0.16, 0.16, glow('#d9ecff', 1.25)), 0, 8.2, -4.45);
    g.add(tubeLight);
    const l1 = PROPS.lantern(1.1, 0.5);
    at(l1, -3.5, 5.5, -3.6);
    const l2 = PROPS.lantern(1.1, 2.3);
    at(l2, 3.5, 5.5, -3.6);
    g.add(l1, l2);
    const chair = new THREE.Group();
    const leather = mat({ color: '#6b181f', roughness: 0.45 });
    chair.add(
      at(cyl(0.65, 0.85, 0.5, M.iron(), 14), 0, 0.25, 0),
      at(box(1.5, 0.35, 1.4, leather), 0, 1.15, 0),
      at(box(1.5, 1.8, 0.32, leather), 0, 2.05, -0.58)
    );
    at(chair, -3.6, 0, -1.6, 0, 0.55);
    g.add(chair);
    return {
      g: sh(g),
      tick: (t) => {
        mir.userData.tick?.(t);
        l1.userData.tick?.(t);
        l2.userData.tick?.(t);
      },
    };
  },

  gali() {
    const g = new THREE.Group();
    addSky(g);
    addMoon(g, 2, 15, -50, 3.4);
    addFloor(g, mat({ map: mitti('#5d4438', [10, 10]) }), 100);
    const C = ['#2b6d78', '#a8502f', '#7b6a9c', '#b58a3a', '#3f7a52', '#96404a'];
    const R = rng('gali');
    const W = glow('#ffb84a', 1.15);
    for (let i = 0; i < 6; i++) {
      for (const s of [-1, 1]) {
        const h = 7 + R() * 4;
        const z = 4 - i * 7;
        const m = mat({ map: plaster(C[(i * 2 + (s > 0 ? 1 : 0)) % 6], [1, 1]) });
        g.add(nc(at(box(6, h, 6.6, m), s * (7.2 + R() * 0.6), h / 2, z)));
        g.add(nc(at(box(6.6, 0.3, 7, M.wood('#3e2010')), s * 7.2, h + 0.1, z)));
        for (const y of [2.2, 5.4]) {
          if (R() > 0.35) g.add(at(box(0.1, 1.3, 1, W), s * 4.12, y + 0.4, z + (R() - 0.5) * 3));
        }
        g.add(at(box(0.14, 3.2, 1.8, M.wood('#4a2414')), s * 4.12, 1.6, z - 1.6));
      }
    }
    for (let i = 0; i < 4; i++) addStringLights(g, V(-4.4, 7.4, 1 - i * 7), V(4.4, 7.4, 1 - i * 7), 12, 1.1);
    return { g: sh(g), tick() {} };
  },

  peepal() {
    const g = new THREE.Group();
    addSky(g, { b: '#1a2a55', c: '#40508a' });
    addMoon(g, 7, 18, -45, 4);
    addFloor(g, mat({ map: mitti('#4a4234', [12, 12]) }), 120);
    g.add(at(PROPS.ped(1), 0, 0, -7));
    const R = rng('ghas');
    const m = [mat({ color: '#2c4a30' }), mat({ color: '#3a5a38' })];
    for (let i = 0; i < 90; i++) {
      const x = (R() - 0.5) * 36;
      const z = -20 + R() * 22;
      if (Math.abs(x) < 3 && z > -5) continue;
      g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.5 + R() * 0.7, 5), m[i % 2]), x, 0.3, z, (R() - 0.5) * 0.5, 0, (R() - 0.5) * 0.5));
    }
    const D: THREE.Group[] = [];
    for (let i = 0; i < 5; i++) {
      const d = PROPS.diya();
      at(d, -2 + i, 0, -4.6 + Math.abs(i - 2) * -0.2);
      g.add(d);
      D.push(d);
    }
    for (let i = 0; i < 6; i++) {
      g.add(at(ball(6 + R() * 5, mat({ color: '#1b2b38' }), 1.6, 0.5, 1, 10), -30 + i * 12, 0, -52));
    }
    return { g: sh(g), tick: (t) => D.forEach((d) => d.userData.tick?.(t)) };
  },

  haveli() {
    const g = new THREE.Group();
    addSky(g);
    addMoon(g, 6, 14, -44);
    addFloor(g, mat({ map: stone('#7a5a4c', [8, 8]) }));
    const m = mat({ map: brick('#94452c', '#3a1a14', [1, 1]) });
    for (let i = -2; i <= 2; i++) g.add(at(makeArch(3.6, 5, 1, m), i * 6.2, 0, -5));
    g.add(nc(at(box(34, 4, 1.1, m), 0, 10.4, -4.5)));
    const L: THREE.Group[] = [];
    for (let i = -1; i <= 1; i++) {
      const l = PROPS.lantern(1.4, i);
      at(l, i * 6.2, 6.2, -4.4);
      g.add(l);
      L.push(l);
    }
    for (const x of [-3.1, 3.1]) {
      const d = PROPS.diya();
      at(d, x, 0, -3.4);
      g.add(d);
      L.push(d);
    }
    return { g: sh(g), tick: (t) => L.forEach((l) => l.userData.tick?.(t)) };
  },

  rasoi() {
    const g = new THREE.Group();
    addFloor(g, mat({ map: mitti('#80502f', [5, 5]) }));
    const w = mat({ map: mitti('#a06a42', [2, 1.4]) });
    g.add(nc(at(box(20, 11, 0.5, w), 0, 5.5, -4)));
    for (const s of [-1, 1]) g.add(nc(at(box(0.5, 11, 18, w), s * 7, 5.5, 3)));
    const sh1 = M.wood('#4a2715');
    const b = M.brass();
    for (const y of [4.4, 6.2]) {
      g.add(at(box(7, 0.16, 1, sh1), 1.8, y, -3.5));
      for (let i = 0; i < 6; i++) {
        const k = i % 3;
        g.add(at(k === 0 ? cyl(0.32, 0.28, 0.7, b, 12) : k === 1 ? ball(0.36, b, 1, 0.9, 1, 10) : cyl(0.42, 0.3, 0.35, b, 12), -1.0 + i * 1.1, y + 0.4, -3.5));
      }
    }
    const c = PROPS.chulha();
    at(c, -3.6, 0, -2.6);
    g.add(c);
    for (let i = 0; i < 3; i++) g.add(at(PROPS.matka(), 3.4 + i * 1.1, 0, -3 - i * 0.2));
    return { g: sh(g), tick: (t) => c.userData.tick?.(t) };
  },
};

export interface LightMood {
  key: string;
  kp: number;
  sky: string;
  gr: string;
  fp: number;
  rim: string;
  rp: number;
  ex: number;
  fog: string;
  low?: boolean;
}

export const LIGHT_MOODS: Record<string, LightMood> = {
  diya: { key: '#ffc288', kp: 2.9, sky: '#8a78a8', gr: '#8a4a2a', fp: 1.15, rim: '#5a7cff', rp: 1.9, ex: 1.04, fog: '#1a0d10' },
  raat: { key: '#dcd2e6', kp: 2.45, sky: '#6f86d8', gr: '#5a4048', fp: 1.25, rim: '#ff9a4a', rp: 2.1, ex: 1.04, fog: '#0d1530' },
  chaand: { key: '#c5d4ff', kp: 2.6, sky: '#5a70b8', gr: '#2a2c48', fp: 0.95, rim: '#8fb0ff', rp: 2.5, ex: 1.0, fog: '#101a3a' },
  bhoot: { key: '#7f9bff', kp: 2.1, sky: '#4a50a0', gr: '#401428', fp: 0.85, rim: '#ff3a2a', rp: 2.6, ex: 1.0, fog: '#0b0a1c', low: true },
  laal: { key: '#ff7a62', kp: 2.2, sky: '#4a4a90', gr: '#5a1018', fp: 1.0, rim: '#ff2a2a', rp: 2.4, ex: 1.02, fog: '#1c0508', low: true },
  subah: { key: '#fff0d0', kp: 3.0, sky: '#b8d4ff', gr: '#b08860', fp: 1.7, rim: '#ffd090', rp: 1.6, ex: 1.08, fog: '#6e7e98' },
};

const PROGRESSION_SETS: SetKey[] = ['gali', 'chaukhat', 'kamra', 'haveli', 'peepal', 'saloon', 'rasoi'];
const PROGRESSION_LIGHTS = ['raat', 'diya', 'chaand', 'bhoot', 'laal'];

export function resolveSetKey(location?: string, sceneText?: string, sceneIndex = 0, prevSet?: SetKey): SetKey {
  const loc = (location || '').toLowerCase();
  const txt = (sceneText || '').toLowerCase();
  let chosen: SetKey | null = null;

  if (loc === 'saloon' || /saloon|salon|aaina|mirror|barber/.test(txt)) chosen = 'saloon';
  else if (loc === 'peepal' || loc === 'jungle_night' || /peepal|jungle|forest|ped|shamshan/.test(txt)) chosen = 'peepal';
  else if (loc === 'haveli' || /haveli|bungalow|mahal|palace/.test(txt)) chosen = 'haveli';
  else if (loc === 'rasoi' || /rasoi|kitchen|chulha/.test(txt)) chosen = 'rasoi';
  else if (loc === 'kamra' || /kamra|room|hostel|lift|almari|lab/.test(txt)) chosen = 'kamra';
  else if (loc === 'gali' || loc === 'city_street' || /gali|street|road|highway|auto|metro|car/.test(txt)) chosen = 'gali';
  else if (loc === 'chaukhat' || loc === 'village_house' || loc === 'village_dusk') chosen = 'chaukhat';

  // Guarantee visual scene progression so consecutive scenes never stay stuck in the exact same room
  if (!chosen || chosen === prevSet) {
    const idx = (sceneIndex + (prevSet ? 1 : 0)) % PROGRESSION_SETS.length;
    chosen = PROGRESSION_SETS[idx];
    if (chosen === prevSet) chosen = PROGRESSION_SETS[(idx + 1) % PROGRESSION_SETS.length];
  }
  return chosen;
}

export function resolveLightKey(lighting?: string, expression?: string, sceneIndex = 0, prevLight?: string): string {
  const l = (lighting || '').toLowerCase();
  let chosen: string | null = null;
  if (LIGHT_MOODS[l]) chosen = l;
  else if (expression === 'evil' || expression === 'shocked') chosen = 'bhoot';
  else if (l.includes('lantern') || l.includes('diya') || l.includes('warm') || l.includes('dusk')) chosen = 'diya';
  else if (l.includes('moon') || l.includes('chaand')) chosen = 'chaand';
  else if (l.includes('red') || l.includes('dramatic') || l.includes('laal')) chosen = 'laal';
  else if (l.includes('sun') || l.includes('day') || l.includes('subah')) chosen = 'subah';

  if (!chosen || chosen === prevLight) {
    chosen = PROGRESSION_LIGHTS[sceneIndex % PROGRESSION_LIGHTS.length];
    if (chosen === prevLight) chosen = PROGRESSION_LIGHTS[(sceneIndex + 1) % PROGRESSION_LIGHTS.length];
  }
  return chosen;
}
