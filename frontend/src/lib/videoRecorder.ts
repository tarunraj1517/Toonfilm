import * as THREE from 'three';
import { SceneItem } from './api';

export interface SceneAudioClip {
  scene: number;
  audioBase64: string | null;
  mimeType?: string;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function renderScenesToVideo(
  scenes: SceneItem[],
  sceneAudios: SceneAudioClip[],
  format: string,
  onProgress: (label: string, pct: number) => void
): Promise<{ blobUrl: string; ext: string }> {
  const width = format === '9:16' ? 540 : format === '1:1' ? 720 : 960;
  const height = format === '9:16' ? 960 : format === '1:1' ? 720 : 540;

  // 1. Offscreen Three.js WebGL renderer
  const glCanvas = document.createElement('canvas');
  glCanvas.width = width;
  glCanvas.height = height;
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height, false);

  const threeScene = new THREE.Scene();
  threeScene.background = new THREE.Color(0x0c131d);
  const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);

  threeScene.add(new THREE.AmbientLight(0x4b5568, 0.8));
  const keyLight = new THREE.DirectionalLight(0x88b4e8, 1.0);
  keyLight.position.set(4, 7, 4);
  threeScene.add(keyLight);

  const lanternLight = new THREE.PointLight(0xffa94d, 2.2, 12);
  lanternLight.position.set(-2.1, 2.3, 0.8);
  threeScene.add(lanternLight);

  const groundMat = new THREE.MeshStandardMaterial({ color: 0x1f281f, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), groundMat);
  ground.rotation.x = -Math.PI / 2;
  threeScene.add(ground);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x4a3525 }));
  post.position.set(-2.1, 1.4, 0.6);
  threeScene.add(post);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffc069 }));
  bulb.position.set(-2.1, 2.45, 0.75);
  threeScene.add(bulb);

  const hut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.0), new THREE.MeshStandardMaterial({ color: 0x4d3c2e, roughness: 0.9 }));
  hut.position.set(0.5, 1.0, -3.2);
  threeScene.add(hut);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0x6b3222, roughness: 0.85 }));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0.5, 2.6, -3.2);
  threeScene.add(roof);

  function buildChar(shirtHex: number, skinHex: number, xPos: number) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.15, 14), new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 }));
    body.position.y = 1.1;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 18), new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.5 }));
    head.position.y = 2.0;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.8 }));
    hair.position.y = 2.04;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eyeL.position.set(-0.11, 2.04, 0.3);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.05), new THREE.MeshBasicMaterial({ color: 0x3b1714 }));
    mouth.position.set(0, 1.88, 0.31);
    g.add(body, head, hair, eyeL, eyeR, mouth);
    g.position.set(xPos, 0, 0);
    return { group: g, mouth };
  }

  const charA = buildChar(0x3a8d8c, 0xd89f78, -0.75);
  const charB = buildChar(0xd89b3c, 0xd4966e, 0.85);
  threeScene.add(charA.group, charB.group);

  // 2. Composite 2D canvas for captions + HUD
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d')!;

  // 3. Web Audio setup + Analyser for real lip-sync
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 64;
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  // Combine video + audio streams
  const videoStream = outCanvas.captureStream(24);
  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks()
  ]);

  const mimeCandidates = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const chosenMime = mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
  const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const recorder = chosenMime ? new MediaRecorder(combined, { mimeType: chosenMime, videoBitsPerSecond: 2200000 }) : new MediaRecorder(combined);
  const recordedChunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
  };
  recorder.start(250);

  // 4. Play & record each scene sequentially
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const ch = sc.characters[0] || { id: 'rahul', name: 'Rahul', action: 'walk', expression: 'scared', dialogue: '' };
    const clip = sceneAudios.find((a) => a.scene === sc.scene) || sceneAudios[i];

    onProgress(`Recording Scene ${i + 1}/${scenes.length} (3D + Hindi Voice)...`, Math.round(((i) / scenes.length) * 90) + 5);

    // Lighting / location mood
    if (sc.location === 'city_street') {
      threeScene.background = new THREE.Color(0x1b1a29);
      keyLight.color.setHex(0xf59e56);
      groundMat.color.setHex(0x2a2a30);
    } else if (sc.lighting === 'warm_dusk' || sc.location === 'village_dusk') {
      threeScene.background = new THREE.Color(0x2c1b14);
      keyLight.color.setHex(0xffb470);
      groundMat.color.setHex(0x3a2b1d);
    } else {
      threeScene.background = new THREE.Color(0x0c131d);
      keyLight.color.setHex(0x88b4e8);
      groundMat.color.setHex(0x1f281f);
    }

    let sceneMs = Math.max(3500, Math.min(9000, (sc.duration || 5) * 1000));
    if (clip && clip.audioBase64) {
      try {
        const decoded = await audioCtx.decodeAudioData(base64ToArrayBuffer(clip.audioBase64));
        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(analyser);
        analyser.connect(dest);
        src.start();
        sceneMs = Math.max(3000, Math.round(decoded.duration * 1000) + 600);
      } catch {
        // fallback to silent timing
      }
    }

    const startTime = performance.now();
    await new Promise<void>((resolve) => {
      function frameLoop(now: number) {
        const elapsed = now - startTime;
        const prog = Math.min(1, elapsed / sceneMs);

        // Camera motion
        const shot = sc.camera?.shot || 'medium';
        const baseZ = shot === 'closeup' ? 3.4 : shot === 'wide' ? 7.6 : 5.2;
        const moveZ = sc.camera?.movement?.includes('zoom') || sc.camera?.movement?.includes('push') ? prog * 0.9 : 0;
        const panX = sc.camera?.movement === 'pan_right' ? (prog - 0.5) * 1.4 : 0;
        camera.position.set(panX, 2.2, baseZ - moveZ);
        camera.lookAt(0, 1.5, 0);

        // Lip-sync from audio analyser
        analyser.getByteFrequencyData(freqData);
        let energy = 0;
        for (let k = 0; k < freqData.length; k++) energy += freqData[k];
        const mouthScale = 1 + Math.min(2.8, (energy / (freqData.length * 40)));

        const t = elapsed * 0.004;
        charA.group.position.y = Math.abs(Math.sin(t * 2)) * 0.08;
        charA.group.rotation.y = Math.sin(t * 0.7) * 0.22 + 0.28;
        charB.group.position.y = Math.abs(Math.cos(t * 1.5)) * 0.05;
        charB.group.rotation.y = Math.cos(t * 0.5) * 0.18 - 0.3;

        if (ch.id === 'riya') {
          charB.mouth.scale.y = mouthScale;
          charA.mouth.scale.y = 1;
        } else {
          charA.mouth.scale.y = mouthScale;
          charB.mouth.scale.y = 1;
        }

        lanternLight.intensity = 2.0 + Math.sin(t * 6) * 0.2;
        renderer.render(threeScene, camera);

        // Composite to 2D canvas + captions
        ctx.drawImage(glCanvas, 0, 0, width, height);
        ctx.fillStyle = 'rgba(17,16,15,0.75)';
        ctx.fillRect(0, height - 86, width, 86);

        ctx.fillStyle = '#D89B3C';
        ctx.font = 'bold 14px monospace';
        ctx.fillText(`SCENE 0${sc.scene}  ·  ${ch.name.toUpperCase()}`, 22, height - 56);

        ctx.fillStyle = '#F2EDE4';
        ctx.font = '600 18px sans-serif';
        const line = ch.dialogue || '';
        ctx.fillText(line.slice(0, 62), 22, height - 26);

        if (elapsed < sceneMs) {
          requestAnimationFrame(frameLoop);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(frameLoop);
    });
  }

  onProgress('Finalizing playable video file...', 98);
  const blob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(recordedChunks, { type: chosenMime || 'video/webm' }));
    recorder.stop();
  });

  renderer.dispose();
  await audioCtx.close().catch(() => {});
  onProgress('Video Ready!', 100);
  return { blobUrl: URL.createObjectURL(blob), ext };
}
