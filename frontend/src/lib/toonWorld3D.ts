import * as THREE from 'three';

export interface ArticulatedChar {
  group: THREE.Group;
  head: THREE.Group;
  mouth: THREE.Mesh;
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  archetype: 'young_male' | 'female' | 'old_male';
}

export function detectArchetype(id = '', name = ''): 'young_male' | 'female' | 'old_male' {
  const k = `${id} ${name}`.toLowerCase();
  if (/riya|girl|female|maa|dadi|woman|lady|sister|beti|chudail/.test(k)) return 'female';
  if (/budha|baba|old|villain|shadow|bhoot|ghost|chacha|uncle|waiter|dhaba|monster/.test(k)) return 'old_male';
  return 'young_male';
}

export function buildArticulatedCharacter(archetype: 'young_male' | 'female' | 'old_male'): ArticulatedChar {
  const group = new THREE.Group();

  const skinColor = archetype === 'old_male' ? 0xc7926f : archetype === 'female' ? 0xdba47c : 0xd59870;
  const shirtColor = archetype === 'old_male' ? 0xd9d2c5 : archetype === 'female' ? 0xd9962b : 0x267978;
  const pantColor = archetype === 'old_male' ? 0x4b433b : archetype === 'female' ? 0x7b2530 : 0x4d3c2f;
  const hairColor = archetype === 'old_male' ? 0xd8d8d8 : 0x181311;

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.55 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const pantMat = new THREE.MeshStandardMaterial({ color: pantColor, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2b1e16, roughness: 0.9 });

  // Legs with hip pivots
  function makeLeg(x: number) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.82, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.74, 12), pantMat);
    leg.position.y = -0.37;
    leg.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.24), shoeMat);
    foot.position.set(0, -0.76, 0.05);
    pivot.add(leg, foot);
    return pivot;
  }
  const legL = makeLeg(-0.14);
  const legR = makeLeg(0.14);
  group.add(legL, legR);

  // Pelvis + Torso (Kurta)
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 14), pantMat);
  hips.position.y = 0.85;
  group.add(hips);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.76, 16), shirtMat);
  torso.position.y = 1.28;
  torso.castShadow = true;
  group.add(torso);

  // Collar / Dupatta / Shawl detail
  if (archetype === 'female') {
    const dupatta = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 8, 18), new THREE.MeshStandardMaterial({ color: 0x8f2431, roughness: 0.75 }));
    dupatta.rotation.x = Math.PI * 0.42;
    dupatta.rotation.z = 0.25;
    dupatta.position.set(0, 1.48, 0.04);
    group.add(dupatta);
  } else if (archetype === 'old_male') {
    const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 0.35, 14), new THREE.MeshStandardMaterial({ color: 0x3b2c26, roughness: 0.85 }));
    shawl.position.y = 1.48;
    group.add(shawl);
  } else {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 14), new THREE.MeshStandardMaterial({ color: 0x1a5857, roughness: 0.7 }));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.65;
    group.add(collar);
  }

  // Arms with shoulder pivots
  function makeArm(x: number) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.56, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.34, 10), shirtMat);
    sleeve.position.y = -0.17;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.30, 10), skinMat);
    forearm.position.y = -0.45;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), skinMat);
    hand.position.y = -0.62;
    pivot.add(sleeve, forearm, hand);
    return pivot;
  }
  const armL = makeArm(-0.32);
  const armR = makeArm(0.32);
  group.add(armL, armR);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 10), skinMat);
  neck.position.y = 1.72;
  group.add(neck);

  // Expressive Cartoon Head Group
  const head = new THREE.Group();
  head.position.set(0, 2.02, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.31, 22, 22), skinMat);
  cranium.scale.set(0.95, 1.05, 0.96);
  cranium.castShadow = true;
  head.add(cranium);

  // Ears & Nose
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), skinMat);
  earL.position.set(-0.29, -0.02, 0);
  const earR = earL.clone();
  earR.position.x = 0.29;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
  nose.scale.set(0.85, 1.15, 1.2);
  nose.position.set(0, -0.03, 0.29);
  head.add(earL, earR, nose);

  // Stylized Eyes (Sclera + Pupil + Catchlight)
  function makeEye(x: number) {
    const eg = new THREE.Group();
    eg.position.set(x, 0.05, 0.255);
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), new THREE.MeshStandardMaterial({ color: 0xf9f6f0, roughness: 0.2 }));
    sclera.scale.set(1, 1.12, 0.65);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), new THREE.MeshBasicMaterial({ color: 0x161210 }));
    pupil.position.set(0, 0, 0.032);
    const gleam = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    gleam.position.set(0.016, 0.018, 0.06);
    eg.add(sclera, pupil, gleam);
    return eg;
  }
  const eyeL = makeEye(-0.105);
  const eyeR = makeEye(0.105);
  head.add(eyeL, eyeR);

  // Expressive Eyebrows
  const browMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.03), browMat);
  browL.position.set(-0.11, 0.145, 0.275);
  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.03), browMat);
  browR.position.set(0.11, 0.145, 0.275);
  head.add(browL, browR);

  // Articulated Mouth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.04), new THREE.MeshBasicMaterial({ color: 0x451818 }));
  mouth.position.set(0, -0.135, 0.275);
  head.add(mouth);

  // Hair / Braid / Turban + Beard
  if (archetype === 'old_male') {
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.10, 10, 18), new THREE.MeshStandardMaterial({ color: 0xb85c2e, roughness: 0.85 }));
    turban.rotation.x = Math.PI / 2;
    turban.position.set(0, 0.21, -0.02);
    const turbanTop = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 10), new THREE.MeshStandardMaterial({ color: 0xa44e24, roughness: 0.85 }));
    turbanTop.scale.set(1, 0.65, 1);
    turbanTop.position.set(0, 0.26, -0.02);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.28, 12), hairMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.22, 0.17);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.06), hairMat);
    stache.position.set(0, -0.095, 0.28);
    head.add(turban, turbanTop, beard, stache);
  } else if (archetype === 'female') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairCap.position.y = 0.03;
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.55, 10), hairMat);
    braid.position.set(0.12, -0.28, -0.18);
    braid.rotation.z = 0.18;
    const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), new THREE.MeshBasicMaterial({ color: 0xcc2222 }));
    bindi.position.set(0, 0.12, 0.305);
    head.add(hairCap, braid, bindi);
  } else {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hairCap.position.y = 0.04;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 8), hairMat);
    tuft.position.set(0.05, 0.31, 0.14);
    tuft.rotation.x = 0.45;
    head.add(hairCap, tuft);
  }

  group.add(head);
  if (archetype === 'female') group.scale.set(0.93, 0.93, 0.93);
  if (archetype === 'old_male') {
    torso.rotation.x = 0.08;
    head.position.z = 0.05;
  }

  return { group, head, mouth, browL, browR, eyeL, eyeR, armL, armR, legL, legR, archetype };
}

