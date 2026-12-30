import * as THREE from 'three';

export { THREE };

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const gauss = (x: number, s: number) => Math.exp(-(x * x) / (s * s));

export function rng(seed: string | number): () => number {
  let s = 0;
  for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const wob = (t: number, seed = 0) =>
  Math.sin(t * 1.13 + seed * 7.1) * 0.5 +
  Math.sin(t * 2.37 + seed * 3.3) * 0.3 +
  Math.sin(t * 0.61 + seed) * 0.4;

export function curve(k: [number, number][]): (x: number) => number {
  const n = k.length;
  const up = k[0][0] < k[n - 1][0];
  const K = up ? k : [...k].reverse();
  return (x: number) => {
    if (x <= K[0][0]) return K[0][1];
    if (x >= K[n - 1][0]) return K[n - 1][1];
    let i = 0;
    while (x > K[i + 1][0]) i++;
    const a = K[i];
    const b = K[i + 1];
    const h = b[0] - a[0];
    const t = (x - a[0]) / h;
    const m = (j: number) => {
      if (j <= 0 || j >= n - 1) return 0;
      return (K[j + 1][1] - K[j - 1][1]) / (K[j + 1][0] - K[j - 1][0]);
    };
    const m0 = i === 0 ? (b[1] - a[1]) / h : m(i);
    const m1 = i === n - 2 ? (b[1] - a[1]) / h : m(i + 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * a[1] +
      (t3 - 2 * t2 + t) * h * m0 +
      (-2 * t3 + 3 * t2) * b[1] +
      (t3 - t2) * h * m1
    );
  };
}

export const shade = (hex: string | number | THREE.Color, f: number) => {
  const c = new THREE.Color(hex);
  return c.multiplyScalar(f);
};

export interface RimMatOptions extends THREE.MeshStandardMaterialParameters {
  rim?: number;
  rimColor?: string | number;
}

export function mat(o: RimMatOptions = {}): THREE.MeshStandardMaterial {
  const { rim = 0.35, rimColor = '#9db4ff', ...p } = o;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, ...p });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: rim };
    s.uniforms.uRimC = { value: new THREE.Color(rimColor) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;\nuniform vec3 uRimC;')
      .replace(
        '#include <opaque_fragment>',
        'float rf=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);outgoingLight+=uRimC*rf*uRim*(.25+diffuseColor.rgb)*(.5+.5*normal.y);\n#include <opaque_fragment>'
      );
  };
  m.customProgramCacheKey = () => 'cinema_rim_v3';
  return m;
}

export const glow = (c: string | number, k = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  m.toneMapped = false;
  return m;
};

export const gold = () =>
  mat({
    color: '#d9a13b',
    metalness: 0.55,
    roughness: 0.35,
    rim: 0.5,
    rimColor: '#ffe2a0',
    emissive: '#3a2205',
    emissiveIntensity: 0.6,
  });

export function gridGeo(nu: number, nv: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const N = (nu + 1) * (nv + 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const uv = new Float32Array(N * 2);
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const k = j * (nu + 1) + i;
      uv[k * 2] = i / nu;
      uv[k * 2 + 1] = j / nv;
      if (i < nu && j < nv) {
        const a = k;
        const b = k + 1;
        const c = k + nu + 1;
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData = { nu, nv };
  return g;
}

export function gridSet(
  g: THREE.BufferGeometry,
  fn: (u: number, v: number, o: number[], i: number, j: number) => void,
  seamU = false
): THREE.BufferGeometry {
  const { nu, nv } = g.userData as { nu: number; nv: number };
  const p = g.attributes.position as THREE.BufferAttribute;
  const o = [0, 0, 0];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      fn(i / nu, j / nv, o, i, j);
      p.setXYZ(j * (nu + 1) + i, o[0], o[1], o[2]);
    }
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  if (seamU) {
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let j = 0; j <= nv; j++) {
      const a = j * (nu + 1);
      const b = a + nu;
      const x = n.getX(a) + n.getX(b);
      const y = n.getY(a) + n.getY(b);
      const z = n.getZ(a) + n.getZ(b);
      const l = Math.hypot(x, y, z) || 1;
      n.setXYZ(a, x / l, y / l, z / l);
      n.setXYZ(b, x / l, y / l, z / l);
    }
  }
  g.computeBoundingSphere();
  return g;
}

