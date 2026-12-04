'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import {
  VRMAnimation,
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from '@pixiv/three-vrm-animation';

interface HeroVrmStageProps {
  /** Triggered once the splash screen finishes so Charlotte peeks in right on cue. */
  heroReady: boolean;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
}

function easeInOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

export default function HeroVrmStage({ heroReady }: HeroVrmStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const heroReadyRef = useRef(heroReady);

  useEffect(() => {
    heroReadyRef.current = heroReady;
  }, [heroReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let animationFrameId = 0;

    const scene = new THREE.Scene();
    scene.background = null;

    const initialWidth = container.clientWidth || 640;
    const initialHeight = container.clientHeight || 640;
    const initialAspect = initialWidth / initialHeight;

    const camera = new THREE.PerspectiveCamera(
      initialAspect < 1 ? 26 / initialAspect : 26,
      initialAspect,
      0.1,
      20
    );
    camera.position.set(0.0, 1.32, -1.95);
    camera.lookAt(0.0, 1.32, 0.0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(initialWidth, initialHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    // Studio three-point lighting on transparent background
    const keyLight = new THREE.DirectionalLight(0xffffff, Math.PI * 0.92);
    keyLight.position.set(1.2, 1.8, -1.6).normalize();
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef2ff, 0.85);
    fillLight.position.set(-1.5, 0.9, -1.0).normalize();
    scene.add(fillLight);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambientLight);

    const lookAtTarget = new THREE.Object3D();
    lookAtTarget.position.set(0, 1.38, -1.95);
    scene.add(lookAtTarget);

    const mouse = new THREE.Vector2(0, 0);
    const currentLookPos = new THREE.Vector3(0, 1.38, -1.95);
    const targetLookPos = new THREE.Vector3(0, 1.38, -1.95);

    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onMouseMove);

    let currentVrm: VRM | undefined;
    let loadedVrmAnim: VRMAnimation | undefined;
    let mixer: THREE.AnimationMixer | undefined;
    let introAction: THREE.AnimationAction | undefined;
    let clipDuration = 4.95;

    // Snapshots of final clamped VRMA pose so gentle wave never accumulates across frames
    let capturedEndPose = false;
    const baseRightUpperArmQuat = new THREE.Quaternion();
    const baseRightLowerArmQuat = new THREE.Quaternion();
    const baseRightHandQuat = new THREE.Quaternion();
    const baseChestQuat = new THREE.Quaternion();

    // Reusable math objects for zero-allocation screen-plane waving
    const worldZAxis = new THREE.Vector3(0, 0, 1);
    const localXAxis = new THREE.Vector3(1, 0, 0);
    const parentWorldQuat = new THREE.Quaternion();
    const invParentQuat = new THREE.Quaternion();
    const localWaveAxis = new THREE.Vector3();
    const swingQuat = new THREE.Quaternion();
    const breathQuat = new THREE.Quaternion();

    const applyScreenPlaneSwing = (
      bone: THREE.Object3D | null | undefined,
      baseQuat: THREE.Quaternion,
      angle: number
    ) => {
      if (!bone || !bone.parent) return;
      bone.quaternion.copy(baseQuat);
      if (Math.abs(angle) < 1e-5) return;
      bone.parent.updateWorldMatrix(true, false);
      bone.parent.getWorldQuaternion(parentWorldQuat);
      invParentQuat.copy(parentWorldQuat).invert();
      localWaveAxis.copy(worldZAxis).applyQuaternion(invParentQuat).normalize();
      swingQuat.setFromAxisAngle(localWaveAxis, angle);
      bone.quaternion.premultiply(swingQuat);
    };

    const tryBindAnimation = () => {
      if (!currentVrm || !loadedVrmAnim || mixer) return;

      const rawClip = createVRMAnimationClip(
        loadedVrmAnim,
        currentVrm as unknown as Parameters<typeof createVRMAnimationClip>[1]
      );
      // Let Three.js vrm.lookAt drive eye gaze smoothly without clip overrides
      rawClip.tracks = rawClip.tracks.filter(
        (track) => !track.name.toLowerCase().includes('eye')
      );

      clipDuration = rawClip.duration || 4.95;
      mixer = new THREE.AnimationMixer(currentVrm.scene);
      introAction = mixer.clipAction(rawClip);
      introAction.setLoop(THREE.LoopOnce, 1);
      introAction.clampWhenFinished = true;
    };

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

    // Preload VRM character & VRMA animation in parallel during splash screen
    loader.load(
      '/Charlotte.vrm',
      (gltf) => {
        if (disposed) return;

        const vrm = gltf.userData.vrm as VRM | undefined;
        if (!vrm) return;

        VRMUtils.combineSkeletons(gltf.scene);

        vrm.scene.rotation.y = Math.PI;
        // Start hidden below bottom edge at tight close-up surprise depth
        vrm.scene.position.set(0, -0.5, -1.42);

        if (vrm.lookAt) {
          vrm.lookAt.target = lookAtTarget;
        }

        scene.add(vrm.scene);
        currentVrm = vrm;
        tryBindAnimation();
      },
      undefined,
      (error) => {
        console.error('Error loading Charlotte VRM:', error);
      }
    );

    loader.load(
      '/familia-intro.vrma',
      (gltf) => {
        if (disposed) return;
        const vrmAnimations = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
        if (vrmAnimations && vrmAnimations.length > 0) {
          loadedVrmAnim = vrmAnimations[0];
          tryBindAnimation();
        }
      },
      undefined,
      (error) => {
        console.error('Error loading familia-intro.vrma:', error);
      }
    );

    let time = 0;
    let lastTime = performance.now();
    let sequenceStarted = false;
    let sequenceTime = 0;

    function animate() {
      if (disposed) return;
      animationFrameId = requestAnimationFrame(animate);

      const now = performance.now();
      const deltaTime = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      time += deltaTime;

      if (currentVrm && mixer && introAction) {
        if (!sequenceStarted && heroReadyRef.current) {
          sequenceStarted = true;
          sequenceTime = 0;
          capturedEndPose = false;
          introAction.reset();
          introAction.play();
        }

        let posY = -0.5;
        let posZ = -1.42;
        let relaxedWeight = 0.4;
        let happyWeight = 0.05;

        if (sequenceStarted) {
          sequenceTime += deltaTime;
          mixer.update(deltaTime);

          // Replicate the Blender render framing curve (tight close-up surprise -> large upper-body):
          // 0.0 -> 0.95s: pop up right into close-up face & glasses surprise
          // 0.95 -> 2.35s: hold close-up peek while head tilts/turns curiously
          // 2.35 -> 3.95s: pull back smoothly to bold waist-up framing as arm rises
          // 3.95s+: rock-steady settled framing
          if (sequenceTime < 0.95) {
            const t = easeOutCubic(sequenceTime / 0.95);
            posY = lerp(-0.5, -0.17, t);
            posZ = -1.42;
            relaxedWeight = lerp(0.35, 0.5, t);
            happyWeight = lerp(0.0, 0.06, t);
          } else if (sequenceTime < 2.35) {
            posY = -0.17;
            posZ = -1.42;
            const t = (sequenceTime - 0.95) / 1.4;
            relaxedWeight = lerp(0.5, 0.58, t);
            happyWeight = lerp(0.06, 0.08, t);
          } else if (sequenceTime < 3.95) {
            const t = easeInOutCubic((sequenceTime - 2.35) / 1.6);
            posY = lerp(-0.17, -0.03, t);
            posZ = lerp(-1.42, -0.45, t);
            relaxedWeight = lerp(0.58, 0.65, t);
            happyWeight = lerp(0.08, 0.12, t);
          } else {
            posY = -0.03;
            posZ = -0.45;
            relaxedWeight = 0.65;
            happyWeight = 0.12;
          }

          // After the 1-shot VRMA finishes, snapshot its end pose once and apply gentle non-accumulating wave
          if (sequenceTime >= clipDuration) {
            const humanoid = currentVrm.humanoid;
            const rightUpperArm = humanoid?.getNormalizedBoneNode('rightUpperArm');
            const rightLowerArm = humanoid?.getNormalizedBoneNode('rightLowerArm');
            const rightHand = humanoid?.getNormalizedBoneNode('rightHand');
            const chest = humanoid?.getNormalizedBoneNode('chest');

            if (!capturedEndPose) {
              if (rightUpperArm) baseRightUpperArmQuat.copy(rightUpperArm.quaternion);
              if (rightLowerArm) baseRightLowerArmQuat.copy(rightLowerArm.quaternion);
              if (rightHand) baseRightHandQuat.copy(rightHand.quaternion);
              if (chest) baseChestQuat.copy(chest.quaternion);
              capturedEndPose = true;
            }

            const postTime = sequenceTime - clipDuration;
            const waveBlend = Math.min(1, postTime / 0.6);

            // Slow, gentle side-to-side wave starting cleanly from sin(0) = 0
            const shoulderSwing = Math.sin(postTime * 2.4) * 0.022 * waveBlend;
            const forearmSwing = Math.sin(postTime * 2.4) * 0.095 * waveBlend;
            const handSwing = Math.sin(postTime * 2.4 - 0.4) * 0.12 * waveBlend;

            applyScreenPlaneSwing(rightUpperArm, baseRightUpperArmQuat, shoulderSwing);
            applyScreenPlaneSwing(rightLowerArm, baseRightLowerArmQuat, forearmSwing);
            applyScreenPlaneSwing(rightHand, baseRightHandQuat, handSwing);

            if (chest) {
              chest.quaternion.copy(baseChestQuat);
              breathQuat.setFromAxisAngle(
                localXAxis,
                Math.sin(postTime * 1.4) * 0.006 * waveBlend
              );
              chest.quaternion.multiply(breathQuat);
            }
          }
        }

        currentVrm.scene.position.set(0, posY, posZ);

        // Eye gaze: focus camera during close-up peek, then smoothly track user cursor
        if (!sequenceStarted || sequenceTime < 2.4) {
          targetLookPos.set(0, 1.36, -1.95);
        } else {
          targetLookPos.set(-mouse.x * 1.35, 1.3 + mouse.y * 0.8, -1.95);
        }
        currentLookPos.lerp(targetLookPos, 4.5 * deltaTime);
        lookAtTarget.position.copy(currentLookPos);

        // Natural blinking + relaxed affectionate half-smile
        const blinkPhase = time % 4.2;
        const blinkValue =
          blinkPhase < 0.14 ? Math.sin((blinkPhase / 0.14) * Math.PI) : 0;

        currentVrm.expressionManager?.setValue('blink', blinkValue);
        currentVrm.expressionManager?.setValue('relaxed', relaxedWeight);
        currentVrm.expressionManager?.setValue('happy', happyWeight);

        currentVrm.update(deltaTime);
      }

      renderer.render(scene, camera);
    }
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || disposed) return;
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;
      if (width === 0 || height === 0) return;

      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = aspect < 1 ? 26 / aspect : 26;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('mousemove', onMouseMove);
      resizeObserver.disconnect();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-full h-full select-none">
      {/* Subtle studio aura behind Charlotte */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 bottom-0 top-12 rounded-full bg-radial from-violet-200/35 via-slate-200/20 to-transparent blur-3xl"
      />

      {/* Three.js Transparent Stage */}
      <div
        ref={containerRef}
        className="relative w-full h-full mask-[linear-gradient(to_top,transparent_0%,black_10%,black_100%)]"
      />
    </div>
  );
}
