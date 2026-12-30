'use client';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { makeCinemaChar, ARCHETYPE_SPECS, SETS, LIGHT_MOODS, SetKey } from '../lib/toonWorld3D';

interface Props {
  env: string;
  shot: string;
  playing: boolean;
}

export default function ThreeStage({ env, shot, playing }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playingRef = useRef(playing);
  const envRef = useRef(env);
  const shotRef = useRef(shot);

  playingRef.current = playing;
  envRef.current = env;
  shotRef.current = shot;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const w = el.clientWidth || 640;
    const h = el.clientHeight || 360;
    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 160);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const setCache: Partial<Record<SetKey, { g: THREE.Group; tick: (t: number) => void }>> = {};
    let currentSetKey: SetKey | null = null;
    let currentSetGroup: THREE.Group | null = null;

    const hemi = new THREE.HemisphereLight('#8a78a8', '#8a4a2a', 1.15);
    const keyLight = new THREE.DirectionalLight('#ffc288', 2.8);
    keyLight.position.set(8, 10, 12);
    keyLight.castShadow = true;
    const rimLight = new THREE.DirectionalLight('#5a7cff', 2.0);
    rimLight.position.set(-8, 7, -8);
    scene.add(hemi, keyLight, rimLight);

    const rahul = makeCinemaChar('rahul_stage', ARCHETYPE_SPECS.young_male);
    const riya = makeCinemaChar('riya_stage', ARCHETYPE_SPECS.female);
    rahul.root.position.set(-1.35, 0, 0.4);
    rahul.root.rotation.y = 0.25;
    riya.root.position.set(1.35, 0, 0.2);
    riya.root.rotation.y = -0.32;
    scene.add(rahul.root, riya.root);

    let animId = 0;
    let t = 0;

    function syncEnv(e: string) {
      const targetKey: SetKey =
        e === 'city_street' ? 'gali' : e === 'village_dusk' ? 'chaukhat' : e === 'jungle_night' ? 'peepal' : 'kamra';
      if (targetKey !== currentSetKey) {
        if (currentSetGroup) scene.remove(currentSetGroup);
        if (!setCache[targetKey]) setCache[targetKey] = SETS[targetKey]();
        currentSetKey = targetKey;
        currentSetGroup = setCache[targetKey]!.g;
        scene.add(currentSetGroup);
      }
      const mood = targetKey === 'peepal' ? LIGHT_MOODS.chaand : targetKey === 'gali' ? LIGHT_MOODS.raat : LIGHT_MOODS.diya;
      scene.background = new THREE.Color(mood.fog);
      scene.fog = new THREE.Fog(mood.fog, 14, 65);
      keyLight.color.set(mood.key);
      keyLight.intensity = mood.kp;
      rimLight.color.set(mood.rim);
      hemi.color.set(mood.sky);
      hemi.groundColor.set(mood.gr);
    }

    syncEnv(envRef.current);

    function tick() {
      animId = requestAnimationFrame(tick);
      syncEnv(envRef.current);

      if (shotRef.current === 'wide') {
        camera.position.set(0, 4.4, 12.2);
        camera.lookAt(0, 3.8, 0);
      } else if (shotRef.current === 'closeup') {
        const hPos = rahul.headWorld();
        camera.position.set(hPos.x + 0.9, hPos.y + 0.1, hPos.z + 5.6);
        camera.lookAt(hPos.x, hPos.y - 0.15, hPos.z);
      } else {
        camera.position.set(0, 4.6, 8.6);
        camera.lookAt(0, 4.2, 0);
      }

      if (playingRef.current) {
        t += 0.025;
        if (currentSetKey && setCache[currentSetKey]) setCache[currentSetKey]!.tick(t);
        rahul.apply({ expr: 'scared', pose: 'scared', t, st: t, look: [0.15, 0] });
        riya.apply({ expr: 'worried', pose: 'chest', t, st: t, look: [-0.2, 0] });
      }
      renderer.render(scene, camera);
    }
    tick();

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth || 640;
      const nh = el.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="w-full h-72 sm:h-96 bg-[#0d1530] rounded-lg overflow-hidden" />;
}