const _t = V();
const _n = V();
const _b = V();

export function tubeSet(
  g: THREE.BufferGeometry,
  pts: THREE.Vector3[],
  rad: number | ((v: number) => number),
  o: { flat?: number; up?: THREE.Vector3 } = {}
): THREE.BufferGeometry {
  const { flat = 1, up = V(0, 0, 1) } = o;
  const n = pts.length - 1;
  const F = pts.map((_, i) => {
    _t.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    _n.copy(up).addScaledVector(_t, -up.dot(_t));
    if (_n.lengthSq() < 1e-5) _n.set(1, 0, 0).addScaledVector(_t, -_t.x);
    _n.normalize();
    _b.crossVectors(_t, _n);
    return [_n.clone(), _b.clone()];
  });
  return gridSet(
    g,
    (u, v, q, _i, j) => {
      const a = u * Math.PI * 2;
      const p = pts[j];
      const r = typeof rad === 'function' ? rad(v) : rad;
      const c = Math.cos(a) * r * flat;
      const s = Math.sin(a) * r;
      const f = F[j];
      q[0] = p.x + f[0].x * c + f[1].x * s;
      q[1] = p.y + f[0].y * c + f[1].y * s;
      q[2] = p.z + f[0].z * c + f[1].z * s;
    },
    true
  );
}

export function tube(
  pts: THREE.Vector3[],
  rad: number | ((v: number) => number),
  m: THREE.Material,
  seg = 10,
  o?: { flat?: number; up?: THREE.Vector3 }
): THREE.Mesh {
  const g = gridGeo(seg, pts.length - 1);
  tubeSet(g, pts, rad, o);
  return new THREE.Mesh(g, m);
}

export function spline(pts: THREE.Vector3[], n = 16): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(pts).getPoints(n);
}

export function ball(r: number, m: THREE.Material, sx = 1, sy = 1, sz = 1, seg = 18): THREE.Mesh {
  const b = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, (seg * 0.7) | 0)), m);
  b.scale.set(sx, sy, sz);
  return b;
}

export function box(w: number, h: number, d: number, m: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
}

export function cyl(a: number, b: number, h: number, m: THREE.Material, s = 18): THREE.Mesh {
  return new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, s), m);
}

export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

const texCache: Record<string, THREE.CanvasTexture> = {};

export function canvasTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, r: () => number) => void,
  rep?: [number, number]
): THREE.CanvasTexture {
  const k = key + (rep ? rep.join(',') : '');
  if (texCache[k]) return texCache[k];
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  draw(x, w, h, rng(key));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (rep) t.repeat.set(rep[0], rep[1]);
  return (texCache[k] = t);
}

export function speckle(
  x: CanvasRenderingContext2D,
  w: number,
  h: number,
  r: () => number,
  n: number,
  a: number,
  s = 3
) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() > 0.5 ? `rgba(255,240,220,${a * r()})` : `rgba(0,0,0,${a * r()})`;
    x.beginPath();
    x.ellipse(r() * w, r() * h, s * r() * 3 + 0.5, s * r() * 2 + 0.5, r() * 3, 0, 7);
    x.fill();
  }
}

const col = (c: string, f: number) => '#' + shade(c, f).getHexString();

