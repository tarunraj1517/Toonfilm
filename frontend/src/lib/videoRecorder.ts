import * as THREE from 'three';
import { SceneItem } from './api';
import { buildArticulatedCharacter, buildAtmosphericSet, applyExpression, detectArchetype } from './toonWorld3D';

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

function drawWrappedSubtitle(ctx: CanvasRenderingContext2D, speaker: string, text: string, width: number, height: number) {
  const maxW = width - 80;
  ctx.font = '600 20px sans-serif';
  const words = (text || '').split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? current + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && current) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const shown = lines.slice(0, 3);
  const boxH = 38 + shown.length * 26;
  const boxY = height - boxH - 18;

  ctx.fillStyle = 'rgba(12, 11, 10, 0.82)';
  ctx.beginPath();
  ctx.roundRect(24, boxY, width - 48, boxH, 10);
  ctx.fill();

  ctx.fillStyle = '#E8A543';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(speaker.toUpperCase(), 40, boxY + 22);

  ctx.fillStyle = '#F5F0E6';
  ctx.font = '600 19px sans-serif';
  shown.forEach((ln, idx) => {
    ctx.fillText(ln, 40, boxY + 46 + idx * 25);
  });
}

export async function renderScenesToVideo(
  scenes: SceneItem[],
  sceneAudios: SceneAudioClip[],
  format: string,
  onProgress: (label: string, pct: number) => void
): Promise<{ blobUrl: string; ext: string }> {
  const width = format === '9:16' ? 540 : format === '1:1' ? 720 : 960;
  const height = format === '9:16' ? 960 : format === '1:1' ? 720 : 540;

  const glCanvas = document.createElement('canvas');
  glCanvas.width = width;
  glCanvas.height = height;
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
  const world = buildAtmosphericSet(threeScene);

  // Build all 3 articulated Indian characters
  const charRahul = buildArticulatedCharacter('young_male');
  const charRiya = buildArticulatedCharacter('female');
  const charBudha = buildArticulatedCharacter('old_male');

  charRahul.group.position.set(-0.9, 0, 0.1);
  charRahul.group.rotation.y = 0.25;
  charRiya.group.position.set(0.95, 0, -0.1);
  charRiya.group.rotation.y = -0.3;
  charBudha.group.position.set(0.95, 0, -0.05);
  charBudha.group.rotation.y = -0.35;
  charBudha.group.visible = false;

  threeScene.add(charRahul.group, charRiya.group, charBudha.group);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  const videoStream = outCanvas.captureStream(24);
  const combined = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mimeCandidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const chosenMime = mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
  const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const recorder = chosenMime ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: 2600000 }) : new MediaRecorder(combined);
  const recordedChunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
  };
  recorder.start(250);

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const ch = sc.characters[0] || { id: 'rahul', name: 'Rahul', action: 'walk', expression: 'scared', dialogue: '' };
    const clip = sceneAudios.find((a) => a.scene === sc.scene) || sceneAudios[i];
    const speakerType = detectArchetype(ch.id, ch.name);

    onProgress(`Rendering Scene ${i + 1}/${scenes.length} (${ch.name})...`, Math.round((i / scenes.length) * 90) + 5);

    // Show right co-star: if Budha/Villain speaks, swap him in on right side!
    charBudha.group.visible = speakerType === 'old_male';
    charRiya.group.visible = speakerType !== 'old_male';

    const activeChar = speakerType === 'old_male' ? charBudha : speakerType === 'female' ? charRiya : charRahul;
    applyExpression(charRahul, ch.expression);
    applyExpression(charRiya, ch.expression);
    applyExpression(charBudha, speakerType === 'old_male' ? 'angry' : 'neutral');

    // Environment lighting per scene
    if (sc.location === 'city_street') {
      threeScene.background = new THREE.Color(0x1b1a2b);
      threeScene.fog = new THREE.FogExp2(0x1b1a2b, 0.038);
      world.moonLight.color.setHex(0xf59e56);
      world.groundMat.color.setHex(0x26262e);
    } else if (sc.lighting === 'warm_dusk' || sc.location === 'village_dusk') {
      threeScene.background = new THREE.Color(0x281812);
      threeScene.fog = new THREE.FogExp2(0x281812, 0.04);
      world.moonLight.color.setHex(0xffb470);
      world.groundMat.color.setHex(0x3a2b1d);
    } else {
      threeScene.background = new THREE.Color(0x0b1220);
      threeScene.fog = new THREE.FogExp2(0x0b1220, 0.045);
      world.moonLight.color.setHex(0x9bc4ff);
      world.groundMat.color.setHex(0x1c261d);
    }

    let sceneMs = Math.max(3500, Math.min(10000, (sc.duration || 6) * 1000));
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
        sceneMs = Math.max(3000, Math.round((decoded.duration / rate) * 1000) + 550);
      } catch {
        // fallback timing
      }
    }

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      function frameLoop(now: number) {
        const elapsed = now - startTime;
        const prog = Math.min(1, elapsed / sceneMs);

        // Focus camera on active speaker
        const focusX = activeChar.group.position.x * 0.45;
        const shot = sc.camera?.shot || 'medium';
        const baseZ = shot === 'closeup' ? 2.75 : shot === 'wide' ? 6.6 : 4.4;
        const moveZ = sc.camera?.movement?.includes('zoom') || sc.camera?.movement?.includes('push') ? prog * 0.75 : 0;
        const panX = sc.camera?.movement === 'pan_right' ? (prog - 0.5) * 1.1 : 0;
        camera.position.set(focusX + panX, 2.05 + Math.sin(elapsed * 0.002) * 0.03, baseZ - moveZ);
        camera.lookAt(focusX, 1.65, 0);

        // Real-time lip-sync & expressive animation
        analyser.getByteFrequencyData(freqData);
        let energy = 0;
        for (let k = 0; k < freqData.length; k++) energy += freqData[k];
        const talkAmt = Math.min(3.2, energy / (freqData.length * 34));

        const t = elapsed * 0.005;
        const isMoving = ch.action === 'walk' || ch.action === 'run';
        const stride = isMoving ? (ch.action === 'run' ? 0.55 : 0.35) : 0.05;

        activeChar.legL.rotation.x = Math.sin(t * 2.5) * stride;
        activeChar.legR.rotation.x = -Math.sin(t * 2.5) * stride;
        activeChar.armL.rotation.x = -Math.sin(t * 2.5) * (stride + 0.15);
        activeChar.armR.rotation.x = Math.sin(t * 2.5) * (stride + 0.15) - (talkAmt > 0.3 ? 0.45 : 0);
        activeChar.head.rotation.y = Math.sin(t * 0.9) * 0.14;
        activeChar.mouth.scale.y = 1 + talkAmt;

        // Blinking eyes every ~3.5s
        const blink = (elapsed % 3500) < 130 ? 0.12 : 1.0;
        activeChar.eyeL.scale.y = blink;
        activeChar.eyeR.scale.y = blink;

        // Reset inactive characters' mouths
        [charRahul, charRiya, charBudha].forEach((c) => {
          if (c !== activeChar) {
            c.mouth.scale.y = 1;
            c.head.rotation.y = Math.cos(t * 0.5) * 0.08;
          }
        });

        world.lanternLight.intensity = 3.0 + Math.sin(t * 5.5) * 0.3;
        world.fireflies.position.y = Math.sin(t * 0.5) * 0.18;

        renderer.render(threeScene, camera);
        ctx.drawImage(glCanvas, 0, 0, width, height);

        // Cinema letterbox top bar + scene indicator
        ctx.fillStyle = 'rgba(12, 11, 10, 0.72)';
        ctx.fillRect(0, 0, width, 34);
        ctx.fillStyle = '#D89B3C';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`TOONFILM AI  ·  SCENE 0${sc.scene}/${scenes.length}`, 18, 22);

        // Clean multi-line wrapped subtitles
        drawWrappedSubtitle(ctx, ch.name || 'Narrator', ch.dialogue || '', width, height);

        if (elapsed < sceneMs) requestAnimationFrame(frameLoop);
        else resolve();
      }
      requestAnimationFrame(frameLoop);
    });
  }

  onProgress('Finalizing 3D Video...', 98);
  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(recordedChunks, { type: chosenMime || 'video/webm' }));
    recorder.stop();
  });

  renderer.dispose();
  await audioCtx.close().catch(() => {});
  onProgress('3D Video Ready!', 100);
  return { blobUrl: URL.createObjectURL(blob), ext };
}
