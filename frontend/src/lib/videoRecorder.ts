import * as THREE from 'three';
import { SceneItem } from './api';
import {
  V,
  clamp,
  lerp,
  wob,
  rng,
  ball,
  glow,
  makeCinemaChar,
  ARCHETYPE_SPECS,
  detectArchetype,
  CharacterArchetype,
  CinemaChar,
  SETS,
  LIGHT_MOODS,
  resolveSetKey,
  resolveLightKey,
  SetKey,
} from './toonWorld3D';

export interface SceneAudioClip {
  scene: number;
  audioBase64: string | null;
  mimeType?: string;
  playbackRate?: number;
  detune?: number;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

const ez = (x: number) => {
  const c = clamp(x);
  return c * c * (3 - 2 * c);
};

function drawCinemaCaptions(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  height: number,
  alpha: number
) {
  if (!text || alpha <= 0.05) return;
  const wide = width > height;
  const scale = Math.min(width, height) / 1080;
  const fs = Math.round((wide ? 48 : 54) * scale);
  const maxW = width * (wide ? 0.82 : 0.86);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${fs}px "IBM Plex Sans", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  const words = text.trim().split(/\s+/);
  const rows: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      rows.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) rows.push(line);
  const shown = rows.slice(0, 3);

  const yBase = (wide ? 0.86 : 0.77) * height - ((shown.length - 1) * fs * 1.2) / 2;
  shown.forEach((row, i) => {
    const y = yBase + i * fs * 1.22;
    ctx.lineWidth = Math.max(4, 10 * scale);
    ctx.strokeStyle = '#0c0608';
    ctx.shadowColor = 'rgba(0,0,0,0.72)';
    ctx.shadowBlur = Math.max(4, 10 * scale);
    ctx.strokeText(row, width / 2, y);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff6e2';
    ctx.fillText(row, width / 2, y);
  });
  ctx.restore();
}

function actionToPose(action?: string, expression?: string): string {
  const a = (action || '').toLowerCase();
  const e = (expression || '').toLowerCase();
  if (e === 'scared' || e === 'shocked') return 'scared';
  if (e === 'evil') return 'reach';
  if (a === 'gesture' || a === 'point') return 'point';
  if (a === 'run') return 'stop';
  if (a === 'talk' && (e === 'worried' || e === 'sad')) return 'chest';
  if (a === 'talk') return 'mouth';
  return 'hang';
}

function startAmbientDrone(audioCtx: AudioContext, dest: MediaStreamAudioDestinationNode) {
  const master = audioCtx.createGain();
  master.gain.value = 0.055;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 210;

  const osc1 = audioCtx.createOscillator();
  osc1.type = 'triangle';
  osc1.frequency.value = 55;

  const osc2 = audioCtx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.value = 82.4;

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(master);
  master.connect(dest);

  osc1.start();
  osc2.start();
  return () => {
    try {
      master.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.3);
      osc1.stop(audioCtx.currentTime + 0.35);
      osc2.stop(audioCtx.currentTime + 0.35);
    } catch {
      // ignore stop errors
    }
  };
}

function playSuspenseHit(audioCtx: AudioContext, dest: MediaStreamAudioDestinationNode) {
  try {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(34, audioCtx.currentTime + 0.45);
    g.gain.setValueAtTime(0.18, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
    osc.connect(g);
    g.connect(dest);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.52);
  } catch {
    // ignore
  }
}

