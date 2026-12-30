'use client';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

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
    scene.background = new THREE.Color(0x0c131d);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
    camera.position.set(0, 2.3, 5.4);
    camera.lookAt(0, 1.4, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x4b5568, 0.75));
    const moonLight = new THREE.DirectionalLight(0x88b4e8, 0.95);
    moonLight.position.set(4, 7, 4);
    scene.add(moonLight);

    const lanternLight = new THREE.PointLight(0xffa94d, 2.2, 10);
    lanternLight.position.set(-2.1, 2.3, 0.8);
    scene.add(lanternLight);

    const groundMat = new THREE.MeshStandardMaterial({ color: 0x1f281f, roughness: 0.95 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.8, 8), new THREE.MeshStandardMaterial({ color: 0x4a3525 }));
    post.position.set(-2.1, 1.4, 0.6);
    scene.add(post);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffc069 }));
    bulb.position.set(-2.1, 2.45, 0.75);
    scene.add(bulb);

    const hut = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.0), new THREE.MeshStandardMaterial({ color: 0x4d3c2e, roughness: 0.9 }));
    hut.position.set(0.5, 1.0, -3.2);
    scene.add(hut);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0x6b3222, roughness: 0.85 }));
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0.5, 2.6, -3.2);
    scene.add(roof);

    function makeChar(shirtHex: number, skinHex: number, xPos: number) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.15, 14), new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 }));
      body.position.y = 1.1;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 18), new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.5 }));
      head.position.y = 2.0;
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.8 }));
      hair.position.y = 2.04;
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
      eyeL.position.set(-0.11, 2.02, 0.3);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      g.add(body, head, hair, eyeL, eyeR);
      g.position.set(xPos, 0, 0);
      return g;
    }

    const charA = makeChar(0x3a8d8c, 0xd89f78, -0.7);
    const charB = makeChar(0xd89b3c, 0xd4966e, 0.85);
    scene.add(charA, charB);

    let animId = 0;
    let t = 0;
    function tick() {
      animId = requestAnimationFrame(tick);
      if (envRef.current === 'village_dusk') {
        scene.background = new THREE.Color(0x2c1b14);
        moonLight.color.setHex(0xffb470);
        groundMat.color.setHex(0x3a2b1d);
      } else if (envRef.current === 'city_street') {
        scene.background = new THREE.Color(0x1b1a29);
        moonLight.color.setHex(0xf59e56);
        groundMat.color.setHex(0x2a2a30);
      } else {
        scene.background = new THREE.Color(0x0c131d);
        moonLight.color.setHex(0x88b4e8);
        groundMat.color.setHex(0x1f281f);
      }

      if (shotRef.current === 'wide') camera.position.set(0, 3.2, 8.2);
      else if (shotRef.current === 'closeup') camera.position.set(-0.6, 2.0, 3.2);
      else camera.position.set(0, 2.3, 5.4);
      camera.lookAt(0, 1.4, 0);

      if (playingRef.current) {
        t += 0.025;
        charA.position.y = Math.abs(Math.sin(t * 2)) * 0.08;
        charA.rotation.y = Math.sin(t * 0.7) * 0.25 + 0.3;
        charB.position.y = Math.abs(Math.cos(t * 1.6)) * 0.05;
        charB.rotation.y = Math.cos(t * 0.5) * 0.2 - 0.35;
        lanternLight.intensity = 2.0 + Math.sin(t * 7) * 0.18;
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

  return <div ref={mountRef} className="w-full h-72 sm:h-96 bg-[#0d0c0b]" />;
}