export function applyExpression(char: ArticulatedChar, expr: string) {
  const e = (expr || 'neutral').toLowerCase();
  if (e === 'angry') {
    char.browL.rotation.z = -0.35;
    char.browR.rotation.z = 0.35;
    char.browL.position.y = 0.13;
    char.browR.position.y = 0.13;
  } else if (e === 'scared' || e === 'worried') {
    char.browL.rotation.z = 0.32;
    char.browR.rotation.z = -0.32;
    char.browL.position.y = 0.165;
    char.browR.position.y = 0.165;
  } else {
    char.browL.rotation.z = 0;
    char.browR.rotation.z = 0;
    char.browL.position.y = 0.145;
    char.browR.position.y = 0.145;
  }
}

export function buildAtmosphericSet(scene: THREE.Scene) {
  scene.fog = new THREE.FogExp2(0x0b1220, 0.045);

  const amb = new THREE.AmbientLight(0x556a8c, 0.85);
  scene.add(amb);

  const moonLight = new THREE.DirectionalLight(0x9bc4ff, 1.15);
  moonLight.position.set(5, 9, 5);
  scene.add(moonLight);

  const rimLight = new THREE.DirectionalLight(0xff9c54, 0.65);
  rimLight.position.set(-6, 4, -5);
  scene.add(rimLight);

  const lanternLight = new THREE.PointLight(0xffa73d, 3.2, 13, 1.4);
  lanternLight.position.set(-2.3, 2.55, 0.9);
  scene.add(lanternLight);

  // Full Moon in night sky
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xeaf2ff })
  );
  moon.position.set(5.5, 6.8, -14);
  scene.add(moon);

  // Ground + Dirt Highway Road
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x1c261d, roughness: 0.96 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(45, 45), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 28),
    new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.92 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 2.5);
  scene.add(road);

  // Rustic Indian Dhaba / Village House
  const dhaba = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x624d3b, roughness: 0.92 });
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 2.6), wallMat);
  mainWall.position.set(0.4, 1.25, -3.8);
  dhaba.add(mainWall);

  // Sloped tile roof
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 1.35, 4),
    new THREE.MeshStandardMaterial({ color: 0x703422, roughness: 0.85 })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0.4, 3.15, -3.8);
  dhaba.add(roof);

  // Warm glowing doorway + window
  const doorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.75),
    new THREE.MeshBasicMaterial({ color: 0xffb347 })
  );
  doorGlow.position.set(0.4, 0.95, -2.48);
  const winGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.7),
    new THREE.MeshBasicMaterial({ color: 0xffa030 })
  );
  winGlow.position.set(-1.1, 1.45, -2.48);
  const winGlow2 = winGlow.clone();
  winGlow2.position.x = 1.9;
  dhaba.add(doorGlow, winGlow, winGlow2);

  // Porch wooden pillars
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x45301f, roughness: 0.9 });
  [-1.8, 2.6].forEach((px) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8), pillarMat);
    p.position.set(px, 1.2, -2.1);
    dhaba.add(p);
  });
  scene.add(dhaba);

  // Foreground Wooden Dhaba Table + Steel Thaali
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.65), pillarMat);
  tableTop.position.set(0.05, 0.78, 0.95);
  const thaali = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0xc9cdd4, metalness: 0.75, roughness: 0.25 }));
  thaali.position.set(0.05, 0.84, 0.95);
  scene.add(tableTop, thaali);

  // Wooden Lantern Post + Brass Lantern
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.0, 8), pillarMat);
  post.position.set(-2.3, 1.5, 0.6);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), pillarMat);
  arm.position.set(-2.1, 2.85, 0.6);
  const lanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 10), new THREE.MeshBasicMaterial({ color: 0xffc864 }));
  lanternBody.position.set(-1.9, 2.55, 0.6);
  scene.add(post, arm, lanternBody);

  // Stylized Banyan / Forest Trees
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x193824, roughness: 0.9 });
  [[-4.8, -2.2, 1.1], [4.5, -2.6, 1.25], [-5.5, -6.5, 1.4], [5.8, -6.2, 1.3]].forEach(([tx, tz, sc]) => {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 3.2, 8), trunkMat);
    trunk.position.y = 1.6;
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), leafMat);
    crown1.position.set(0, 3.5, 0);
    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), leafMat);
    crown2.position.set(0.85, 3.1, 0.35);
    t.add(trunk, crown1, crown2);
    t.position.set(tx, 0, tz);
    t.scale.setScalar(sc);
    scene.add(t);
  });

  // Floating Fireflies
  const fireflyCount = 45;
  const fPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    fPos[i * 3] = (Math.random() - 0.5) * 14;
    fPos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
    fPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fireflies = new THREE.Points(fGeo, new THREE.PointsMaterial({ color: 0xffe07d, size: 0.09, transparent: true, opacity: 0.85 }));
  scene.add(fireflies);

  return { moonLight, lanternLight, groundMat, fireflies };
}
