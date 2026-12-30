'use client';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildArticulatedCharacter, buildAtmosphericSet, applyExpression } from '../lib/toonWorld3D';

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
    const h = el.clientHeight || 340;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1220);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const world = buildAtmosphericSet(scene);
    const rahul = buildArticulatedCharacter('young_male');
    const riya = buildArticulatedCharacter('female');
    rahul.group.position.set(-0.85, 0, 0);
    riya.group.position.set(0.95, 0, -0.15);
    rahul.group.rotation.y = 0.28;
    riya.group.rotation.y = -0.32;
    applyExpression(rahul, 'scared');
    applyExpression(riya, 'worried');
    scene.add(rahul.group, riya.group);

    let animId = 0;
    let t = 0;
    function tick() {
      animId = requestAnimationFrame(tick);
      if (envRef.current === 'village_dusk') {
        scene.background = new THREE.Color(0x281812);
        scene.fog = new THREE.FogExp2(0x281812, 0.04);
        world.moonLight.color.setHex(0xffb470);
        world.groundMat.color.setHex(0x3a2b1d);
      } else if (envRef.current === 'city_street') {
        scene.background = new THREE.Color(0x1b1a2b);
        scene.fog = new THREE.FogExp2(0x1b1a2b, 0.038);
        world.moonLight.color.setHex(0xf59e56);
        world.groundMat.color.setHex(0x26262e);
      } else {
        scene.background = new THREE.Color(0x0b1220);
        scene.fog = new THREE.FogExp2(0x0b1220, 0.045);
        world.moonLight.color.setHex(0x9bc4ff);
        world.groundMat.color.setHex(0x1c261d);
      }

      if (shotRef.current === 'wide') camera.position.set(0, 2.7, 7.2);
      else if (shotRef.current === 'closeup') camera.position.set(-0.75, 2.05, 2.55);
      else camera.position.set(0, 2.1, 4.6);
      camera.lookAt(0, 1.55, 0);

      if (playingRef.current) {
        t += 0.03;
        rahul.armL.rotation.x = Math.sin(t * 2.2) * 0.28;
        rahul.armR.rotation.x = -Math.sin(t * 2.2) * 0.28;
        rahul.head.rotation.y = Math.sin(t * 0.9) * 0.18;
        riya.head.rotation.y = Math.cos(t * 0.8) * 0.14;
        riya.armR.rotation.x = -0.35 + Math.sin(t * 3) * 0.12;
        world.lanternLight.intensity = 3.0 + Math.sin(t * 7) * 0.28;
        world.fireflies.position.y = Math.sin(t * 0.6) * 0.15;
      }
      renderer.render(scene, camera);
    }
    tick();

    const onResize = () => {
      if (!el) return;
      const nw = el.clientWidth || 640;
      const nh = el.clientHeight || 340;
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

  return <div ref={mountRef} className="w-full h-72 sm:h-96 bg-[#0b1220]" />;
}