export function fabric(motif: string, base: string, accent: string, rep: [number, number] = [6, 6]): THREE.CanvasTexture {
  return canvasTex(
    `f_${motif}_${base}_${accent}`,
    256,
    256,
    (x, w, h, r) => {
      x.fillStyle = base;
      x.fillRect(0, 0, w, h);
      x.globalAlpha = 0.045;
      for (let i = 0; i < h; i += 3) {
        x.fillStyle = i % 6 ? '#000' : '#fff';
        x.fillRect(0, i, w, 1);
      }
      for (let i = 0; i < w; i += 3) {
        x.fillStyle = i % 6 ? '#000' : '#fff';
        x.fillRect(i, 0, 1, h);
      }
      x.globalAlpha = 1;
      x.fillStyle = x.strokeStyle = accent;
      x.lineWidth = 5;
      const buti = (cx: number, cy: number, s: number) => {
        x.save();
        x.translate(cx, cy);
        x.scale(s, s);
        x.beginPath();
        x.moveTo(0, 30);
        x.bezierCurveTo(-34, 20, -22, -20, 8, -32);
        x.bezierCurveTo(2, -14, 26, -4, 20, 12);
        x.bezierCurveTo(16, 28, 6, 30, 0, 30);
        x.lineWidth = 5;
        x.stroke();
        x.beginPath();
        x.arc(0, 8, 7, 0, 7);
        x.fill();
        x.restore();
      };
      if (motif === 'buti') {
        buti(64, 64, 1);
        buti(192, 192, 1);
      } else if (motif === 'phool') {
        for (const [cx, cy] of [
          [64, 64],
          [192, 192],
        ]) {
          for (let i = 0; i < 6; i++) {
            x.beginPath();
            x.ellipse(cx + Math.cos(i * 1.047) * 17, cy + Math.sin(i * 1.047) * 17, 13, 8, i * 1.047, 0, 7);
            x.fill();
          }
          x.fillStyle = base;
          x.beginPath();
          x.arc(cx, cy, 7, 0, 7);
          x.fill();
          x.fillStyle = accent;
        }
      } else if (motif === 'bandhani') {
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 8; j++) {
            x.beginPath();
            x.arc(i * 32 + 16 + (j % 2) * 16, j * 32 + 16, (i + j) % 3 ? 4 : 7, 0, 7);
            x.lineWidth = 3;
            x.stroke();
          }
      } else if (motif === 'leheriya') {
        x.lineWidth = 9;
        for (let k = -1; k < 8; k++) {
          x.beginPath();
          for (let i = 0; i <= 16; i++) {
            const px = i * 16;
            const py = k * 42 + (i % 4 < 2 ? i % 4 : 4 - (i % 4)) * 13;
            if (i) x.lineTo(px, py);
            else x.moveTo(px, py);
          }
          x.stroke();
        }
      } else if (motif === 'checks') {
        x.globalAlpha = 0.55;
        for (let i = 0; i < 4; i++) {
          x.fillRect(i * 64 + 20, 0, 14, h);
          x.fillRect(0, i * 64 + 20, w, 14);
        }
        x.globalAlpha = 1;
      } else if (motif === 'patti') {
        for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 24, 0, 12, h);
      } else if (motif === 'polka') {
        for (const [cx, cy] of [
          [64, 64],
          [192, 192],
        ]) {
          x.beginPath();
          x.arc(cx, cy, 24, 0, 7);
          x.fill();
        }
      }
      speckle(x, w, h, r, 140, 0.05);
    },
    rep
  );
}

export const brick = (a = '#8c3f2a', m = '#3a1a14', rep: [number, number] = [2, 2]) =>
  canvasTex(
    'brick' + a + m,
    512,
    512,
    (x, w, h, r) => {
      x.fillStyle = m;
      x.fillRect(0, 0, w, h);
      for (let j = 0; j < 12; j++) {
        for (let i = -1; i < 7; i++) {
          const bw = w / 6;
          const bh = h / 12;
          const px = i * bw + (j % 2) * (bw / 2);
          const py = j * bh;
          const f = 0.72 + ((((i * 7 + j * 13 + (i < 0 ? 42 : 0)) % 9) + 9) % 9) * 0.055;
          x.fillStyle = col(a, f);
          x.beginPath();
          x.roundRect(px + 2, py + 2, bw - 4, bh - 4, 4);
          x.fill();
          x.fillStyle = 'rgba(255,220,180,.08)';
          x.fillRect(px + 4, py + 3, bw - 8, 3);
        }
      }
      speckle(x, w, h, r, 900, 0.13, 2.5);
    },
    rep
  );

