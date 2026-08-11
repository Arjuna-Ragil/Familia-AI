"use client";

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export default function VrmViewer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [lookStatus, setLookStatus] = useState("Looking Forward");

  useEffect(() => {
    if (!containerRef.current) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xFFFFFF);

    const camera = new THREE.PerspectiveCamera(
      30.0,
      window.innerWidth / window.innerHeight,
      0.1,
      20.0
    );
    camera.position.set(0.0, 1.2, -2.0);
    camera.lookAt(0.0, 1.2, 0.0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    containerRef.current.appendChild(renderer.domElement);

    const light = new THREE.DirectionalLight(0xffffff, Math.PI);
    light.position.set(1.0, 1.0, 1.0).normalize();
    scene.add(light);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    scene.add(ambientLight);

    const gridHelper = new THREE.GridHelper(50, 50, 0xEEEEEE, 0xEEEEEE);
    scene.add(gridHelper);

    // OrbitControls
    // const controls = new OrbitControls(camera, renderer.domElement);
    // controls.screenSpacePanning = true;
    // controls.target.set(0.0, 1.2, 0.0);
    // controls.update();

    // Look At Idle
    const lookAtTarget = new THREE.Object3D();
    scene.add(lookAtTarget);
    
    let lookState = 0; // 0: straight, 1: mouse, 2: random
    let lookTimer = 0;
    const currentLookPos = new THREE.Vector3(0, 1.4, -2); 
    const targetLookPos = new THREE.Vector3(0, 1.4, -2);
    
    const mouse = new THREE.Vector2(0, 0);
    const onMouseMove = (e: MouseEvent) => {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('mousemove', onMouseMove);

    let currentVrm: any = undefined;
    const loader = new GLTFLoader();

    loader.register((parser) => {
      return new VRMLoaderPlugin(parser);
    });

    loader.load(
      '/charlotte.vrm',
      (gltf) => {
        const vrm = gltf.userData.vrm;
        
        VRMUtils.combineSkeletons(gltf.scene);

        scene.add(vrm.scene);
        currentVrm = vrm;
        
        if (vrm.lookAt) {
          vrm.lookAt.target = lookAtTarget;
        }
        
        vrm.scene.rotation.y = Math.PI; 
      },
      (progress) => console.log('Loading model...', 100.0 * (progress.loaded / progress.total), '%'),
      (error) => console.error('Error loading VRM:', error)
    );

    let time = 0;
    let lastTime = performance.now();

    function animate() {
      requestAnimationFrame(animate);

      const currentTime = performance.now();
      const deltaTime = (currentTime - lastTime) / 1000;
      lastTime = currentTime;
      time += deltaTime;
      
      if (currentVrm) {
        lookTimer -= deltaTime;
        if (lookTimer <= 0) {
          lookTimer = 2 + Math.random() * 3;
          lookState = Math.floor(Math.random() * 3); // 0, 1, or 2
          
          if (lookState === 0) {
            targetLookPos.set(0, 1.4, -2);
            setLookStatus("Looking Forward");
          } else if (lookState === 2) {
            targetLookPos.set((Math.random() - 0.5) * 2, 1.4 + (Math.random() - 0.5) * 1.5, -2);
            setLookStatus("Looking Randomly");
          } else if (lookState === 1) {
            setLookStatus("Following Mouse");
          }
        }
        
        if (lookState === 1) {
          targetLookPos.set(-mouse.x * 2.5, 1.4 + mouse.y * 1.5, -2);
        }
        
        currentLookPos.lerp(targetLookPos, 4 * deltaTime);
        lookAtTarget.position.copy(currentLookPos);

        // Idle Animation 
        const chest = currentVrm.humanoid?.getNormalizedBoneNode('chest');
        if (chest) {
           chest.rotation.x = Math.sin(time * 2.0) * 0.02;
        }

        const spine = currentVrm.humanoid?.getNormalizedBoneNode('spine');
        if (spine) {
           spine.rotation.x = Math.sin(time * 1.5) * 0.01;
           spine.rotation.y = Math.sin(time * 0.8) * 0.01;
        }

        const leftArm = currentVrm.humanoid?.getNormalizedBoneNode('leftUpperArm');
        const rightArm = currentVrm.humanoid?.getNormalizedBoneNode('rightUpperArm');
        const leftLowerArm = currentVrm.humanoid?.getNormalizedBoneNode('leftLowerArm');
        const rightLowerArm = currentVrm.humanoid?.getNormalizedBoneNode('rightLowerArm');
        const leftHand = currentVrm.humanoid?.getNormalizedBoneNode('leftHand');
        const rightHand = currentVrm.humanoid?.getNormalizedBoneNode('rightHand');

        if (leftArm) {
          leftArm.rotation.z = -1.1 - Math.sin(time * 1.5) * 0.01;
          leftArm.rotation.x = 0.2; 
          leftArm.rotation.y = -0.2; 
        }
        if (rightArm) {
          rightArm.rotation.z = 1.1 + Math.sin(time * 1.5) * 0.01;
          rightArm.rotation.x = 0.2; 
          rightArm.rotation.y = 0.2; 
        }

        if (leftLowerArm) {
          leftLowerArm.rotation.x = -0.1; 
          leftLowerArm.rotation.z = -1.0; 
          leftLowerArm.rotation.y = -0.3; 
        }
        if (rightLowerArm) {
          rightLowerArm.rotation.x = -0.1;
          rightLowerArm.rotation.z = 1.0;
          rightLowerArm.rotation.y = 0.3;
        }

        if (leftHand) {
           leftHand.rotation.x = -0.2;
           leftHand.rotation.z = -0.2; 
        }
        if (rightHand) {
           rightHand.rotation.x = -0.2;
           rightHand.rotation.z = 0.2; 
        }
        
        const blinkPhase = time % 4;
        let blinkValue = 0;
        if (blinkPhase < 0.15) {
          blinkValue = Math.sin((blinkPhase / 0.15) * Math.PI); 
        }
        currentVrm.expressionManager?.setValue('blink', blinkValue);
        
        currentVrm.update(deltaTime);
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
      if (containerRef.current) {
        containerRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />
      
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-4/5 max-w-xl">
        <input 
          type="text" 
          placeholder="Talk to Charlotte..." 
          className="w-full px-6 py-4 rounded-full bg-white/80 backdrop-blur-md border border-gray-200 shadow-lg text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all text-lg"
        />
      </div>

      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {debugMode && (
          <div className="bg-black/70 text-white px-3 py-2 rounded font-mono text-sm shadow-lg pointer-events-none">
            State: {lookStatus}
          </div>
        )}
        <button 
          onClick={() => setDebugMode(!debugMode)}
          className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors"
        >
          {debugMode ? 'Hide Debug' : 'Show Debug'}
        </button>
      </div>
    </div>
  );
}
