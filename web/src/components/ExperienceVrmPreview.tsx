'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

interface ExperienceVrmPreviewProps {
  audioLevelRef: React.MutableRefObject<number>;
  isSpeaking: boolean;
}

export default function ExperienceVrmPreview({
  audioLevelRef,
  isSpeaking,
}: ExperienceVrmPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let animationFrameId = 0;

    const scene = new THREE.Scene();
    scene.background = null;

    const width = container.clientWidth || 260;
    const height = container.clientHeight || 340;

    const camera = new THREE.PerspectiveCamera(
      width < height ? 26 / (width / height) : 26,
      width / height,
      0.1,
      20
    );
    camera.position.set(0.0, 1.22, -2.08);
    camera.lookAt(0.0, 1.18, 0.0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const keyLight = new THREE.DirectionalLight(0xffffff, Math.PI * 0.92);
    keyLight.position.set(1.2, 1.8, -1.6).normalize();
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xfdf2f8, 0.85);
    fillLight.position.set(-1.5, 0.9, -1.0).normalize();
    scene.add(fillLight);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambientLight);

    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.38, -2.08);
    scene.add(lookAtTarget);

    const mouse = new THREE.Vector2(0, 0);
    const currentLookPos = new THREE.Vector3(0, 1.38, -2.08);
    const targetLookPos = new THREE.Vector3(0, 1.38, -2.08);

    const onPointerMove = (e: PointerEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', onPointerMove);

    let currentVrm: VRM | undefined;
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    loader.load(
      '/Charlotte.vrm',
      (gltf) => {
        if (disposed) return;
        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm) return;

        VRMUtils.combineSkeletons(gltf.scene);
        vrm.scene.rotation.y = Math.PI;
        if (vrm.lookAt) {
          vrm.lookAt.target = lookAtTarget;
        }
        scene.add(vrm.scene);
        currentVrm = vrm;
        setIsLoaded(true);
      },
      undefined,
      (error) => {
        console.error('Error loading desktop overlay VRM:', error);
      }
    );

    let time = 0;
    let lastTime = performance.now();
    let smoothedMouth = 0;

    function animate() {
      if (disposed) return;
      animationFrameId = requestAnimationFrame(animate);

      const now = performance.now();
      const deltaTime = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      time += deltaTime;

      if (currentVrm) {
        targetLookPos.set(-mouse.x * 1.15, 1.36 + mouse.y * 0.65, -2.08);
        currentLookPos.lerp(targetLookPos, 5 * deltaTime);
        lookAtTarget.position.copy(currentLookPos);

        const humanoid = currentVrm.humanoid;
        const chest = humanoid?.getNormalizedBoneNode('chest');
        const spine = humanoid?.getNormalizedBoneNode('spine');
        const head = humanoid?.getNormalizedBoneNode('head');
        const leftUpperArm = humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rightUpperArm = humanoid?.getNormalizedBoneNode('rightUpperArm');
        const leftLowerArm = humanoid?.getNormalizedBoneNode('leftLowerArm');
        const rightLowerArm = humanoid?.getNormalizedBoneNode('rightLowerArm');
        const leftHand = humanoid?.getNormalizedBoneNode('leftHand');
        const rightHand = humanoid?.getNormalizedBoneNode('rightHand');

        if (chest) {
          chest.rotation.x = Math.sin(time * 1.6) * 0.012;
        }
        if (spine) {
          spine.rotation.y = Math.sin(time * 0.85) * 0.012;
        }

        // Relaxed natural standing arm posture close to the body
        if (leftUpperArm) {
          leftUpperArm.rotation.z = -1.32 - Math.sin(time * 1.3) * 0.008;
          leftUpperArm.rotation.x = 0.05;
          leftUpperArm.rotation.y = -0.05;
        }
        if (rightUpperArm) {
          rightUpperArm.rotation.z = 1.32 + Math.sin(time * 1.3) * 0.008;
          rightUpperArm.rotation.x = 0.05;
          rightUpperArm.rotation.y = 0.05;
        }
        if (leftLowerArm) {
          leftLowerArm.rotation.z = -0.14;
          leftLowerArm.rotation.y = -0.26;
          leftLowerArm.rotation.x = 0;
        }
        if (rightLowerArm) {
          rightLowerArm.rotation.z = 0.14;
          rightLowerArm.rotation.y = 0.26;
          rightLowerArm.rotation.x = 0;
        }
        if (leftHand) {
          leftHand.rotation.z = 0.08;
          leftHand.rotation.y = -0.06;
        }
        if (rightHand) {
          rightHand.rotation.z = -0.08;
          rightHand.rotation.y = 0.06;
        }

        const speaking = isSpeakingRef.current;
        const rawLevel = speaking ? audioLevelRef.current : 0;
        smoothedMouth += (rawLevel - smoothedMouth) * Math.min(1, deltaTime * 18);

        if (head) {
          head.rotation.z = speaking
            ? Math.sin(time * 2.2) * (0.02 + smoothedMouth * 0.04)
            : Math.sin(time * 0.7) * 0.018;
          head.rotation.x = speaking ? Math.sin(time * 4.5) * smoothedMouth * 0.04 : 0;
        }

        const blinkPhase = time % 4.1;
        const blinkValue =
          blinkPhase < 0.14 ? Math.sin((blinkPhase / 0.14) * Math.PI) : 0;

        currentVrm.expressionManager?.setValue('blink', blinkValue);
        currentVrm.expressionManager?.setValue('relaxed', 0.56);
        currentVrm.expressionManager?.setValue('happy', 0.1);

        if (speaking) {
          currentVrm.expressionManager?.setValue('aa', Math.min(0.95, smoothedMouth));
          currentVrm.expressionManager?.setValue(
            'ou',
            Math.max(0, Math.sin(time * 10) * smoothedMouth * 0.3)
          );
        } else {
          currentVrm.expressionManager?.setValue('aa', 0);
          currentVrm.expressionManager?.setValue('ou', 0);
        }

        currentVrm.update(deltaTime);
      }

      renderer.render(scene, camera);
    }
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || disposed) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w === 0 || h === 0) return;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 26 / aspect : 26;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [audioLevelRef]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {!isLoaded && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full border border-gray-200 bg-white/90 px-3 py-1 text-[10px] font-mono text-gray-500 shadow-2xs">
            Loading 3D...
          </span>
        </div>
      )}
    </div>
  );
}
