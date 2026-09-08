import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
// import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import idleAnimUrl1 from '../assets/model/animations/idle_1.fbx?url';
import idleAnimUrl2 from '../assets/model/animations/Idle_2.fbx?url';
import idleAnimUrl3 from '../assets/model/animations/Idle_3.fbx?url';
import idleAnimUrl4 from '../assets/model/animations/Idle_4.fbx?url';
import idleAnimUrl5 from '../assets/model/animations/Idle_5.fbx?url';
import idleAnimUrl6 from '../assets/model/animations/Idle_6.fbx?url';
import idleAnimUrl7 from '../assets/model/animations/Idle_7.fbx?url';
import idleAnimUrl8 from '../assets/model/animations/Idle_8.fbx?url';
import idleAnimUrl9 from '../assets/model/animations/Idle_9.fbx?url';
import { loadMixamoAnimation } from '../hooks/useLoadAnimation.js';

export default function VrmScene({ analyserRef, onLookStatusChange, modelUrl, onModelLoad }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      30.0,
      window.innerWidth / window.innerHeight,
      0.1,
      20.0
    );
    camera.position.set(-0.3, 1.3, -1.5);
    camera.lookAt(0.0, 1.2, 0.0);

    const renderer = new THREE.WebGLRenderer({ 
      antialias: true, 
      powerPreference: "high-performance",
      alpha: true
    });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    containerRef.current.appendChild(renderer.domElement);

    const light = new THREE.DirectionalLight(0xffffff, Math.PI);
    light.position.set(-1.0, 0.5, 0).normalize();
    scene.add(light);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    // const controls = new OrbitControls(camera, renderer.domElement);
    // controls.screenSpacePanning = true;
    // controls.target.set(0.0, 1.2, 0.0);
    // controls.update();

    const lookAtTarget = new THREE.Object3D();
    scene.add(lookAtTarget);

    let lookState = 0; // 0: straight, 1: mouse, 2: random
    let lookTimer = 0;
    const currentLookPos = new THREE.Vector3(0, 1.4, -2);
    const targetLookPos = new THREE.Vector3(0, 1.4, -2);

    const mouse = new THREE.Vector2(0, 0);
    const onMouseMove = (e) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onMouseMove);

    let currentVrm = undefined;
    let currentVrmRestHipsPos = null;
    let currentVrmRestHipsQuat = null;
    let mixer = null;
    let idleActions = [];
    let currentIdleAction = null;
    let isPlayingAnim = false;
    let nextAnimTime = Math.random() * 5 + 5;

    const loader = new GLTFLoader();

    loader.register((parser) => {
      return new VRMLoaderPlugin(parser);
    });

    loader.load(
      modelUrl,
      (gltf) => {
        const vrm = gltf.userData.vrm;

        VRMUtils.combineSkeletons(gltf.scene);

        scene.add(vrm.scene);
        currentVrm = vrm;

        if (vrm.lookAt) {
          vrm.lookAt.target = lookAtTarget;
        }

        vrm.scene.rotation.y = Math.PI;

        if (onModelLoad) onModelLoad();

        const animUrls = [
          idleAnimUrl1, idleAnimUrl2, idleAnimUrl3, idleAnimUrl4,
          idleAnimUrl5, idleAnimUrl6, idleAnimUrl7, idleAnimUrl8, idleAnimUrl9
        ];

        Promise.all(animUrls.map(url => loadMixamoAnimation(url, vrm)))
        .then((clips) => {
          mixer = new THREE.AnimationMixer(vrm.scene);
          idleActions = clips.map(clip => mixer.clipAction(clip));
        }).catch(err => console.error('Error loading FBX animations:', err));
      },
      (progress) => console.log('Loading model...', 100.0 * (progress.loaded / progress.total), '%'),
      (error) => {
        console.error('Error loading VRM:', error);
        if (onModelLoad) onModelLoad();
      }
    );

    let time = 0;
    let lastTime = performance.now();
    let animationFrameId;

    function animate() {
      animationFrameId = requestAnimationFrame(animate);

      const currentTime = performance.now();
      const deltaTime = (currentTime - lastTime) / 1000;
      lastTime = currentTime;
      time += deltaTime;

      if (currentVrm) {
        lookTimer -= deltaTime;
        if (lookTimer <= 0) {
          lookTimer = 2 + Math.random() * 3;
          lookState = Math.floor(Math.random() * 3);

          if (lookState === 0) {
            targetLookPos.set(0, 1.4, -2);
            if (onLookStatusChange) onLookStatusChange("Looking Forward");
          } else if (lookState === 2) {
            targetLookPos.set((Math.random() - 0.5) * 2, 1.4 + (Math.random() - 0.5) * 1.5, -2);
            if (onLookStatusChange) onLookStatusChange("Looking Randomly");
          } else if (lookState === 1) {
            if (onLookStatusChange) onLookStatusChange("Following Mouse");
          }
        }

        if (lookState === 1) {
          targetLookPos.set(-mouse.x * 2.5, 1.4 + mouse.y * 1.5, -2);
        }

        currentLookPos.lerp(targetLookPos, 4 * deltaTime);
        lookAtTarget.position.copy(currentLookPos);

        const procTargets = {
          chest: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(time * 2.0) * 0.02, 0, 0)),
          spine: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(time * 1.5) * 0.01, Math.sin(time * 0.8) * 0.01, 0)),
          leftUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.2, -1.4 - Math.sin(time * 1.5) * 0.01)),
          rightUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.2, 1.4 + Math.sin(time * 1.5) * 0.01)),
          leftLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -0.3, -1.0)),
          rightLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.3, 1.0)),
          leftHand: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, -0.2)),
          rightHand: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0.2))
        };

        // 1. Set base pose so un-animated tracks default to procedural pose, not T-pose.
        // For hips, we need to save the rest position to blend properly.
        if (!currentVrmRestHipsPos) {
          const hips = currentVrm.humanoid?.getNormalizedBoneNode('hips');
          if (hips) {
            currentVrmRestHipsPos = hips.position.clone();
            currentVrmRestHipsQuat = hips.quaternion.clone();
          }
        }
        
        for (const [boneName, targetQuat] of Object.entries(procTargets)) {
          const node = currentVrm.humanoid?.getNormalizedBoneNode(boneName);
          if (node) node.quaternion.copy(targetQuat);
        }
        
        const hips = currentVrm.humanoid?.getNormalizedBoneNode('hips');
        if (hips && currentVrmRestHipsPos) {
           hips.position.copy(currentVrmRestHipsPos);
           hips.quaternion.copy(currentVrmRestHipsQuat);
        }

        let manualAnimWeight = 0.0;
        if (mixer && idleActions.length > 0) {
          nextAnimTime -= deltaTime;
          
          if (!isPlayingAnim && nextAnimTime <= 0) {
            isPlayingAnim = true;
            // Pick a random animation
            currentIdleAction = idleActions[Math.floor(Math.random() * idleActions.length)];
            currentIdleAction.setLoop(THREE.LoopOnce);
            currentIdleAction.clampWhenFinished = true;
            currentIdleAction.reset().play(); // Play at full weight always!
          }
          
          if (isPlayingAnim && currentIdleAction) {
            const timeRemaining = currentIdleAction.getClip().duration - currentIdleAction.time;
            
            // Calculate flawless linear crossfades based purely on clip playback time
            if (timeRemaining <= 0.5) {
                manualAnimWeight = Math.max(0.0, timeRemaining / 0.5);
            } else if (currentIdleAction.time < 0.5) {
                manualAnimWeight = Math.min(1.0, currentIdleAction.time / 0.5);
            } else {
                manualAnimWeight = 1.0;
            }
            
            if (timeRemaining <= 0) {
              isPlayingAnim = false;
              nextAnimTime = Math.random() * 15 + 10;
              currentIdleAction.stop();
              currentIdleAction = null;
            }
          }
          
          mixer.update(deltaTime);
        }

        // 2. Capture pure mixer output
        const mixerQuats = {};
        const mixerPoss = {};
        const allBlendBones = [...Object.keys(procTargets), 'head', 'neck', 'hips'];
        for (const b of allBlendBones) {
          const node = currentVrm.humanoid?.getNormalizedBoneNode(b);
          if (node) {
             mixerQuats[b] = node.quaternion.clone();
             if (b === 'hips') mixerPoss[b] = node.position.clone();
          }
        }

        // 3. Blend procedural body bones (LookAt doesn't affect these)
        const procW = 1.0 - manualAnimWeight;
        for (const [boneName, targetQuat] of Object.entries(procTargets)) {
          const node = currentVrm.humanoid?.getNormalizedBoneNode(boneName);
          if (node && mixerQuats[boneName]) {
            node.quaternion.slerpQuaternions(mixerQuats[boneName], targetQuat, procW);
          }
        }
        
        if (hips && mixerQuats['hips'] && currentVrmRestHipsPos) {
           hips.quaternion.slerpQuaternions(mixerQuats['hips'], currentVrmRestHipsQuat, procW);
           hips.position.lerpVectors(mixerPoss['hips'], currentVrmRestHipsPos, procW);
        }

        const blinkPhase = time % 4;
        let blinkValue = 0;
        if (blinkPhase < 0.15) {
          blinkValue = Math.sin((blinkPhase / 0.15) * Math.PI);
        }
        currentVrm.expressionManager?.setValue('blink', blinkValue);

        if (analyserRef?.current) {
          const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
          analyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          const mouthOpen = Math.min(1.0, average / 40.0);
          currentVrm.expressionManager?.setValue('aa', mouthOpen);
        } else {
          currentVrm.expressionManager?.setValue('aa', 0);
        }

        currentVrm.update(deltaTime);

        // 4. Blend head/neck (LookAt overwrote these during vrm.update)
        const head = currentVrm.humanoid?.getNormalizedBoneNode('head');
        if (head && mixerQuats['head']) {
          head.quaternion.slerpQuaternions(mixerQuats['head'], head.quaternion, procW);
        }
        
        const neck = currentVrm.humanoid?.getNormalizedBoneNode('neck');
        if (neck && mixerQuats['neck']) {
          neck.quaternion.slerpQuaternions(mixerQuats['neck'], neck.quaternion, procW);
        }
      }

      renderer.render(scene, camera);
    }
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current) return;
      const width = containerRef.current.clientWidth;
      const height = containerRef.current.clientHeight;

      if (width === 0 || height === 0) return;

      const aspect = width / height;
      camera.aspect = aspect;

      if (aspect < 1.0) {
        camera.fov = 30.0 / aspect;
      } else {
        camera.fov = 30.0;
      }

      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      resizeObserver.disconnect(); 
      cancelAnimationFrame(animationFrameId);
      if (containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [analyserRef, onLookStatusChange]);

  return <div ref={containerRef} className="w-full h-full absolute" />;
}
