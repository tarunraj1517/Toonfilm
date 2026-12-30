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
  alpha: number,
  progress = 0
) {
  if (!text || alpha <= 0.05) return;
  const allWords = text.trim().split(/\s+/).filter(Boolean);
  const chunkSize = 4;
  const chunks: string[] = [];
  for (let i = 0; i < allWords.length; i += chunkSize) {
    chunks.push(allWords.slice(i, i + chunkSize).join(' '));
  }
  const activeChunk = chunks[Math.min(chunks.length - 1, Math.floor(clamp(progress, 0, 0.999) * chunks.length))] || text;
  text = activeChunk;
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
  return 'point';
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
      // ignore
    }
  };
}

function playSuspenseHit(audioCtx: AudioContext, dest: MediaStreamAudioDestinationNode) {
  try {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(34, audioCtx.currentTime + 0.45);
    g.gain.setValueAtTime(0.2, audioCtx.currentTime);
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

  const bloomCanvas = document.createElement('canvas');
  bloomCanvas.width = Math.max(48, (width / 10) | 0);
  bloomCanvas.height = Math.max(48, (height / 10) | 0);
  const bctx = bloomCanvas.getContext('2d')!;

  const cast: Record<CharacterArchetype, CinemaChar> = {
    young_male: makeCinemaChar('rahul', ARCHETYPE_SPECS.young_male),
    female: makeCinemaChar('riya', ARCHETYPE_SPECS.female),
    old_male: makeCinemaChar('budha', ARCHETYPE_SPECS.old_male),
    ghost: makeCinemaChar('bhoot', ARCHETYPE_SPECS.ghost),
  };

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
    ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: 3400000 })
    : new MediaRecorder(combined);

  const recordedChunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
  };
  recorder.start(250);

  const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 180);

  let prevSet: SetKey | undefined;
  let prevLight: string | undefined;

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const ch = sc.characters[0] || { id: 'rahul', name: 'Rahul', action: 'walk', expression: 'scared', dialogue: '' };
    const clip = sceneAudios.find((a) => a.scene === sc.scene) || sceneAudios[i];
    const speakerType = detectArchetype(ch.id, ch.name);

    onProgress(
      `Rendering Cinema 3D Scene ${i + 1}/${scenes.length} (${ch.name})...`,
      Math.round((i / scenes.length) * 88) + 6
    );

    // Per-scene set & lighting — guaranteed to change cleanly between scenes!
    const sceneText = `${sc.location || ''} ${ch.dialogue || ''}`;
    const setKey = resolveSetKey(sc.location, sceneText, i, prevSet);
    prevSet = setKey;
    if (!setCache[setKey]) setCache[setKey] = SETS[setKey]();
    const activeSet = setCache[setKey]!;

    const lightKey = resolveLightKey(sc.lighting, ch.expression, i, prevLight);
    prevLight = lightKey;
    const L = LIGHT_MOODS[lightKey] || LIGHT_MOODS.diya;

    const threeScene = new THREE.Scene();
    threeScene.background = new THREE.Color(L.fog);
    threeScene.fog = new THREE.Fog(L.fog, 14, 62);
    threeScene.add(activeSet.g);

    const hemi = new THREE.HemisphereLight(L.sky, L.gr, L.fp);
    const keyLight = new THREE.DirectionalLight(L.key, L.kp);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    const rimLight = new THREE.DirectionalLight(L.rim, L.rp);
    threeScene.add(hemi, keyLight, keyLight.target, rimLight, rimLight.target);
    renderer.toneMappingExposure = L.ex * 1.08;

    const dust: THREE.Mesh[] = [];
    const rDust = rng('dust_' + i);
    for (let d = 0; d < 28; d++) {
      const mote = ball(0.012 + rDust() * 0.012, glow(L.key, 0.85), 1, 1, 1, 6);
      mote.userData.p = [(rDust() - 0.5) * 9, rDust() * 7.5, -1.0 - rDust() * 3.5, rDust() * 9];
      threeScene.add(mote);
      dust.push(mote);
    }

    // Active speaker + visible co-star interacting in the scene!
    const activeChar = cast[speakerType];
    const coStarCycle: CharacterArchetype[] = ['female', 'old_male', 'ghost', 'young_male'];
    const storyOffset = (sc.characters?.[0]?.dialogue?.length || 0) + i;
    let coStarType = coStarCycle[storyOffset % coStarCycle.length];
    if (coStarType === speakerType) coStarType = coStarCycle[(i + 1) % coStarCycle.length];
    const coStar = cast[coStarType];

    // Physical movement choreography for Shot A (walking in / approaching / turning)
    const dirSign = i % 2 === 0 ? 1 : -1;
    const startPos = V(-dirSign * 1.75, 0, -1.35);
    const endPos = V(-dirSign * 0.55, 0, 0.75);
    const coStarPos = V(dirSign * 1.25, 0, 0.15);

    coStar.root.position.copy(coStarPos);
    coStar.root.rotation.y = -dirSign * 0.52;
    threeScene.add(activeChar.root, coStar.root);

    if (ch.expression === 'shocked' || ch.expression === 'scared' || ch.expression === 'evil' || i === scenes.length - 1) {
      playSuspenseHit(audioCtx, dest);
    }

    let sceneMs = Math.max(3800, Math.min(10000, (sc.duration || 6) * 1000));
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
        sceneMs = Math.max(3400, Math.round((decoded.duration / rate) * 1000) + 520);
      } catch {
        // fallback timing
      }
    }

    const isFear = ['scared', 'shocked', 'evil', 'mysterious'].includes(ch.expression || '');
    const targetPose = actionToPose(ch.action, ch.expression);
    const startExpr = isFear ? 'worried' : 'neutral';
    const targetExpr = ch.expression || 'scared';

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      function frameLoop(now: number) {
        const elapsed = now - startTime;
        const st = elapsed / 1000;
        const t = i * 10 + st;
        const u = clamp(elapsed / sceneMs);

        // 2-Shot Cinema Cut inside every scene:
        // Shot A (0 -> 0.45): Wide/Medium Action shot — character walks in + co-star reacts in the 3D set
        // Shot B (0.45 -> 1.0): Hard cut to Dramatic Reaction Closeup with slow push-in + gesture transition
        const isShotB = u >= 0.45;
        const shotU = isShotB ? clamp((u - 0.45) / 0.55) : clamp(u / 0.45);
        const k = lerp(shotU, ez(shotU), 0.5);

        activeSet.tick(t);

        // Physical walking locomotion in Shot A, settles into dramatic acting stance in Shot B
        const moveK = isShotB ? 1 : ez(shotU);
        const walkIntensity = isShotB ? 0 : Math.sin(shotU * Math.PI);
        const walkBob = walkIntensity * Math.abs(Math.sin(st * 6.5)) * 0.14;
        activeChar.root.position.set(
          lerp(startPos.x, endPos.x, moveK),
          walkBob,
          lerp(startPos.z, endPos.z, moveK)
        );
        // Turn body toward co-star while walking, then turn toward camera in Closeup
        activeChar.root.rotation.y = lerp(dirSign * 0.42, dirSign * 0.08, isShotB ? ez(shotU * 1.4) : 0);

        // Natural syllable-rhythm lip-sync: opens and closes cleanly per syllable (never stuck wide open)
        analyser.getByteFrequencyData(freqData);
        let energy = 0;
        for (let b = 0; b < freqData.length; b++) energy += freqData[b];
        const env = clamp(energy / (freqData.length * 52), 0, 1);
        const sylWave = Math.max(0, Math.sin(st * 15.5) * 0.65 + Math.sin(st * 9.2 + 1.1) * 0.35);
        const isSpeaking = env > 0.11;
        const open = isSpeaking ? clamp(sylWave * (0.14 + env * 0.26), 0, 0.38) : 0;
        const puck = isSpeaking ? clamp(Math.max(0, Math.cos(st * 7.8)) * 0.48 * env, 0, 0.55) : 0;
        const mouthW = isSpeaking ? lerp(0.84, 1.08, (Math.sin(st * 11.3) + 1) * 0.5) : 0.98;

        activeChar.apply({
          expr: startExpr,
          exprTo: targetExpr,
          exprMix: isShotB ? clamp(shotU * 1.8) : clamp(shotU * 0.5),
          pose: isShotB ? 'hang' : 'hang',
          poseTo: targetPose,
          poseMix: isShotB ? clamp(shotU * 1.6) : 0.15,
          walking: walkIntensity,
          t,
          st,
          vis: [open, mouthW, puck],
          look: [dirSign * 0.28, 0.02],
          lookTo: [0, 0.03],
          lookMix: isShotB ? clamp(shotU * 2.0) : 0,
          head: [dirSign * 0.16, 0, 0],
          headTo: [-dirSign * 0.06, isFear ? 0.05 : 0, isFear ? dirSign * 0.05 : 0],
          headMix: isShotB ? clamp(shotU * 1.6) : 0,
          tremble: isFear && isShotB ? 0.5 : 0,
          shake: ch.expression === 'shocked' && isShotB && shotU < 0.35 ? 0.9 : 0,
        });

        coStar.apply({
          expr: isFear ? 'scared' : 'suspicious',
          pose: isFear ? 'chest' : 'hang',
          poseTo: isFear ? 'scared' : 'point',
          poseMix: isShotB ? 0.8 : shotU * 0.5,
          t,
          st,
          vis: null,
          look: [-dirSign * 0.38, 0.02],
          head: [-dirSign * 0.18, 0, 0],
        });

        // Dynamic Camera Framing:
        // Shot A: Wide/Medium Two-Shot sweeping across the set so the full environment & movement read clearly
        // Shot B: Tight Dramatic Closeup centered on speaker's face with slow push-in + Dutch roll
        let aim: THREE.Vector3;
        let vh: number;
        let angDeg: number;
        let elDeg: number;

        if (!isShotB) {
          const midX = (activeChar.root.position.x + coStar.root.position.x) * 0.45;
          aim = V(midX, 3.65, (activeChar.root.position.z + coStar.root.position.z) * 0.5);
          vh = (wide ? 6.8 : 7.8) * lerp(1.06, 0.92, k);
          angDeg = lerp(dirSign * 22, dirSign * 6, k);
          elDeg = 5.5;
        } else {
          const hPos = activeChar.headWorld();
          aim = hPos.clone();
          vh = (wide ? 3.7 : 4.2) * lerp(1.0, 0.85, k);
          aim.y -= (wide ? 0.03 : 0.06) * vh;
          angDeg = lerp(-dirSign * 14, -dirSign * 5, k);
          elDeg = isFear ? -1.5 : 2.0;
        }

        const d = vh / 2 / Math.tan((32 * Math.PI) / 360);
        const ang = (angDeg * Math.PI) / 180;
        const el = (elDeg * Math.PI) / 180;

        camera.position.set(
          aim.x + Math.sin(ang) * Math.cos(el) * d,
          Math.max(0.6, aim.y + Math.sin(el) * d),
          aim.z + Math.cos(ang) * Math.cos(el) * d
        );

        const shockShake = isFear && isShotB && shotU < 0.25 ? (1 - shotU / 0.25) * 1.3 : 0;
        camera.position.x += 0.012 * wob(t * 0.9, 1) * vh * 0.25 + shockShake * 0.036 * Math.sin(t * 61);
        camera.position.y += 0.012 * wob(t * 0.8, 5) * vh * 0.25 + shockShake * 0.036 * Math.sin(t * 53 + 1);
        camera.lookAt(aim);

        const rollDeg = isFear && isShotB ? lerp(0.8, 4.2, k) * dirSign : 0;
        camera.rotateZ(((rollDeg + 0.22 * wob(t * 0.5, 8)) * Math.PI) / 180);

        // Camera-following key + rim lights
        const dir = V(Math.sin(ang + 0.72), L.low ? 0.14 : 0.62, Math.cos(ang + 0.72)).normalize();
        keyLight.target.position.copy(aim);
        keyLight.position.copy(aim).addScaledVector(dir, 18);
        const sExt = Math.max(5, vh * 0.95);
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
          b.position.set(
            aim.x + p[0] * (wide ? 1.8 : 1) + 0.25 * Math.sin(t * 0.5 + p[3]),
            ((p[1] + t * 0.14) % 7.5) + aim.y - 3.6,
            aim.z + p[2]
          );
        });

        renderer.render(threeScene, camera);

        // Cinema 2D compositor: soft bloom + radial vignette + transitions + clean captions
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

        let fade = 0;
        if (st < 0.28) fade = 1 - st / 0.28;
        if (elapsed > sceneMs - 240) fade = Math.max(fade, (elapsed - (sceneMs - 240)) / 240);
        if (fade > 0) {
          ctx.fillStyle = `rgba(0,0,0,${clamp(fade)})`;
          ctx.fillRect(0, 0, width, height);
        }

        drawCinemaCaptions(ctx, ch.dialogue || '', width, height, 1 - fade, u);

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
