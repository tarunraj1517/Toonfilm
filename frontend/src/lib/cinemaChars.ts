import {
  THREE,
  V,
  clamp,
  lerp,
  smooth,
  gauss,
  rng,
  wob,
  curve,
  mat,
  glow,
  gold,
  shade,
  gridGeo,
  gridSet,
  tubeSet,
  tube,
  spline,
  ball,
  cyl,
  at,
  fabric,
  canvasTex,
  speckle,
} from './cinemaUtil';

const PI = Math.PI;

export const SKIN: Record<string, string> = {
  gora: '#f2c3a0',
  gehua: '#e3a878',
  saanwla: '#c98858',
  gehra: '#9c6240',
  bhoot: '#7f8bb0',
  raakh: '#9a97a3',
  neela: '#5a67a8',
  peela: '#b3a27a',
};

export interface ExprDef {
  brow: [number, number];
  lid: [number, number];
  tilt: number;
  smile: number;
  open: number;
  w: number;
}

export const EXPR: Record<string, ExprDef> = {
  neutral: { brow: [0, 0], lid: [0.62, 0.46], tilt: 0.0, smile: 0.05, open: 0, w: 1 },
  sad: { brow: [0.1, -0.05], lid: [0.5, 0.44], tilt: 0.16, smile: -0.55, open: 0.05, w: 0.9 },
  worried: { brow: [0.11, -0.04], lid: [0.58, 0.46], tilt: 0.14, smile: -0.42, open: 0.08, w: 0.92 },
  cry: { brow: [0.13, -0.06], lid: [0.34, 0.34], tilt: 0.2, smile: -0.75, open: 0.28, w: 1 },
  scared: { brow: [0.12, 0.02], lid: [0.78, 0.56], tilt: 0.1, smile: -0.35, open: 0.2, w: 0.95 },
  shocked: { brow: [0.14, 0.12], lid: [0.94, 0.72], tilt: 0.03, smile: -0.2, open: 0.58, w: 0.78 },
  angry: { brow: [-0.14, 0.06], lid: [0.4, 0.36], tilt: -0.17, smile: -0.45, open: 0.08, w: 0.95 },
  determined: { brow: [-0.08, 0.04], lid: [0.48, 0.38], tilt: -0.09, smile: -0.12, open: 0.04, w: 0.95 },
  smile: { brow: [0.02, 0.03], lid: [0.58, 0.34], tilt: 0.0, smile: 0.75, open: 0.06, w: 1.1 },
  happy: { brow: [0.04, 0.05], lid: [0.54, 0.3], tilt: 0.01, smile: 0.85, open: 0.15, w: 1.12 },
  laugh: { brow: [0.05, 0.07], lid: [0.38, 0.18], tilt: 0.02, smile: 0.95, open: 0.5, w: 1.15 },
  evil: { brow: [-0.12, 0.09], lid: [0.44, 0.3], tilt: -0.13, smile: 0.95, open: 0.42, w: 1.3 },
  mysterious: { brow: [-0.06, 0.06], lid: [0.36, 0.28], tilt: -0.08, smile: 0.25, open: 0.04, w: 0.95 },
  suspicious: { brow: [-0.06, 0.04], lid: [0.26, 0.24], tilt: -0.05, smile: -0.15, open: 0, w: 0.9 },
  thinking: { brow: [0.01, 0.08], lid: [0.42, 0.36], tilt: 0.03, smile: -0.1, open: 0, w: 0.85 },
  relieved: { brow: [0.07, 0.01], lid: [0.16, 0.22], tilt: 0.1, smile: 0.3, open: 0.1, w: 0.95 },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DEF: any = {
  gender: 'f',
  age: 0.3,
  scale: 1,
  skin: 'gehua',
  ghost: false,
  face: { w: 0.76, h: 1.05, jaw: 0.11, cheek: 0.05, chin: 0.05, ears: true },
  eyes: { size: 1.06, gap: 0.315, y: 0.1, iris: '#6b3514', lash: true, sclera: '#f6efe4' },
  nose: { len: 0.24, w: 1, tip: 0.05 },
  lips: { full: 1, color: null },
  brows: { thick: 1, color: '#20110d' },
  blush: 0.5,
  bindi: null,
  hair: { style: 'khula', color: '#17100f', line: 0.62, part: true, tufts: false },
  beard: null,
  moustache: null,
  head: null,
  wrap: null,
  dress: { type: 'kurta', base: '#a1243a', accent: '#e8b04a', motif: 'buti', border: '#d9a13b' },
  jewel: { jhumka: false, haar: false, bangles: '#d9a13b' },
  fangs: false,
  veins: false,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function merge(a: any, b: any): any {
  const o = { ...a };
  for (const k in b || {}) {
    o[k] =
      b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object'
        ? merge(a[k], b[k])
        : b[k];
  }
  return o;
}

export interface CinemaApplyOpts {
  expr?: string;
  exprTo?: string;
  exprMix?: number;
  look?: [number, number];
  lookTo?: [number, number];
  lookMix?: number;
  head?: [number, number, number];
  headTo?: [number, number, number];
  headMix?: number;
  pose?: string;
  poseTo?: string;
  poseMix?: number;
  walking?: number; // 0..1 walk cycle intensity
  vis?: [number, number, number] | null;
  t?: number;
  st?: number;
  noBlink?: boolean;
  shake?: number;
  tremble?: number;
  lean?: number;
}

export interface CinemaChar {
  id: string;
  root: THREE.Group;
  head: THREE.Group;
  body: THREE.Group;
  headY: number;
  neckY: number;
  headWorld: () => THREE.Vector3;
  apply: (a: CinemaApplyOpts) => void;
}

export type CharacterArchetype = 'young_male' | 'female' | 'old_male' | 'ghost';

export function detectArchetype(id?: string, name?: string): CharacterArchetype {
  const text = `${id || ''} ${name || ''}`.toLowerCase();
  if (/bhoot|chudail|dayan|ghost|spirit|atmaa|aatma|pret|rakshas|zombie|skeleton|mirror_ghost/.test(text)) {
    return 'ghost';
  }
  if (/riya|priya|ananya|neha|pooja|dadi|maa|aunty|sister|bhabhi|girl|woman|ladki|mahila|meera|kavita/.test(text)) {
    return 'female';
  }
  if (/budha|baba|chacha|dada|old|elder|watchman|pandit|tantrik|owner|dhaba|barber|nai|driver|uncle|guard/.test(text)) {
    return 'old_male';
  }
  return 'young_male';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ARCHETYPE_SPECS: Record<CharacterArchetype, any> = {
  young_male: {
    gender: 'm',
    age: 0.25,
    skin: 'gehua',
    blush: 0.25,
    eyes: { size: 1.02, gap: 0.315, y: 0.1, iris: '#4a2511', lash: false },
    brows: { thick: 1.25, color: '#1a0f0c' },
    lips: { full: 0.85 },
    hair: { style: 'short', color: '#181210', line: 0.65, part: true, tufts: true },
    dress: { type: 'kurta', base: '#1e4b6e', accent: '#d89b3c', motif: 'buti', border: '#c98e32' },
    jewel: { bangles: null },
  },
  female: {
    gender: 'f',
    age: 0.24,
    skin: 'gora',
    blush: 0.55,
    eyes: { size: 1.08, gap: 0.315, y: 0.1, iris: '#5c2c12', lash: true },
    bindi: { color: '#b3121f', size: 0.045 },
    hair: { style: 'choti', color: '#160f0e', line: 0.6, part: true, ribbon: '#c4121c', gajra: true },
    dress: { type: 'saree', base: '#9e2339', accent: '#e8b04a', motif: 'phool', border: '#d9a13b' },
    jewel: { jhumka: true, bangles: '#d9a13b', haar: true },
  },
  old_male: {
    gender: 'm',
    age: 0.78,
    skin: 'saanwla',
    blush: 0.12,
    eyes: { size: 0.96, gap: 0.315, y: 0.1, iris: '#3d2212', lash: false },
    brows: { thick: 1.35, color: '#8a8682' },
    hair: { style: 'short', color: '#8a8682', line: 0.66, part: false, tufts: false },
    moustache: 'bada',
    beard: 'chhoti',
    head: { type: 'pagdi', base: '#c85a17', accent: '#f2c14e', motif: 'leheriya' },
    wrap: { base: '#5a2d1a', accent: '#d9a13b', motif: 'patti', rolls: 3 },
    dress: { type: 'kurta', base: '#7a4924', accent: '#d9a13b', motif: 'checks', border: '#b8822a' },
    jewel: { bangles: null },
  },
  ghost: {
    gender: 'f',
    age: 0.45,
    skin: 'bhoot',
    ghost: true,
    blush: 0,
    veins: true,
    fangs: true,
    eyes: { size: 1.12, gap: 0.315, y: 0.1, iris: '#d9483b', lash: true },
    brows: { thick: 1.1, color: '#140c14' },
    hair: { style: 'bikhra', color: '#100c12', line: 0.56, part: false },
    dress: { type: 'saree', base: '#2b1018', accent: '#6b1d2b', motif: 'plain', border: '#4a121c' },
    jewel: { bangles: null },
  },
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function makeCinemaChar(id: string, specInput: any = {}): CinemaChar {
  const S0 = merge(DEF, specInput);
  const R = rng(id + (specInput.seed || ''));
  const root = new THREE.Group();

  const skinHex = SKIN[S0.skin] || S0.skin;
  const skinC = new THREE.Color(skinHex);
  const ghost = Boolean(S0.ghost);
  const sTex = canvasTex(
    'skin' + (ghost ? 'g' : 'h'),
    256,
    256,
    (x, w, h, r) => {
      x.fillStyle = '#fff';
      x.fillRect(0, 0, w, h);
      speckle(x, w, h, r, ghost ? 1200 : 500, ghost ? 0.1 : 0.05, ghost ? 1.8 : 2.2);
    },
    [2, 2]
  );

  const rimC = ghost ? '#7fa0ff' : '#ffb98a';
  const skinM = mat({ color: skinC, map: sTex, roughness: 0.58, rim: 0.5, rimColor: rimC });
  const lidM = mat({ color: skinC.clone().multiplyScalar(ghost ? 0.42 : 0.93), roughness: 0.6, rim: 0.3, rimColor: rimC });

  const f = S0.face;
  const ey = S0.eyes;
  const no = S0.nose;
  const H = f.h;

  const prof = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.35)), 0.5);
  const rx = (y: number) => {
    const t = clamp(y / H, -1, 1);
    return f.w * prof(t) * (1 + f.jaw * 2 * t) + f.cheek * gauss(t + 0.3, 0.28);
  };
  const rz = (y: number) => {
    const t = clamp(y / H, -1, 1);
    return 0.84 * prof(t) * (1 + 0.02 * t);
  };

  const ex = ey.gap;
  const eY = ey.y;
  const nT = eY + 0.04;
  const nB = eY - 0.32;
  const mY = -0.53 * H;

  const bumps = (x: number, y: number) => {
    let z = 0;
    const ax = Math.abs(x);
    const u = clamp((nT - y) / (nT - nB));
    const below = y < nB ? gauss(y - nB, 0.075) : 1;
    const above = y > nT ? gauss(y - nT, 0.12) : 1;
    z += (no.len * Math.pow(u, 1.25) + 0.045) * gauss(x, lerp(0.075, 0.115 * no.w, u)) * below * above;
    z += no.tip * gauss(x, 0.1 * no.w) * gauss(y - nB - 0.02, 0.09);
    z += 0.075 * gauss(ax - 0.105 * no.w, 0.062) * gauss(y - nB - 0.005, 0.07);
    z -= 0.1 * gauss(ax - ex, 0.19) * gauss(y - eY, 0.15);
    z += 0.035 * gauss(ax - ex, 0.24) * gauss(y - eY - 0.27, 0.1);
    z += 0.055 * gauss(ax - 0.4, 0.17) * gauss(y + 0.24, 0.17);
    z += 0.06 * gauss(x, 0.27) * gauss(y - mY, 0.17) + f.chin * 1.3 * gauss(x, 0.17) * gauss(y + 0.83 * H, 0.13);
    if (S0.age > 0.6) {
      z -= 0.03 * gauss(ax - 0.47, 0.1) * gauss(y + 0.42, 0.18);
      z -= 0.02 * gauss(ax - 0.33 - (nB - y) * 0.35, 0.03) * smooth(-0.75, -0.5, y) * smooth(-0.15, -0.3, y);
    }
    return z;
  };

  const surf = (x: number, y: number) => {
    const r = rx(y);
    const q = clamp(x / Math.max(r, 0.01), -0.999, 0.999);
    return rz(y) * Math.sqrt(1 - q * q) + bumps(x, y);
  };

  const head = new THREE.Group();
  const neckP = new THREE.Group();

  const NU_H = 84;
  const NV_H = 72;
  const hg = gridGeo(NU_H, NV_H);
  const cols = new Float32Array((NU_H + 1) * (NV_H + 1) * 3);
  gridSet(
    hg,
    (u, v, o, i, j) => {
      const s = u * 2 - 1;
      const phi = PI * Math.sign(s) * Math.pow(Math.abs(s), 1.55);
      const y = -Math.cos(v * PI) * H * 0.9999;
      const x = Math.sin(phi) * rx(y);
      const cz = Math.cos(phi);
      o[0] = x;
      o[1] = y;
      o[2] = cz * rz(y) + (cz > 0 ? bumps(x, y) * smooth(0, 0.35, cz) : 0);

      const ax = Math.abs(x);
      const front = smooth(0, 0.3, cz);
      let r = 1;
      let g = 1;
      let b = 1;
      const bl = S0.blush * front * gauss(ax - 0.45, 0.17) * gauss(y + 0.22, 0.15);
      if (!ghost) {
        r *= lerp(1, 1.12, bl);
        g *= lerp(1, 0.5, bl);
        b *= lerp(1, 0.46, bl);
        const nr = 0.12 * front * gauss(x, 0.12) * gauss(y - nB, 0.09);
        g *= 1 - nr;
        b *= 1 - nr;
      }
      const sock =
        (ghost ? 0.86 : 0.07 + 0.16 * S0.age) *
        front *
        gauss(ax - ex, ghost ? 0.21 : 0.2) *
        gauss(y - eY - 0.02, ghost ? 0.19 : 0.17);
      r *= 1 - sock;
      g *= 1 - sock * (ghost ? 0.96 : 1.05);
      b *= 1 - sock * 0.88;
      const k = (j * (NU_H + 1) + i) * 3;
      cols[k] = r;
      cols[k + 1] = g;
      cols[k + 2] = b;
    },
    true
  );
  hg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const hM = mat({ color: skinC, map: sTex, roughness: 0.56, vertexColors: true, rim: 0.5, rimColor: rimC });
  head.add(new THREE.Mesh(hg, hM));

  // Ears
  if (f.ears) {
    for (const s of [-1, 1]) {
      const e = ball(0.17, skinM, 0.42, 1, 0.72, 14);
      at(e, s * (rx(eY - 0.1) + 0.02), eY - 0.12, -0.02, 0, s * 0.35, s * -0.08);
      head.add(e);
      const e2 = ball(0.1, lidM, 0.4, 1, 0.7, 10);
      at(e2, s * (rx(eY - 0.1) + 0.07), eY - 0.11, 0.03, 0, s * 0.35, 0);
      head.add(e2);
    }
  }

  // Nostrils
  const dark = new THREE.MeshBasicMaterial({ color: '#140505' });
  for (const s of [-1, 1]) {
    const n = ball(0.026, dark, 1.25, 0.62, 0.6, 10);
    at(n, s * 0.062 * no.w, nB - 0.062, surf(s * 0.062 * no.w, nB - 0.05) - 0.006, 0.5, 0, s * 0.35);
    head.add(n);
  }

  const dot = (x: number, y: number, r: number, m: THREE.Material, fl = 0.35) => {
    const b = ball(r, m, 1, 1, fl, 12);
    const z = surf(x, y);
    b.position.set(x, y, z);
    b.lookAt(
      b.position
        .clone()
        .add(V((surf(x - 0.02, y) - surf(x + 0.02, y)) / 0.04, (surf(x, y - 0.02) - surf(x, y + 0.02)) / 0.04, 1))
    );
    head.add(b);
    return b;
  };

  if (S0.bindi) {
    dot(0, eY + 0.27, S0.bindi.size || 0.048, mat({ color: S0.bindi.color || '#b3121f', roughness: 0.4 }), 0.4);
  }

  if (S0.age > 0.55) {
    const m = mat({ color: skinC.clone().multiplyScalar(0.62) });
    const line = (pts: [number, number][], r: number) =>
      head.add(
        tube(
          spline(
            pts.map((p) => V(p[0], p[1], surf(p[0], p[1]) - 0.002)),
            12
          ),
          (v) => r * Math.sin(PI * clamp(v, 0.02, 0.98)),
          m,
          5
        )
      );
    for (let k = 0; k < 3; k++) {
      line(
        [-1, -0.5, 0, 0.5, 1].map((q) => [q * (0.3 - k * 0.03), eY + 0.4 + k * 0.085 + 0.02 * Math.cos(q * 3)]),
        0.009
      );
    }
    for (const s of [-1, 1]) {
      line(
        [
          [s * 0.17, nB + 0.03],
          [s * 0.27, -0.38],
          [s * 0.33, -0.56],
        ],
        0.013
      );
    }
  }

  if (S0.veins) {
    const m = mat({ color: '#2a1030' });
    for (let i = 0; i < 8; i++) {
      const s = i % 2 ? 1 : -1;
      let x = s * (ex + (R() - 0.5) * 0.25);
      let y = eY + (i < 4 ? -0.22 : 0.24);
      const p: THREE.Vector3[] = [];
      for (let k = 0; k < 4; k++) {
        p.push(V(x, y, surf(x, y) + 0.002));
        x += (R() - 0.5) * 0.1;
        y += (i < 4 ? -1 : 1) * (0.05 + R() * 0.05);
      }
      head.add(tube(spline(p, 10), (v) => 0.011 * (1 - v) + 0.002, m, 5));
    }
  }

  // Eyes
  const er = 0.215 * ey.size;
  const eyes: { g: THREE.Group; gz: THREE.Group; up: THREE.Group; lo: THREE.Group; s: number }[] = [];
  const irisT = canvasTex('iris' + ey.iris + ghost, 128, 128, (x, w, h) => {
    const g = x.createRadialGradient(64, 64, 5, 64, 64, 63);
    if (ghost) {
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
    }
    g.addColorStop(0, shade(ey.iris, 1.0).getStyle());
    g.addColorStop(0.55, shade(ey.iris, 1.3).getStyle());
    g.addColorStop(0.82, shade(ey.iris, 0.9).getStyle());
    g.addColorStop(0.92, shade(ey.iris, 0.12).getStyle());
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalAlpha = 0.35;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.28;
      x.strokeStyle = i % 2 ? '#ffcf90' : '#1a0800';
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(64 + Math.cos(a) * 24, 64 + Math.sin(a) * 24);
      x.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      x.stroke();
    }
    x.globalAlpha = 1;
    x.fillStyle = '#050202';
    x.beginPath();
    x.arc(64, 64, ghost ? 12 : 25, 0, 7);
    x.fill();
  });

  const scl = ghost
    ? new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.25 })
    : new THREE.MeshStandardMaterial({ color: ey.sclera, roughness: 0.28, emissive: ey.sclera, emissiveIntensity: 0.12 });
  const lashM = mat({ color: ghost ? '#120914' : '#1b0d0a', rim: 0, roughness: 0.8 });

  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * ex, eY, surf(s * ex, eY) - er * 0.36);
    g.scale.set(1.24, 1, 0.8);
    g.rotation.y = s * 0.2;
    g.add(new THREE.Mesh(new THREE.SphereGeometry(er, 24, 18), scl));

    const gz = new THREE.Group();
    g.add(gz);
    const ir = ghost ? 0.28 : 0.45;
    const cg = new THREE.SphereGeometry(er * 1.012, 24, 8, 0, PI * 2, 0, ir);
    cg.rotateX(PI / 2);
    const pos = cg.attributes.position as THREE.BufferAttribute;
    const uvAttr = cg.attributes.uv as THREE.BufferAttribute;
    const maxR = er * 1.012 * Math.sin(ir);
    for (let i = 0; i < pos.count; i++) {
      uvAttr.setXY(i, 0.5 + (pos.getX(i) / maxR) * 0.5, 0.5 + (pos.getY(i) / maxR) * 0.5);
    }
    gz.add(
      new THREE.Mesh(
        cg,
        ghost
          ? new THREE.MeshBasicMaterial({ map: irisT, toneMapped: false })
          : new THREE.MeshStandardMaterial({ map: irisT, roughness: 0.2, emissiveMap: irisT, emissive: '#fff', emissiveIntensity: 0.2 })
      )
    );

    if (ghost) {
      const gs = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: canvasTex('eg' + ey.iris, 64, 64, (x) => {
            const q = x.createRadialGradient(32, 32, 0, 32, 32, 32);
            const m = shade(ey.iris, 1.5).getStyle().match(/\d+/g);
            const c = m ? m.join(',') : '255,80,60';
            q.addColorStop(0, `rgba(${c},.85)`);
            q.addColorStop(1, `rgba(${c},0)`);
            x.fillStyle = q;
            x.fillRect(0, 0, 64, 64);
          }),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
          opacity: 0.78,
        })
      );
      gs.scale.set(0.32, 0.32, 1);
      gs.position.z = er * 1.2;
      gz.add(gs);
    } else {
      const hl = ball(er * 0.105, glow('#ffffff', 1.15), 1, 1, 1, 10);
      hl.position.set(-0.065, 0.075, er * 0.985).setLength(er * 1.03);
      g.add(hl);
    }

    const half = (R0: number) => new THREE.SphereGeometry(R0, 24, 14, 0, PI * 2, 0, PI / 2);
    const up = new THREE.Group();
    const lo = new THREE.Group();
    up.add(new THREE.Mesh(half(er * 1.075), lidM));
    const lg = new THREE.Mesh(half(er * 1.06), lidM);
    lg.rotation.x = PI;
    lo.add(lg);

    const rimT = (rad: number, y: number, m: THREE.Material) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const a = PI * (i / 20);
        pts.push(V(Math.cos(a) * er * 1.075, y, Math.sin(a) * er * 1.075));
      }
      return tube(pts, (v) => rad * (0.35 + 0.65 * Math.pow(Math.sin(PI * v), 0.6)), m, 6);
    };
    up.add(rimT(ey.lash !== false ? 0.02 : 0.012, 0, lashM));
    lo.add(rimT(0.01, 0, ghost ? lashM : lidM));

    if (ey.lash && S0.gender === 'f') {
      for (let k = 0; k < 3; k++) {
        const a = 0.18 + k * 0.17;
        const b = er * 1.09;
        const p0 = V(s * Math.cos(a) * b, 0, Math.sin(a) * b);
        const p1 = V(s * Math.cos(a) * b * 1.3, 0.035 + 0.02 * k, Math.sin(a) * b * 1.22);
        up.add(tube(spline([p0, p0.clone().lerp(p1, 0.5).add(V(0, -0.008, 0)), p1], 6), (v) => 0.01 * (1 - v) + 0.001, lashM, 4));
      }
    }

    g.add(up, lo);
    head.add(g);
    eyes.push({ g, gz, up, lo, s });
  }

  // Eyebrows
  const bM = mat({
    color: S0.brows.color === '#20110d' && S0.age > 0.75 ? '#8d8a88' : S0.brows.color,
    roughness: 0.9,
    rim: 0.1,
  });
  const brows = [-1, 1].map((s) => {
    const g = gridGeo(6, 14);
    const m = new THREE.Mesh(g, bM);
    head.add(m);
    m.frustumCulled = false;
    return { g, s };
  });

  // Mouth
  const lipC = S0.lips.color
    ? new THREE.Color(S0.lips.color)
    : skinC.clone().multiply(new THREE.Color(ghost ? '#5a3050' : S0.gender === 'm' ? '#e39a88' : '#ee7a72'));
  if (!S0.lips.color && S0.age < 0.35) lipC.lerp(skinC, 0.35);
  const lipM = mat({ color: lipC, roughness: 0.38, rim: 0.35, rimColor: '#ffd0c0', side: THREE.DoubleSide });
  const inM = new THREE.MeshBasicMaterial({ color: '#1a0406', side: THREE.DoubleSide });
  const teM = mat({
    color: ghost ? '#d8cfa8' : '#f4ecdc',
    roughness: 0.35,
    rim: 0,
    emissive: '#554f45',
    emissiveIntensity: 0.5,
    side: THREE.DoubleSide,
  });
  const toM = mat({ color: '#a8393f', roughness: 0.45, side: THREE.DoubleSide });

  const M = {
    up: gridGeo(28, 6),
    lo: gridGeo(28, 6),
    inn: gridGeo(28, 4),
    te: gridGeo(28, 2),
    te2: gridGeo(28, 2),
    to: gridGeo(18, 3),
  };
  const mouthMeshes: Record<string, THREE.Mesh> = {};
  (
    [
      ['up', lipM],
      ['lo', lipM],
      ['inn', inM],
      ['te', teM],
      ['te2', teM],
      ['to', toM],
    ] as [keyof typeof M, THREE.Material][]
  ).forEach(([k, m]) => {
    const q = new THREE.Mesh(M[k], m);
    q.frustumCulled = false;
    if (k === 'inn' || k[0] === 't') q.castShadow = false;
    head.add(q);
    mouthMeshes[k] = q;
  });

  const fg: [THREE.Mesh, number][] = [];
  if (S0.fangs) {
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.17, 10), teM);
      c.rotation.x = PI;
      head.add(c);
      fg.push([c, s]);
    }
  }

  const updateMouth = (open: number, smile: number, wd: number, puck: number) => {
    const W = 0.235 * wd;
    const op = Math.max(0, open) * 0.34;
    const full = S0.lips.full;
    const sh = (q: number) => Math.pow(Math.max(0, 1 - q * q), 0.62);
    const base = (q: number) => mY + smile * 0.1 * Math.pow(Math.abs(q), 1.8) - smile * 0.02;
    const yu = (q: number) => base(q) + op * 0.36 * sh(q) + 0.004;
    const yl = (q: number) => base(q) - op * 0.64 * sh(q) - 0.004;
    const zz = (x: number, y: number) => surf(x, clamp(y, -0.93 * H, 1)) + puck * 0.05 * gauss(x, 0.2);
    const tu = (q: number) =>
      full *
        0.062 *
        Math.pow(Math.max(0, 1 - Math.pow(Math.abs(q), 2.6)), 0.75) *
        (1 - 0.2 * gauss(q, 0.1) + 0.14 * gauss(Math.abs(q) - 0.25, 0.14)) +
      0.006;
    const tl = (q: number) => full * 0.078 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(q), 2.2)), 0.8) + 0.006;

    const lip = (g: THREE.BufferGeometry, y0: (q: number) => number, th: (q: number) => number, d: number) =>
      gridSet(g, (u, v, o) => {
        const q = (u * 2 - 1) * d;
        const x = q * W;
        const t = th(q);
        const y = y0(q) + d * t * v * 1.02;
        o[0] = x;
        o[1] = y;
        o[2] =
          zz(x, y) -
          0.016 +
          (0.052 + 0.02 * puck) * Math.pow(Math.sin(PI * clamp(v * 0.93 + 0.07)), 0.7) * (0.35 + 0.65 * sh(q));
      });
    lip(M.up, yu, tu, 1);
    lip(M.lo, yl, tl, -1);

    gridSet(M.inn, (u, v, o) => {
      const q = u * 2 - 1;
      const x = q * W;
      const y = lerp(yl(q), yu(q), v);
      o[0] = x;
      o[1] = y;
      o[2] = zz(x, y) + 0.004;
    });

    const th = Math.min(op * 0.42, 0.075);
    const tw = ghost ? 0.93 : 0.8;
    const tooth = (g: THREE.BufferGeometry, top: boolean) =>
      gridSet(g, (u, v, o, i) => {
        const q = (u * 2 - 1) * tw * (top ? 1 : -1);
        const x = q * W;
        const h = th * (ghost ? 1.2 : 1) * Math.pow(sh(q), 0.6) * (0.975 + 0.025 * Math.cos(i * PI * 0.5));
        const y = top ? yu(q) - h * v + 0.004 : yl(q) + h * 0.8 * v - 0.004;
        o[0] = x;
        o[1] = y;
        o[2] = zz(x, y) + 0.013;
      });
    tooth(M.te, true);
    tooth(M.te2, false);
    mouthMeshes.te2.visible = ghost && op > 0.02;
    mouthMeshes.te.visible = op > 0.012;

    gridSet(M.to, (u, v, o) => {
      const q = (u * 2 - 1) * 0.62;
      const x = q * W;
      const y = yl(q) + op * 0.34 * v * Math.sqrt(1 - q * q * 0.9);
      o[0] = x;
      o[1] = y;
      o[2] = zz(x, y) + 0.009 + 0.012 * Math.sin(PI * v);
    });
    mouthMeshes.to.visible = op > 0.05;

    for (const [c, s] of fg) {
      const x = s * W * 0.55;
      c.position.set(x, yu(0.55) - 0.085, zz(x, yu(0.55) - 0.05) + 0.045);
    }
  };

  // Hair material
  const hairM = mat({
    color: S0.hair.color,
    map: canvasTex('hr', 256, 128, (x, w, h, r) => {
      x.fillStyle = '#bbb';
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 450; i++) {
        x.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${r() * 0.5})` : `rgba(0,0,0,${r() * 0.6})`;
        x.lineWidth = 0.6 + r() * 1.8;
        const p = r() * w;
        x.beginPath();
        x.moveTo(p, 0);
        x.bezierCurveTo(p + 5, h * 0.3, p - 5, h * 0.6, p + (r() - 0.5) * 8, h);
        x.stroke();
      }
    }),
    roughness: 0.5,
    rim: 0.55,
    rimColor: '#8fa3d8',
  });

  if (S0.moustache) {
    const big = S0.moustache === 'bada' ? 1 : 0.55;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const a = k / 5;
        const p = [
          V(s * 0.02, mY + 0.125 + a * 0.03, 0),
          V(s * (0.13 + 0.03 * big), mY + 0.115 + a * 0.035, 0),
          V(s * (0.23 + 0.1 * big), mY + 0.07 + a * 0.03 + (big > 0.9 ? 0.05 : 0), 0),
          V(s * (0.27 + 0.16 * big), mY + 0.05 + a * 0.02 + (big > 0.9 ? 0.14 : -0.04), 0),
        ];
        p.forEach((q) => (q.z = surf(q.x, q.y) + 0.035));
        head.add(tube(spline(p, 10), (v) => 0.03 * Math.sin(PI * clamp(v * 0.86 + 0.1)) + 0.003, hairM, 5));
      }
    }
  }

  if (S0.beard) {
    const L = S0.beard === 'lambi' ? 0.72 : 0.2;
    const n = 36;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * 2 - 1;
      const ph = a * 1.45;
      const y0 = lerp(-0.4, -0.78, Math.pow(Math.cos(ph), 0.7));
      const x0 = Math.sin(ph) * rx(y0) * 0.99;
      const z0 = surf(x0, y0);
      const p0 = V(x0 * 1.02, y0, z0 + 0.022);
      const p1 = V(x0 * 1.05, y0 - L * 0.5, z0 + 0.065);
      const p2 = V(x0 * 0.62, y0 - L * (0.75 + 0.3 * Math.cos(ph)) - R() * 0.05, z0 * 0.8 + 0.03);
      head.add(tube(spline([p0, p1, p2], 7), (v) => 0.036 * (1 - v * 0.8), hairM, 5));
    }
  }

  const hs = S0.hair.style;
  const hline = (ph: number) => {
    const a = Math.abs(ph);
    return a < 0.95
      ? lerp(S0.hair.line, 0.46, Math.pow(a / 0.95, 2))
      : a < 1.5
      ? lerp(0.46, -0.18, smooth(0.95, 1.5, a))
      : lerp(-0.18, -0.6, smooth(1.5, 2.4, a));
  };

  if (hs !== 'ganja') {
    const g = gridGeo(64, 24);
    gridSet(
      g,
      (u, v, o) => {
        const ph = (u * 2 - 1) * PI;
        const y0 = hline(ph);
        const y = lerp(y0, 1.0, 1 - Math.pow(1 - v, 1.7)) * H * 0.9999;
        const th = 0.08 * Math.pow(smooth(0, 0.16, v), 0.6) - 0.02;
        const groove = S0.hair.part ? 0.045 * gauss(ph, 0.09) * smooth(0, 0.1, v) * (Math.abs(ph) < PI / 2 ? 1 : 0) : 0;
        const k = th - groove + 0.015 * Math.sin(ph * 28 + v * 4) * smooth(0.02, 0.2, v) * (1 - v);
        const r = rx(y);
        const z = rz(y);
        const n = V(Math.sin(ph) / Math.max(r, 0.05), (y / (H * H)) * 1.1, Math.cos(ph) / Math.max(z, 0.05)).normalize();
        o[0] = Math.sin(ph) * r + n.x * k;
        o[1] = y + n.y * k;
        o[2] = Math.cos(ph) * z + n.z * k + (Math.cos(ph) > 0 ? bumps(Math.sin(ph) * r, y) * 0.5 : 0);
      },
      true
    );
    const uvAttr = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvAttr.count; i++) uvAttr.setX(i, uvAttr.getX(i) * 3);
    head.add(new THREE.Mesh(g, hairM));
  }

  // Stylized swept-up front hair tufts for young male (adds Pixar-like silhouette above forehead, never touches eyes)
  if (S0.hair.tufts) {
    for (let i = 0; i < 11; i++) {
      const u = (i / 10) * 2 - 1;
      const p0 = V(u * 0.42, 0.86 * H, surf(u * 0.42, 0.86 * H) + 0.04);
      const p1 = V(u * 0.48 + 0.08, 0.96 * H, surf(u * 0.42, 0.82 * H) + 0.16);
      const p2 = V(u * 0.55 + 0.14, 0.68 * H, surf(u * 0.55, 0.68 * H) + 0.12);
      head.add(tube(spline([p0, p1, p2], 8), (v) => 0.068 * Math.sin(PI * clamp(v * 0.85 + 0.1)) + 0.006, hairM, 6));
    }
  }

  const swing: THREE.Group[] = [];
  const swingG = (x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    head.add(g);
    swing.push(g);
    return g;
  };

  const ribbon = (g: THREE.Group, y: number, c?: string) => {
    const m = mat({ color: c || '#c4121c' });
    for (const s of [-1, 1]) {
      const b = ball(0.13, m, 1.1, 0.62, 0.42, 10);
      at(b, s * 0.13, y, 0.05, 0, 0, s * 0.45);
      g.add(b);
      g.add(tube(spline([V(0, y, 0.05), V(s * 0.08, y - 0.14, 0.08), V(s * 0.13, y - 0.3, 0.05)], 6), (v) => 0.035 + 0.02 * v, m, 6, { flat: 0.35 }));
    }
    g.add(at(ball(0.06, m, 1, 1, 1, 10), 0, y, 0.08));
  };

  const braid = (g: THREE.Group, n: number, len: number, r0: number) => {
    for (let i = 0; i < n; i++) {
      const v = i / (n - 1);
      for (const s of [-1, 1]) {
        const b = ball(r0 * (1 - v * 0.45), hairM, 0.92, 1.2, 0.95, 10);
        at(b, s * r0 * 0.42 * (1 - v * 0.4) * (i % 2 ? 1 : 0.8), -v * len - (s > 0 ? (len / n) * 0.5 : 0), 0, 0, 0, s * 0.45);
        g.add(b);
      }
    }
    return -len;
  };

  const strands = (n: number, y1: number, spread: number, front: number, msy: number) => {
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const ph = front ? (i % 2 ? 1 : -1) * (front + R() * 0.55) : lerp(1.15, 2 * PI - 1.15, u);
      const y0 = 0.45 + R() * 0.35;
      const r = rx(y0 * H) + 0.05;
      const z = rz(y0 * H) + 0.05;
      const p0 = V(Math.sin(ph) * r, y0 * H, Math.cos(ph) * z);
      const r2 = 1.02 + R() * spread;
      const end = y1 - R() * msy;
      const p1 = V(Math.sin(ph) * r2 * 0.93, -0.15, Math.cos(ph) * (r2 * 0.95));
      const p2 = V(Math.sin(ph) * r2 + (R() - 0.5) * 0.1, lerp(-0.15, end, 0.55), Math.cos(ph) * r2 + (R() - 0.5) * 0.1);
      const p3 = V(Math.sin(ph) * r2 * 0.98 + (R() - 0.5) * 0.25, end, Math.cos(ph) * r2 + (R() - 0.5) * 0.2);
      head.add(tube(spline([p0, p1, p2, p3], 12), (v) => (front ? 0.017 : 0.058) * (1 - v * 0.75) + 0.004, hairM, 5));
    }
  };

  if (hs === 'choti') {
    const g = swingG(0.42, -0.55, 0.3);
    g.rotation.z = 0.05;
    const e = braid(g, 8, 1.8, 0.16);
    ribbon(g, e - 0.04, S0.hair.ribbon);
    if (S0.hair.gajra) {
      for (let i = 0; i < 12; i++) {
        const b = ball(0.05, mat({ color: '#fff6df' }), 1, 1, 1, 8);
        at(b, Math.sin(i * 2.4) * 0.15, -0.1 - i * 0.05, 0.12 + Math.cos(i * 2.4) * 0.05);
        g.add(b);
      }
    }
  } else if (hs === 'bikhra') {
    strands(46, -2.0, 0.18, 0, 0.9);
    strands(14, -1.3, 0.12, 0.65, 0.7);
  }

  // Headgear & Jewellery
  const hd = S0.head;
  if (hd && hd.type === 'pagdi') {
    const m = mat({ map: fabric(hd.motif || 'leheriya', hd.base, hd.accent, [5, 0.8]), roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = i % 2 ? 0.3 : -0.3;
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.8 - 0.05 * Math.abs(i - 2), 0.185, 10, 34), m);
      t.scale.set(1.02, 1.1, 1);
      at(t, 0, 0.56 + i * 0.075, -0.02, PI / 2 + 0.1, a * 0.55 * (1 - i * 0.1), 0);
      head.add(t);
    }
    head.add(at(ball(0.66, m, 1, 0.62, 1, 14), 0, 0.92, -0.04));
  }

  const jw = S0.jewel;
  const gM = gold();
  if (jw.jhumka) {
    for (const s of [-1, 1]) {
      const g = swingG(s * (rx(eY - 0.3) + 0.06), eY - 0.3, 0.04);
      g.add(at(ball(0.045, gM, 1, 1, 1, 8), 0, 0, 0));
      g.add(at(new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.13, 12, 1, true), gM), 0, -0.11, 0));
    }
  }

  // Body
  const L = 4.15;
  const neckY = L - 0.05;
  const headY = L + 0.86;
  const body = new THREE.Group();
  const D = S0.dress;
  const nar = 1;
  const dM = mat({ map: fabric(D.motif, D.base, D.accent, [6, 5]), roughness: 0.86, side: THREE.DoubleSide, rim: 0.3 });
  const flare = D.type === 'kurta' ? 1.02 : 1.22;
  const br = curve([
    [0, 1.02 * flare],
    [0.3, 0.93 * flare],
    [0.52, 0.8],
    [0.7, 0.79],
    [0.84, 0.8],
    [0.93, 0.52],
    [1, 0.27],
  ]);
  const bg = gridGeo(56, 36);
  const pl = D.type === 'kurta' ? 11 : 17;
  gridSet(
    bg,
    (u, v, o) => {
      const a = (u * 2 - 1) * PI;
      const y = v * L * 0.985;
      const p = 1 + 0.045 * Math.sin(a * pl) * smooth(0.62, 0.15, v) + 0.012 * Math.sin(a * pl * 1.7 + 1) * smooth(0.8, 0.3, v);
      const r = br(v) * nar * p;
      o[0] = Math.sin(a) * r;
      o[1] = y;
      o[2] = Math.cos(a) * r * 0.76;
    },
    true
  );
  body.add(new THREE.Mesh(bg, dM));

  const borderM = mat({
    map: fabric('patti', D.border, shade(D.border, 0.72).getStyle(), [30, 1]),
    roughness: 0.5,
    metalness: 0.15,
    rim: 0.4,
    rimColor: '#ffe0a0',
  });
  for (const [v, r] of [
    [0.035, 0.035],
    [0.085, 0.018],
  ]) {
    const p: THREE.Vector3[] = [];
    for (let i = 0; i <= 56; i++) {
      const a = (i / 56) * PI * 2;
      const q = 1 + 0.045 * Math.sin(a * pl);
      const k = br(v) * nar * q * 1.012;
      p.push(V(Math.sin(a) * k, v * L, Math.cos(a) * k * 0.76));
    }
    body.add(tube(p, r * 1.4, borderM, 6));
  }

  if (D.type === 'kurta') {
    // Mandarin collar + placket buttons
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.065, 8, 24), borderM);
    at(collar, 0, L * 0.96, 0, PI / 2, 0, 0);
    body.add(collar);
    for (let i = 0; i < 6; i++) {
      const v = 0.9 - i * 0.062;
      body.add(at(ball(0.036, gM, 1, 1, 1, 8), 0, v * L, br(v) * nar * 0.76 + 0.025));
    }
  } else if (D.type === 'saree') {
    const sg = gridGeo(12, 26);
    gridSet(sg, (u, v, o) => {
      const a = lerp(-0.95, 1.25, v);
      const t = lerp(0.5, 0.9, v) + (u - 0.5) * lerp(0.26, 0.17, v);
      const r = br(t) * nar * 1.05 + 0.02 + 0.012 * Math.sin(u * PI * 6);
      o[0] = Math.sin(-a) * r;
      o[1] = t * L;
      o[2] = Math.cos(a) * r * 0.8 + 0.02;
    });
    body.add(new THREE.Mesh(sg, mat({ map: fabric(D.motif, D.base, D.accent, [1.2, 4]), side: THREE.DoubleSide, roughness: 0.85 })));
  }

  body.add(at(cyl(0.255, 0.33, 0.62, skinM, 18), 0, L - 0.02, -0.05));
  if (jw.haar) {
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.19;
      body.add(
        at(
          ball(i === 0 ? 0.075 : 0.045, i === 0 ? mat({ color: '#b3121f', roughness: 0.2 }) : gM, 1, 1, 1, 8),
          Math.sin(a) * 0.5,
          L - 0.28 - 0.2 * Math.cos(a),
          Math.cos(a) * 0.52
        )
      );
    }
  }

  if (S0.wrap) {
    const wr = S0.wrap;
    const m = mat({ map: fabric(wr.motif || 'plain', wr.base, wr.accent || wr.base, [8, 1]), roughness: 0.9, rim: 0.4 });
    const n = wr.rolls || 3;
    for (let k = 0; k < n; k++) {
      const p: THREE.Vector3[] = [];
      const R0 = 0.5 + k * 0.115;
      const ph = R() * 6;
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * PI * 2;
        const w = 1 + 0.05 * Math.sin(a * 2 + ph) + 0.03 * Math.sin(a * 3 + k);
        p.push(
          V(
            Math.sin(a) * R0 * w,
            L + 0.1 - k * 0.185 + 0.06 * Math.sin(a + ph) - 0.1 * Math.cos(a) * (0.4 + k * 0.12),
            Math.cos(a) * R0 * w * 0.9
          )
        );
      }
      body.add(tube(p, (v) => 0.135 + 0.012 * Math.sin(v * 36 + k * 3), m, 10));
    }
  }

  // IK Arms & Hands
  const slM = mat({ map: fabric(D.motif, D.base, D.accent, [2, 3]), roughness: 0.85 });
  const arms = [-1, 1].map((s) => {
    const sh = V(s * 0.72 * nar, L * 0.845, 0.02);
    const geo = gridGeo(12, 16);
    const skin = gridGeo(10, 6);
    const m1 = new THREE.Mesh(geo, slM);
    const m2 = new THREE.Mesh(skin, skinM);
    m1.frustumCulled = m2.frustumCulled = false;
    body.add(m1, m2);
    const hand = makeHand(S0, skinM, s, jw, gM);
    body.add(hand.g);
    const cg = gridGeo(6, 20);
    const cuff = new THREE.Mesh(cg, borderM);
    cuff.frustumCulled = false;
    body.add(cuff);
    return { s, sh, geo, skin, hand, cuff };
  });

  const updateArm = (
    a: (typeof arms)[number],
    target: THREE.Vector3,
    curl: number | string,
    roll: number,
    el = 0.5
  ) => {
    const U = 1.03;
    const F = 1.03;
    const d = target.clone().sub(a.sh);
    let len = d.length();
    const mx = (U + F) * 0.985;
    if (len > mx) {
      d.multiplyScalar(mx / len);
      len = mx;
    }
    const wrist = a.sh.clone().add(d);
    const dir = d.clone().normalize();
    const h = Math.sqrt(Math.max(0, U * U - (len / 2) ** 2));
    const side = V(a.s * el, -1, -0.55).normalize();
    side.addScaledVector(dir, -side.dot(dir)).normalize();
    const elb = a.sh.clone().addScaledVector(dir, len / 2).addScaledVector(side, h);

    const top = a.sh.clone().add(V(-a.s * 0.22, 0.1, 0));
    const pts = spline([top, a.sh.clone().lerp(elb, 0.5), elb, elb.clone().lerp(wrist, 0.66)], 16);
    tubeSet(a.geo, pts, (v) => lerp(0.05, 1, smooth(0, 0.2, v)) * lerp(0.265, 0.215, v) + (v > 0.95 ? 0.02 : 0));

    const p2 = spline([elb.clone().lerp(wrist, 0.52), elb.clone().lerp(wrist, 0.8), wrist], 6);
    tubeSet(a.skin, p2, (v) => lerp(0.135, 0.105, v));

    const fd = wrist.clone().sub(elb).normalize();
    const c = elb.clone().lerp(wrist, 0.66);
    const bx = V(0, 0, 1).cross(fd).normalize();
    const by = fd.clone().cross(bx);
    const cp: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * PI * 2;
      cp.push(c.clone().addScaledVector(bx, Math.cos(t) * 0.235).addScaledVector(by, Math.sin(t) * 0.235));
    }
    tubeSet(a.cuff.geometry, cp, 0.03);

    a.hand.g.position.copy(wrist);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), fd);
    a.hand.g.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), roll));
    a.hand.curl(curl);
  };

  root.add(body, neckP);
  neckP.add(head);
  neckP.position.set(0, headY, 0);
  root.scale.setScalar(S0.scale);
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const mesh = o as THREE.Mesh;
      mesh.castShadow = mesh.castShadow !== false && !(mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial;
      mesh.receiveShadow = true;
    }
  });
  mouthMeshes.inn.castShadow = mouthMeshes.te.castShadow = mouthMeshes.to.castShadow = false;

  const T = (s: number, x: number, y: number, z: number) => arms[s < 0 ? 0 : 1].sh.clone().add(V(s * x, y, z));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const POSE: Record<string, any[][]> = {
    hang: [
      [0.14, -1.9, 0.14, 0.35, 1.5],
      [0.14, -1.9, 0.14, 0.35, 1.5],
    ],
    point: [
      [0.35, -0.05, 1.75, 'point', 0],
      [0.14, -1.85, 0.14, 0.35, 1.5],
    ],
    stop: [
      [0.35, 0.35, 1.1, 0.05, 0, 1.2],
      [0.14, -1.85, 0.14, 0.35, 1.5],
    ],
    wave: [
      [0.75, 0.95, 0.45, 0.05, 0, 1.2],
      [0.14, -1.85, 0.14, 0.35, 1.5],
    ],
    mouth: [
      [-0.3, 0.42, 0.98, 0.3, 3.0, 0.9],
      [0.14, -1.85, 0.14, 0.35, 1.5],
    ],
    chest: [
      [-0.42, -0.52, 0.86, 0.25, 3.1, 0.6],
      [0.14, -1.85, 0.14, 0.35, 1.5],
    ],
    scared: [
      [-0.22, 0.15, 0.98, 0.72, 3.1, 0.75],
      [-0.22, 0.02, 0.98, 0.72, 3.1, 0.75],
    ],
    reach: [
      [0.05, -0.1, 1.85, 0.45, 0, 0.4],
      [0.05, -0.1, 1.85, 0.45, 0, 0.4],
    ],
  };

  const ez = (x: number) => clamp(x) * clamp(x) * (3 - 2 * clamp(x));

  const apply = (a: CinemaApplyOpts) => {
    const t = a.t || 0;
    const sd = id.length * 1.7 + id.charCodeAt(0);
    const E0 = EXPR[a.expr || 'neutral'] || EXPR.neutral;
    const E1 = EXPR[a.exprTo || a.expr || 'neutral'] || E0;
    const ek = ez(a.exprMix ?? 0);
    const E = {
      bi: lerp(E0.brow[0], E1.brow[0], ek),
      bo: lerp(E0.brow[1], E1.brow[1], ek),
      lu: lerp(E0.lid[0], E1.lid[0], ek),
      ll: lerp(E0.lid[1], E1.lid[1], ek),
      ti: lerp(E0.tilt, E1.tilt, ek),
      sm: lerp(E0.smile, E1.smile, ek),
      op: lerp(E0.open, E1.open, ek),
      w: lerp(E0.w, E1.w, ek),
    };

    const per = 2.9 + ((sd * 13) % 10) / 8;
    const bt = (t + sd) % per;
    const bl = a.noBlink || ghost ? 0 : bt < 0.09 ? ez(bt / 0.09) : bt < 0.2 ? 1 - ez((bt - 0.09) / 0.11) : 0;

    const lk0 = a.look || [0, 0];
    const lk1 = a.lookTo || lk0;
    const lmk = ez(a.lookMix ?? 0);
    const dart = 0.045 * Math.sign(Math.sin(t * 1.9 + sd));
    const gy = lerp(lk0[0], lk1[0], lmk) + dart * 0.6;
    const gx = lerp(lk0[1], lk1[1], lmk);

    for (const e of eyes) {
      e.gz.rotation.set(-gx * 0.55, gy * 0.62 - e.s * 0.07 * (1 - Math.abs(gy)), 0);
      e.up.rotation.x = -lerp(E.lu + gx * 0.22, -0.36, bl);
      e.lo.rotation.x = lerp(E.ll - gx * 0.06, 0.4, bl);
      e.g.rotation.z = -e.s * E.ti;
    }

    const talk = Boolean(a.vis && a.vis[0] > 0.02);
    for (const b of brows) {
      const p: THREE.Vector3[] = [];
      const arch = 0.055 + 0.02 * (1 - E.bi * 3);
      for (let i = 0; i <= 14; i++) {
        const q = i / 14;
        const x = b.s * lerp(0.115, 0.56, q);
        const y =
          eY +
          0.285 +
          arch * Math.sin(PI * Math.min(1, q * 0.86 + 0.05)) +
          lerp(E.bi, E.bo, q) -
          (q > 0.7 ? (q - 0.7) * 0.22 : 0) +
          (talk ? 0.014 * Math.sin(t * 5.5) : 0) -
          bl * 0.012;
        p.push(V(x, y, surf(x, y) + 0.01));
      }
      tubeSet(b.g, p, (v) => S0.brows.thick * (0.04 * Math.pow(Math.sin(PI * clamp(v * 0.8 + 0.14)), 0.8) + 0.004), { flat: 0.5 });
    }

    const v = a.vis;
    if (v) {
      updateMouth(
        Math.max(v[0] * (1 + 0.25 * E.op), E.op * 0.25 * (v[0] > 0.02 ? 1 : 0.3)),
        E.sm * 0.8 * (1 - v[2] * 0.7),
        lerp(E.w, 1, 0.4) * v[1],
        v[2]
      );
    } else {
      updateMouth(E.op, E.sm, E.w, 0);
    }

    const h0 = a.head || [0, 0, 0];
    const h1 = a.headTo || h0;
    const hk = ez(a.headMix ?? 0);
    const hh = [lerp(h0[0], h1[0], hk), lerp(h0[1], h1[1], hk), lerp(h0[2], h1[2], hk)];
    const shk = a.shake ? a.shake * Math.sin(t * 41) * 0.025 : 0;
    const nod = v ? v[0] * 0.06 : 0;
    head.rotation.set(
      -hh[1] + 0.022 * wob(t, sd) + nod,
      hh[0] + 0.035 * wob(t * 0.8, sd + 2) + shk,
      -hh[2] + 0.025 * wob(t * 0.7, sd + 4),
      'YXZ'
    );
    const piv = V(0, -0.78, -0.1);
    head.position.copy(piv.clone().sub(piv.clone().applyEuler(head.rotation)));
    head.position.y += 0.012 * Math.sin(t * 2.4 + sd);
    head.updateMatrix();

    const wk = a.walking || 0;
    const walkSway = wk * Math.sin(t * 6.5) * 0.055;
    const walkLean = wk * 0.07;
    body.rotation.set((a.lean || 0) + walkLean, wk * Math.sin(t * 6.5) * 0.08, 0.012 * wob(t * 0.6, sd) + walkSway);
    body.updateMatrix();
    neckP.position.set(0, headY, 0).applyMatrix4(body.matrix);

    swing.forEach((g, i) => {
      g.rotation.z = (g.userData.z ?? (g.userData.z = g.rotation.z)) + 0.06 * Math.sin(t * 2.5 + i * 2) - head.rotation.z * 0.7;
      g.rotation.x = 0.06 * Math.sin(t * 2.0 + i) - head.rotation.x * 0.7;
    });

    const P0 = POSE[a.pose || 'hang'] || POSE.hang;
    const P1 = POSE[a.poseTo || a.pose || 'hang'] || P0;
    const pk = ez(a.poseMix ?? 0);
    arms.forEach((A, i) => {
      const p = P0[i];
      const q = P1[i];
      const w = (j: number) => lerp((p[j] as number) ?? 0.5, (q[j] as number) ?? 0.5, pk);
      const wv = (a.poseTo || a.pose) === 'wave' && i === 0 ? 0.22 * Math.sin(t * 9) : 0;
      const tr = (a.tremble || 0) * 0.03 * Math.sin(t * 47 + i);
      const walkSwingZ = wk * Math.sin(t * 6.5 + i * PI) * 0.65;
      const tgt = T(A.s, w(0) + wv + tr, w(1) + 0.025 * Math.sin(t * 2.2 + i) + tr, w(2) + walkSwingZ);
      const curl = pk > 0.5 ? q[3] : p[3];
      updateArm(A, tgt, curl as number | string, lerp((p[4] as number) || 0, (q[4] as number) || 0, pk), w(5));
    });
  };

  apply({ t: 0 });
  return {
    id,
    root,
    head,
    body,
    headY,
    neckY,
    headWorld: () => V(0, headY * S0.scale, 0).applyQuaternion(root.quaternion).add(root.position),
    apply,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function makeHand(S: any, skinM: THREE.Material, s: number, jw: any, gM: THREE.Material) {
  const g = new THREE.Group();
  const k = new THREE.Group();
  k.scale.setScalar((S.gender === 'm' ? 1.12 : 1) * 1.12);
  g.add(k);
  k.add(at(ball(0.155, skinM, 0.98, 1.18, 0.5, 10), 0, 0.17, 0));

  const F: [THREE.Group, THREE.Group][] = [];
  const seg = (r: number, l: number) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 8), skinM);
    m.position.y = l / 2;
    return m;
  };
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    at(f, (i - 1.5) * 0.076, 0.315 - Math.abs(i - 1.4) * 0.018, 0, 0, 0, -(i - 1.5) * 0.1);
    const l = [0.115, 0.135, 0.125, 0.095][i];
    const a = new THREE.Group();
    const b = new THREE.Group();
    a.add(seg(0.043, l));
    b.position.y = l;
    b.add(seg(0.04, l * 0.9));
    a.add(b);
    f.add(a);
    k.add(f);
    F.push([a, b]);
  }
  const th = new THREE.Group();
  at(th, -s * 0.125, 0.12, 0.02, 0, 0, s * 0.75);
  const ta = new THREE.Group();
  ta.add(seg(0.047, 0.11));
  const tb = new THREE.Group();
  tb.position.y = 0.11;
  tb.add(seg(0.042, 0.09));
  ta.add(tb);
  th.add(ta);
  k.add(th);

  if (jw.bangles && S.gender === 'f') {
    for (let i = 0; i < 4; i++) {
      g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.017, 6, 20), gM), 0, -0.05 - i * 0.042, 0, PI / 2, 0, 0));
    }
  }

  return {
    g,
    curl: (c: number | string) => {
      F.forEach(([a, b], i) => {
        const v = c === 'point' ? (i === (s < 0 ? 3 : 0) ? 0.05 : 1) : (c as number);
        a.rotation.x = v * 1.35;
        b.rotation.x = v * 1.6;
      });
      const v = c === 'point' ? 0.9 : (c as number);
      ta.rotation.set(v * 0.6, 0, -s * v * 0.5);
      tb.rotation.x = v * 0.6;
    },
  };
}