export const plaster = (a = '#2f7f86', rep: [number, number] = [1, 1]) =>
  canvasTex(
    'pl' + a,
    512,
    512,
    (x, w, h, r) => {
      x.fillStyle = a;
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) {
        const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
        x.save();
        x.translate(r() * w, r() * h);
        const s = 25 + r() * 90;
        x.scale(s, s * (0.4 + r()));
        const d = r() > 0.5 ? '255,250,230' : '0,10,20';
        g.addColorStop(0, `rgba(${d},.10)`);
        g.addColorStop(1, `rgba(${d},0)`);
        x.fillStyle = g;
        x.fillRect(-1, -1, 2, 2);
        x.restore();
      }
      x.strokeStyle = 'rgba(0,0,0,.35)';
      x.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        let px = r() * w;
        let py = r() * h;
        x.beginPath();
        x.moveTo(px, py);
        for (let k = 0; k < 6; k++) x.lineTo((px += (r() - 0.5) * 35), (py += r() * 25));
        x.stroke();
      }
      speckle(x, w, h, r, 1000, 0.09, 2);
    },
    rep
  );

export const wood = (a = '#5b3018', rep: [number, number] = [1, 1]) =>
  canvasTex(
    'wd' + a,
    256,
    512,
    (x, w, h, r) => {
      for (let i = 0; i < 4; i++) {
        x.fillStyle = col(a, 0.8 + r() * 0.4);
        x.fillRect(i * 64, 0, 64, h);
        x.fillStyle = 'rgba(0,0,0,.6)';
        x.fillRect(i * 64, 0, 3, h);
      }
      for (let i = 0; i < 120; i++) {
        x.strokeStyle = r() > 0.4 ? 'rgba(0,0,0,.20)' : 'rgba(255,210,150,.11)';
        x.lineWidth = 1 + r() * 2;
        const px = r() * w;
        const py = r() * h;
        x.beginPath();
        x.moveTo(px, py);
        x.bezierCurveTo(px + 5, py + 50, px - 5, py + 100, px + 2, py + 90 + r() * 140);
        x.stroke();
      }
      speckle(x, w, h, r, 300, 0.12);
    },
    rep
  );

export const stone = (a = '#5f5a55', rep: [number, number] = [2, 2]) =>
  canvasTex(
    'st' + a,
    512,
    512,
    (x, w, h, r) => {
      x.fillStyle = col(a, 0.35);
      x.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++) {
        for (let i = -1; i < 4; i++) {
          const s = 128;
          const px = i * s + (j % 2) * 64;
          const py = j * s;
          x.fillStyle = col(a, 0.8 + ((((i + 4) % 4) * 5 + j * 3) % 7) * 0.06);
          x.beginPath();
          x.roundRect(px + 3, py + 3, s - 6, s - 6, 8);
          x.fill();
        }
      }
      speckle(x, w, h, r, 1200, 0.12, 3);
    },
    rep
  );

export const mitti = (a = '#7a4a2c', rep: [number, number] = [2, 2]) =>
  canvasTex(
    'mi' + a,
    512,
    512,
    (x, w, h, r) => {
      x.fillStyle = a;
      x.fillRect(0, 0, w, h);
      speckle(x, w, h, r, 1800, 0.14, 4);
      x.strokeStyle = 'rgba(255,220,170,.10)';
      for (let i = 0; i < 90; i++) {
        x.lineWidth = 1 + r() * 1.5;
        x.beginPath();
        x.arc(r() * w, r() * h, 12 + r() * 35, r() * 6, r() * 6 + 1);
        x.stroke();
      }
    },
    rep
  );

export function glowSprite(color: string, size: number, op = 0.8): THREE.Sprite {
  const t = canvasTex('gl' + color, 128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    const m = new THREE.Color(color).getStyle().match(/\d+/g);
    const c = m ? m.join(',') : '255,180,100';
    g.addColorStop(0, `rgba(${c},1)`);
    g.addColorStop(0.25, `rgba(${c},.45)`);
    g.addColorStop(1, `rgba(${c},0)`);
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: t,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: op,
    })
  );
  s.scale.set(size, size, 1);
  return s;
}