export async function renderScenesToVideo(
  scenes: SceneItem[],
  sceneAudios: SceneAudioClip[],
  format: string,
  onProgress: (label: string, pct: number) => void
): Promise<{ blobUrl: string; ext: string }> {
  const width = format === '9:16' ? 540 : format === '1:1' ? 720 : 960;
  const height = format === '9:16' ? 960 : format === '1:1' ? 720 : 540;
  const wide = width > height;

  const glCanvas = document.createElement('canvas');
  glCanvas.width = width;
  glCanvas.height = height;
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;

  // Bloom offscreen canvas (matching cinematic soft-glow pipeline)
  const bloomCanvas = document.createElement('canvas');
  bloomCanvas.width = Math.max(48, (width / 10) | 0);
  bloomCanvas.height = Math.max(48, (height / 10) | 0);
  const bctx = bloomCanvas.getContext('2d')!;

  // Build reusable doll-style Indian 3D cast
  const cast: Record<CharacterArchetype, CinemaChar> = {
    young_male: makeCinemaChar('rahul', ARCHETYPE_SPECS.young_male),
    female: makeCinemaChar('riya', ARCHETYPE_SPECS.female),
    old_male: makeCinemaChar('budha', ARCHETYPE_SPECS.old_male),
    ghost: makeCinemaChar('bhoot', ARCHETYPE_SPECS.ghost),
  };

  // Pre-build only the sets used across scenes
  const hintText = scenes.map((s) => `${s.location || ''} ${s.characters?.[0]?.dialogue || ''}`).join(' ');
  const setCache: Partial<Record<SetKey, { g: THREE.Group; tick: (t: number) => void }>> = {};

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  const stopDrone = startAmbientDrone(audioCtx, dest);

  const videoStream = outCanvas.captureStream(24);
  const combined = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mimeCandidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const chosenMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
  const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const recorder = chosenMime
    ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: 3200000 })
    : new MediaRecorder(combined);

  const recordedChunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
  };
  recorder.start(250);

  const VH: Record<string, number> = {
    closeup: 4.1,
    medium: 5.4,
    wide: 8.6,
  };

  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 180);

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const ch = sc.characters[0] || { id: 'rahul', name: 'Rahul', action: 'talk', expression: 'scared', dialogue: '' };
    const clip = sceneAudios.find((a) => a.scene === sc.scene) || sceneAudios[i];
    const speakerType = detectArchetype(ch.id, ch.name);

    onProgress(`Rendering Cinema 3D Scene ${i + 1}/${scenes.length} (${ch.name})...`, Math.round((i / scenes.length) * 88) + 6);

    const setKey = resolveSetKey(sc.location, hintText);
    if (!setCache[setKey]) setCache[setKey] = SETS[setKey]();
    const activeSet = setCache[setKey]!;

    const lightKey = resolveLightKey(sc.lighting, ch.expression);
    const L = LIGHT_MOODS[lightKey] || LIGHT_MOODS.diya;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(L.fog);
    threeScene.fog = new THREE.Fog(L.fog, 14, 65);
    threeScene.add(activeSet.g);

    // Lights that follow camera side so faces always read cleanly
    const hemi = new THREE.HemisphereLight(L.sky, L.gr, L.fp);
    const keyLight = new THREE.DirectionalLight(L.key, L.kp);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    const rimLight = new THREE.DirectionalLight(L.rim, L.rp);
    threeScene.add(hemi, keyLight, keyLight.target, rimLight, rimLight.target);
    renderer.toneMappingExposure = L.ex * 1.06;

    // Floating dust motes (Mausam depth layer)
    const dust: THREE.Mesh[] = [];
    const rDust = rng('dust_' + i);
    for (let d = 0; d < 28; d++) {
      const mote = ball(0.01 + rDust() * 0.012, glow(L.key, 0.8), 1, 1, 1, 6);
      mote.userData.p = [(rDust() - 0.5) * 9, rDust() * 7.5, -1.0 - rDust() * 3.5, rDust() * 9];
      threeScene.add(mote);
      dust.push(mote);
    }

    // Place speaker & co-star cleanly
    const activeChar = cast[speakerType];
    const coStarType: CharacterArchetype =
      speakerType === 'young_male' ? 'female' : speakerType === 'female' ? 'young_male' : 'young_male';
    const coStar = cast[coStarType];

    activeChar.root.position.set(0, 0, 0.6);
    activeChar.root.rotation.y = 0.08;
    coStar.root.position.set(speakerType === 'young_male' ? 2.35 : -2.35, 0, -0.5);
    coStar.root.rotation.y = speakerType === 'young_male' ? -0.45 : 0.45;
    threeScene.add(activeChar.root, coStar.root);

    if (ch.expression === 'shocked' || ch.expression === 'scared' || ch.expression === 'evil') {
      playSuspenseHit(audioCtx, dest);
    }

    let sceneMs = Math.max(3600, Math.min(10000, (sc.duration || 6) * 1000));
    if (clip && clip.audioBase64) {
      try {
        const decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(clip.audioBase64));
        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        const rate = clip.playbackRate || 1.0;
        src.playbackRate.value = rate;
        if (clip.detune && src.detune) src.detune.value = clip.detune;
        src.connect(analyser);
        analyser.connect(dest);
        src.start();
        sceneMs = Math.max(3200, Math.round((decoded.duration / rate) * 1000) + 520);
      } catch {
        // fallback timing
      }
    }

    const shotType = sc.camera?.shot || (i % 2 === 0 ? 'closeup' : 'medium');
    const isFear = ['scared', 'shocked', 'evil', 'mysterious'].includes(ch.expression || '');
    const pose = actionToPose(ch.action, ch.expression);

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      function frameLoop(now: number) {
        const elapsed = now - startTime;
        const st = elapsed / 1000;
        const t = i * 10 + st;
        const u = clamp(elapsed / sceneMs);
        const k = lerp(u, ez(u), 0.5);

        activeSet.tick(t);

        // Live audio-reactive lip-sync viseme
        analyser.getByteFrequencyData(freqData);
        let energy = 0;
        for (let b = 0; b < freqData.length; b++) energy += freqData[b];
        const env = clamp(energy / (freqData.length * 46), 0, 1);
        const open = env > 0.06 ? clamp(0.14 + env * 0.72, 0, 0.85) : 0;
        const puck = env > 0.25 ? Math.max(0, Math.sin(t * 14) * 0.35) : 0;
        const mouthW = 0.96 + Math.sin(t * 11) * 0.1 * env;

        activeChar.apply({
          expr: ch.expression || 'neutral',
          pose,
          t,
          st,
          vis: [open, mouthW, puck],
          look: [Math.sin(st * 0.8) * 0.12, 0.02],
          head: [Math.sin(st * 0.6) * 0.08, isFear ? 0.04 : 0, isFear ? 0.04 : 0],
          tremble: isFear ? 0.45 : 0,
          shake: ch.expression === 'shocked' && st < 0.8 ? 0.8 : 0,
        });

        coStar.apply({
          expr: isFear ? 'worried' : 'neutral',
          pose: 'hang',
          t,
          st,
          vis: null,
          look: [speakerType === 'young_male' ? -0.35 : 0.35, 0],
        });

        // Cinematic framing — ALWAYS centers active speaker's face in 9:16 & 16:9!
        const base = activeChar.headWorld();
        const pushTarget = sc.camera?.movement?.includes('zoom') ? 0.84 : 0.91;
        const vh = (VH[shotType] || 4.4) * (wide ? 0.9 : 1.04) * lerp(1, pushTarget, k);
        const d = vh / 2 / Math.tan((30 * Math.PI) / 360);
        const startAng = i % 2 === 0 ? 11 : -11;
        const ang = (lerp(startAng, startAng * 0.55, k) * Math.PI) / 180;
        const el = (2.5 * Math.PI) / 180;

        const aim = base.clone();
        aim.y -= (wide ? 0.04 : 0.07) * vh;

        camera.position.set(
          aim.x + Math.sin(ang) * Math.cos(el) * d,
          Math.max(0.5, aim.y + Math.sin(el) * d),
          aim.z + Math.cos(ang) * Math.cos(el) * d
        );

        // Handheld breathing + shock shake
        const shockShake = isFear && st < 0.55 ? (1 - st / 0.55) * 1.15 : 0;
        camera.position.x += 0.011 * wob(t * 0.9, 1) * vh * 0.25 + shockShake * 0.032 * Math.sin(t * 61);
        camera.position.y += 0.011 * wob(t * 0.8, 5) * vh * 0.25 + shockShake * 0.032 * Math.sin(t * 53 + 1);
        camera.lookAt(aim);

        // Subtle Dutch roll on fear/suspense
        const rollDeg = isFear ? lerp(0.5, 3.6, k) : 0;
        camera.rotateZ(((rollDeg + 0.22 * wob(t * 0.5, 8)) * Math.PI) / 180);

        // Camera-following key + rim lights
        const dir = V(Math.sin(ang + 0.72), L.low ? 0.14 : 0.62, Math.cos(ang + 0.72)).normalize();
        keyLight.target.position.copy(aim);
        keyLight.position.copy(aim).addScaledVector(dir, 18);
        const sExt = Math.max(4, vh * 0.9);
        keyLight.shadow.camera.left = -sExt;
        keyLight.shadow.camera.right = sExt;
        keyLight.shadow.camera.top = sExt;
        keyLight.shadow.camera.bottom = -sExt;
        keyLight.shadow.camera.updateProjectionMatrix();

        rimLight.target.position.copy(aim);
        rimLight.position.copy(aim).add(V(Math.sin(ang + Math.PI - 0.7) * 10, 6, Math.cos(ang + Math.PI - 0.7) * 10));
        keyLight.intensity = L.kp * (lightKey === 'diya' ? 1 + 0.05 * Math.sin(t * 13) + 0.03 * Math.sin(t * 29) : 1);

        dust.forEach((b) => {
          const p = b.userData.p as number[];
          b.position.set(aim.x + p[0] * (wide ? 1.8 : 1) + 0.25 * Math.sin(t * 0.5 + p[3]), ((p[1] + t * 0.14) % 7.5) + aim.y - 3.6, aim.z + p[2]);
        });

        renderer.render(threeScene, camera);

        // 2D Cinema Compositor: 3D render + soft bloom + radial vignette + transitions + clean captions
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.filter = 'none';
        ctx.drawImage(glCanvas, 0, 0, width, height);

        bctx.globalCompositeOperation = 'source-over';
        bctx.filter = 'brightness(0.76) contrast(1.95) blur(3px)';
        bctx.drawImage(outCanvas, 0, 0, bloomCanvas.width, bloomCanvas.height);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.25;
        ctx.drawImage(bloomCanvas, 0, 0, width, height);
        ctx.globalAlpha = 1;

        ctx.globalCompositeOperation = 'multiply';
        const vg = ctx.createRadialGradient(
          width / 2,
          height * 0.46,
          Math.min(width, height) * 0.44,
          width / 2,
          height * 0.5,
          Math.max(width, height) * 0.68
        );
        vg.addColorStop(0, '#ffffff');
        vg.addColorStop(1, '#4b455a');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';

        // Smooth fade in/out at scene boundaries
        let fade = 0;
        if (st < 0.32) fade = 1 - st / 0.32;
        if (elapsed > sceneMs - 280) fade = Math.max(fade, (elapsed - (sceneMs - 280)) / 280);
        if (fade > 0) {
          ctx.fillStyle = `rgba(0,0,0,${clamp(fade)})`;
          ctx.fillRect(0, 0, width, height);
        }

        drawCinemaCaptions(ctx, ch.dialogue || '', width, height, 1 - fade);

        if (elapsed < sceneMs) requestAnimationFrame(frameLoop);
        else resolve();
      }
      requestAnimationFrame(frameLoop);
    });
  }

  onProgress('Finalizing Cinema 3D Video...', 97);
  stopDrone();

  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(recordedChunks, { type: chosenMime || 'video/webm' }));
    recorder.stop();
  });

  renderer.dispose();
  await audioCtx.close().catch(() => {});
  onProgress('Cinema 3D Video Ready!', 100);
  return { blobUrl: URL.createObjectURL(blob), ext };
}
