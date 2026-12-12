import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import idleAnimUrl1 from '../assets/model/animations/idle_1.fbx?url';
import idleAnimUrl2 from '../assets/model/animations/Idle_2.fbx?url';
import idleAnimUrl3 from '../assets/model/animations/Idle_3.fbx?url';
import idleAnimUrl4 from '../assets/model/animations/Idle_4.fbx?url';
import idleAnimUrl5 from '../assets/model/animations/Idle_5.fbx?url';
import idleAnimUrl6 from '../assets/model/animations/Idle_6.fbx?url';
import idleAnimUrl7 from '../assets/model/animations/Idle_7.fbx?url';
import idleAnimUrl8 from '../assets/model/animations/Idle_8.fbx?url';
import idleAnimUrl9 from '../assets/model/animations/Idle_9.fbx?url';
import walkingAnimUrl from '../assets/model/animations/Walking.fbx?url';
import fallingIdleAnimUrl from '../assets/model/animations/Falling Idle.fbx?url';
import { loadMixamoAnimation } from '../hooks/useLoadAnimation.js';

function lerpAngle(current, target, t) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

export default function VrmScene({
  analyserRef,
  onLookStatusChange,
  modelUrl,
  isSpeaking = false,
  isLoading = false,
  onModelLoad,
  onInteraction,
  registerHitTest
}) {
  const containerRef = useRef(null);
  const onModelLoadRef = useRef(onModelLoad);
  const onLookStatusChangeRef = useRef(onLookStatusChange);
  const onInteractionRef = useRef(onInteraction);
  const registerHitTestRef = useRef(registerHitTest);
  const busyStateRef = useRef({ isSpeaking, isLoading });

  useEffect(() => {
    onModelLoadRef.current = onModelLoad;
    onLookStatusChangeRef.current = onLookStatusChange;
    onInteractionRef.current = onInteraction;
    registerHitTestRef.current = registerHitTest;
  });

  useEffect(() => {
    busyStateRef.current = { isSpeaking, isLoading };
  }, [isSpeaking, isLoading]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      30.0,
      window.innerWidth / window.innerHeight,
      0.1,
      30.0
    );
    const camZ = -5.2;
    const syncCameraFloor = () => {
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(camZ);
      const camY = halfHeight - 0.015;
      camera.position.set(0.0, camY, camZ);
      camera.lookAt(0.0, camY, 0.0);
    };
    syncCameraFloor();

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.top = '0';
    renderer.domElement.style.left = '0';
    container.appendChild(renderer.domElement);

    const light = new THREE.DirectionalLight(0xffffff, Math.PI);
    light.position.set(-1.0, 0.8, -0.5).normalize();
    scene.add(light);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambientLight);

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
    let isLoadingIdleClip = false;
    let walkAction = null;
    let fallAction = null;
    let currentIdleAction = null;
    let isPlayingIdleAnim = false;
    let nextIdleAnimTime = Math.random() * 5 + 5;

    // Desktop Mate roaming, dragging, headpat/poke & vertical gravity state
    let disposed = false;
    let isWalking = false;
    let isEntering = false;
    let walkTargetX = -1.2;
    let walkWaitTimer = 8 + Math.random() * 10;
    let walkFadeWeight = 0;
    let isDragging = false;
    let pendingDrag = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerDownTime = 0;
    let pointerDownZone = 'body';
    let headpatTimer = 0;
    let headpatTilt = 0;
    let pokeTimer = 0;
    let pokeZone = 'body';
    let exprHappy = 0;
    let exprSurprised = 0;
    let rubLastX = null;
    let rubDir = 0;
    let rubReversals = 0;
    let rubWindowStart = 0;
    let lastHeadpatEmit = 0;
    const headWorldPos = new THREE.Vector3();
    const headTiltQuat = new THREE.Quaternion();
    const headTiltEuler = new THREE.Euler();
    let isFalling = false;
    let fallVelocityY = 0;
    let fallFadeWeight = 0;
    const GRAVITY = 9.8;
    const dragOffset = new THREE.Vector3();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const dragHitPoint = new THREE.Vector3();

    // Raycaster & reusable bounding box for dynamic click-through
    const raycaster = new THREE.Raycaster();
    const rayPointer = new THREE.Vector2();
    const hitBox = new THREE.Box3();
    const hitMin = new THREE.Vector3();
    const hitMax = new THREE.Vector3();

    const getHorizontalBounds = () => {
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(camera.position.z);
      const halfWidth = halfHeight * camera.aspect;
      // Leave slight margin for left action bar (+X is screen-left, -X is screen-right).
      const maxLeftX = Math.max(0.4, halfWidth - 0.65);
      const maxRightX = -Math.max(0.4, halfWidth - 0.45);
      return { maxLeftX, maxRightX };
    };

    const getVerticalBounds = () => {
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(camera.position.z);
      const maxTopY = Math.max(0.8, halfHeight * 2 - 1.3);
      return { minY: 0, maxTopY };
    };

    // Fast AABB hit-test for zero-lag hover/click-through; heavy mesh raycast only on click.
    const checkBoundingBoxHit = (normX, normY) => {
      if (!currentVrm) return false;
      if (isDragging) return true;

      rayPointer.set(normX * 2 - 1, -(normY * 2 - 1));
      raycaster.setFromCamera(rayPointer, camera);

      const pos = currentVrm.scene.position;
      hitMin.set(pos.x - 0.32, pos.y - 0.02, pos.z - 0.3);
      hitMax.set(pos.x + 0.32, pos.y + 1.65, pos.z + 0.3);
      hitBox.set(hitMin, hitMax);

      return raycaster.ray.intersectsBox(hitBox);
    };

    if (registerHitTestRef.current) {
      registerHitTestRef.current(checkBoundingBoxHit);
    }

    const isRayOverHead = (normX, normY) => {
      if (!currentVrm || !currentVrm.scene.visible) return false;
      const headNode = currentVrm.humanoid?.getNormalizedBoneNode('head');
      if (!headNode) return false;
      headNode.getWorldPosition(headWorldPos);
      headWorldPos.y += 0.1;
      rayPointer.set(normX * 2 - 1, -(normY * 2 - 1));
      raycaster.setFromCamera(rayPointer, camera);
      return raycaster.ray.distanceToPoint(headWorldPos) <= 0.22;
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 || !currentVrm) return;
      const normX = e.clientX / window.innerWidth;
      const normY = e.clientY / window.innerHeight;
      if (!checkBoundingBoxHit(normX, normY)) return;

      rayPointer.set(normX * 2 - 1, -(normY * 2 - 1));
      raycaster.setFromCamera(rayPointer, camera);
      const meshHits = raycaster.intersectObject(currentVrm.scene, true);
      if (meshHits.length === 0) return;

      pointerDownZone = 'body';
      const headNode = currentVrm.humanoid?.getNormalizedBoneNode('head');
      if (headNode) {
        headNode.getWorldPosition(headWorldPos);
        if (meshHits[0].point.y >= headWorldPos.y - 0.04) {
          pointerDownZone = 'head';
        }
      }

      pendingDrag = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      pointerDownTime = performance.now();

      if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
        dragOffset.copy(currentVrm.scene.position).sub(dragHitPoint);
      }
    };

    const onPointerMoveDrag = (e) => {
      if (!currentVrm) return;
      const normX = e.clientX / window.innerWidth;
      const normY = e.clientY / window.innerHeight;

      if (pendingDrag && !isDragging) {
        if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) <= 6) {
          return;
        }
        pendingDrag = false;
        // Head is reserved for headpats (both hover-rub and click-rub); only body drags.
        if (pointerDownZone === 'head') {
          rubLastX = normX;
          rubWindowStart = performance.now();
          return;
        }
        isDragging = true;
        isFalling = false;
        fallVelocityY = 0;
        isWalking = false;
        isEntering = false;
        headpatTimer = 0;
        pokeTimer = 0;
        if (walkAction) {
          walkAction.stop();
        }
        walkFadeWeight = 0;
        if (currentIdleAction) {
          currentIdleAction.stop();
          currentIdleAction = null;
          isPlayingIdleAnim = false;
        }
        container.style.cursor = 'grabbing';
      }

      if (isDragging) {
        rayPointer.set(normX * 2 - 1, -(normY * 2 - 1));
        raycaster.setFromCamera(rayPointer, camera);
        if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
          const { maxLeftX, maxRightX } = getHorizontalBounds();
          const { minY, maxTopY } = getVerticalBounds();
          const nextX = THREE.MathUtils.clamp(dragHitPoint.x + dragOffset.x, maxRightX, maxLeftX);
          const nextY = THREE.MathUtils.clamp(dragHitPoint.y + dragOffset.y, minY, maxTopY);
          currentVrm.scene.position.set(nextX, nextY, 0);
        }
        return;
      }

      // Hover-rub headpat detector (no click required)
      if (!pendingDrag && !isFalling && isRayOverHead(normX, normY)) {
        const now = performance.now();
        if (rubLastX === null) {
          rubLastX = normX;
          rubWindowStart = now;
          return;
        }
        const dx = normX - rubLastX;
        if (Math.abs(dx) >= 0.008) {
          const dir = Math.sign(dx);
          if (rubDir !== 0 && dir !== rubDir) {
            if (now - rubWindowStart > 1400) {
              rubReversals = 1;
              rubWindowStart = now;
            } else {
              rubReversals += 1;
            }
          }
          rubDir = dir;
          rubLastX = normX;
          if (rubReversals >= 3) {
            headpatTimer = 1.4;
            headpatTilt = THREE.MathUtils.clamp(-dx * 12, -0.18, 0.18);
            if (now - lastHeadpatEmit > 5000) {
              lastHeadpatEmit = now;
              onInteractionRef.current?.('headpat');
            }
          }
        }
      } else {
        rubLastX = null;
        rubDir = 0;
        rubReversals = 0;
      }
    };

    const onPointerUp = () => {
      if (pendingDrag && !isDragging) {
        pendingDrag = false;
        if (performance.now() - pointerDownTime < 280) {
          pokeTimer = 1.6;
          pokeZone = pointerDownZone;
          onInteractionRef.current?.(pointerDownZone === 'head' ? 'head_tap' : 'poke');
        }
        return;
      }
      pendingDrag = false;
      if (!isDragging) return;
      isDragging = false;
      container.style.cursor = '';
      if (currentVrm && currentVrm.scene.position.y > 0.001) {
        isFalling = true;
        fallVelocityY = 0;
      } else if (currentVrm) {
        currentVrm.scene.position.y = 0;
        isFalling = false;
        fallVelocityY = 0;
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMoveDrag);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);

    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));

    const idleUrls = [
      idleAnimUrl1, idleAnimUrl2, idleAnimUrl3, idleAnimUrl4,
      idleAnimUrl5, idleAnimUrl6, idleAnimUrl7, idleAnimUrl8, idleAnimUrl9
    ];

    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) {
          VRMUtils.deepDispose(gltf.scene);
          return;
        }
        const vrm = gltf.userData.vrm;
        VRMUtils.combineSkeletons(gltf.scene);

        if (vrm.lookAt) {
          vrm.lookAt.target = lookAtTarget;
        }

        const hips = vrm.humanoid?.getNormalizedBoneNode('hips');
        if (hips) {
          currentVrmRestHipsPos = hips.position.clone();
          currentVrmRestHipsQuat = hips.quaternion.clone();
        }

        const revealCharacter = () => {
          if (disposed) {
            VRMUtils.deepDispose(vrm.scene);
            return;
          }
          const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.abs(camera.position.z);
          const halfWidth = halfHeight * camera.aspect;
          const { maxLeftX, maxRightX } = getHorizontalBounds();

          // 0.01% Easter Egg: drop from the sky!
          if (fallAction && Math.random() < 0.0001) {
            const dropX = maxRightX + Math.random() * (maxLeftX - maxRightX);
            vrm.scene.position.set(dropX, halfHeight * 2 + 0.3, 0);
            vrm.scene.rotation.y = Math.PI;
            isFalling = true;
            fallVelocityY = 0;
            fallFadeWeight = 1.0;
            fallAction.reset().play();
            mixer.update(0);
            vrm.update(0);
          } else {
            const fromLeft = Math.random() < 0.5;
            const startX = fromLeft ? halfWidth + 0.85 : -halfWidth - 0.85;
            const targetX = fromLeft ? maxLeftX * 0.72 : maxRightX * 0.65;

            if (walkAction) {
              vrm.scene.position.set(startX, 0, 0);
              const dir = Math.sign(targetX - startX);
              vrm.scene.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
              isWalking = true;
              isEntering = true;
              walkTargetX = targetX;
              walkFadeWeight = 1.0;
              walkAction.reset().play();
              mixer.update(0);
              vrm.update(0);
            } else {
              vrm.scene.position.set(targetX, 0, 0);
              vrm.scene.rotation.y = Math.PI;
            }
          }

          scene.add(vrm.scene);
          currentVrm = vrm;
          if (onModelLoadRef.current) onModelLoadRef.current();
        };

        // Load only 2 initial idle clips + walk + fall upfront; remaining idles load lazily on demand.
        Promise.all([
          Promise.all(idleUrls.slice(0, 2).map((url) => loadMixamoAnimation(url, vrm).catch(() => null))),
          loadMixamoAnimation(walkingAnimUrl, vrm).catch(() => null),
          loadMixamoAnimation(fallingIdleAnimUrl, vrm).catch(() => null)
        ])
          .then(([initialIdleClips, walkClip, fallClip]) => {
            if (disposed) {
              VRMUtils.deepDispose(vrm.scene);
              return;
            }
            mixer = new THREE.AnimationMixer(vrm.scene);
            idleActions = new Array(idleUrls.length).fill(null);
            initialIdleClips.forEach((clip, idx) => {
              if (clip) idleActions[idx] = mixer.clipAction(clip);
            });
            if (walkClip) {
              walkAction = mixer.clipAction(walkClip);
              walkAction.setLoop(THREE.LoopRepeat);
            }
            if (fallClip) {
              fallAction = mixer.clipAction(fallClip);
              fallAction.setLoop(THREE.LoopRepeat);
            }
            revealCharacter();
          })
          .catch((err) => {
            console.error('Error loading FBX animations:', err);
            revealCharacter();
          });
      },
      undefined,
      (error) => {
        console.error('Error loading VRM:', error);
        if (!disposed && onModelLoadRef.current) onModelLoadRef.current();
      }
    );

    let time = 0;
    let lastTime = performance.now();
    let animationFrameId;

    function animate() {
      animationFrameId = requestAnimationFrame(animate);

      const currentTime = performance.now();
      const deltaTime = Math.min(0.1, (currentTime - lastTime) / 1000);
      lastTime = currentTime;
      time += deltaTime;

      if (currentVrm) {
        const { isSpeaking: busySpeaking, isLoading: busyLoading } = busyStateRef.current;
        const isBusy = busySpeaking || busyLoading;

        lookTimer -= deltaTime;
        if (lookTimer <= 0) {
          lookTimer = 2 + Math.random() * 3;
          lookState = Math.floor(Math.random() * 3);

          if (lookState === 0) {
            targetLookPos.set(currentVrm.scene.position.x, 1.4, -2);
            if (onLookStatusChangeRef.current) onLookStatusChangeRef.current('Looking Forward');
          } else if (lookState === 2) {
            targetLookPos.set(
              currentVrm.scene.position.x + (Math.random() - 0.5) * 2,
              1.4 + (Math.random() - 0.5) * 1.2,
              -2
            );
            if (onLookStatusChangeRef.current) onLookStatusChangeRef.current('Looking Randomly');
          } else if (lookState === 1) {
            if (onLookStatusChangeRef.current) onLookStatusChangeRef.current('Following Mouse');
          }
        }

        if (lookState === 1) {
          targetLookPos.set(-mouse.x * 2.5, 1.4 + mouse.y * 1.5, -2);
        }

        currentLookPos.lerp(targetLookPos, 4 * deltaTime);
        lookAtTarget.position.copy(currentLookPos);

        const procTargets = {
          head: new THREE.Quaternion(),
          neck: new THREE.Quaternion(),
          chest: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(time * 2.0) * 0.02, 0, 0)),
          spine: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(time * 1.5) * 0.01, Math.sin(time * 0.8) * 0.01, 0)),
          leftUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, -0.2, -1.4 - Math.sin(time * 1.5) * 0.01)),
          rightUpperArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 0.2, 1.4 + Math.sin(time * 1.5) * 0.01)),
          leftLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, -0.3, -1.0)),
          rightLowerArm: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1, 0.3, 1.0)),
          leftHand: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0, -0.2)),
          rightHand: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0.2))
        };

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

        // Simple vertical gravity when released above the floor (no horizontal momentum)
        if (!isDragging && currentVrm.scene.position.y > 0) {
          isFalling = true;
          fallVelocityY += GRAVITY * deltaTime;
          currentVrm.scene.position.y -= fallVelocityY * deltaTime;
          if (currentVrm.scene.position.y <= 0) {
            currentVrm.scene.position.y = 0;
            fallVelocityY = 0;
            isFalling = false;
          }
        } else if (!isDragging) {
          isFalling = false;
          fallVelocityY = 0;
        }

        const isAirborne = isDragging || isFalling;
        if (isAirborne) {
          if (fallAction && !fallAction.isRunning()) {
            fallAction.reset().play();
          }
          fallFadeWeight = Math.min(1.0, fallFadeWeight + deltaTime * 8);
        } else {
          fallFadeWeight = Math.max(0.0, fallFadeWeight - deltaTime * 8);
          if (fallFadeWeight === 0 && fallAction && fallAction.isRunning()) {
            fallAction.stop();
          }
        }

        // Autonomous Desktop Mate roaming (and walk-in entrance) when not dragged/falling
        if (walkAction && (isEntering || !isBusy) && !isAirborne && fallFadeWeight === 0) {
          if (!isWalking) {
            walkWaitTimer -= deltaTime;
            if (walkWaitTimer <= 0 && !isPlayingIdleAnim) {
              const { maxLeftX, maxRightX } = getHorizontalBounds();
              walkTargetX = maxRightX + Math.random() * (maxLeftX - maxRightX);
              if (Math.abs(walkTargetX - currentVrm.scene.position.x) > 0.35) {
                isWalking = true;
                walkAction.reset().play();
              } else {
                walkWaitTimer = 8 + Math.random() * 10;
              }
            }
          } else {
            const dx = walkTargetX - currentVrm.scene.position.x;
            const walkSpeed = isEntering ? 0.85 : 0.55;
            const step = walkSpeed * deltaTime;
            if (Math.abs(dx) <= step) {
              currentVrm.scene.position.x = walkTargetX;
              isWalking = false;
              isEntering = false;
              walkWaitTimer = 10 + Math.random() * 14;
            } else {
              const dir = Math.sign(dx);
              currentVrm.scene.position.x += dir * step;
              const targetYaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
              currentVrm.scene.rotation.y = lerpAngle(currentVrm.scene.rotation.y, targetYaw, Math.min(1, deltaTime * 8));
            }
          }
        } else if (isWalking) {
          isWalking = false;
          isEntering = false;
          walkWaitTimer = 6 + Math.random() * 8;
        }

        if (!isWalking) {
          currentVrm.scene.rotation.y = lerpAngle(currentVrm.scene.rotation.y, Math.PI, Math.min(1, deltaTime * 6));
        }

        if (isWalking) {
          walkFadeWeight = Math.min(1.0, walkFadeWeight + deltaTime * 4);
        } else {
          walkFadeWeight = Math.max(0.0, walkFadeWeight - deltaTime * 4);
          if (walkFadeWeight === 0 && walkAction && walkAction.isRunning()) {
            walkAction.stop();
          }
        }

        let manualAnimWeight = Math.max(walkFadeWeight, fallFadeWeight);
        if (mixer && idleActions.length > 0 && !isWalking && walkFadeWeight === 0 && !isAirborne && fallFadeWeight === 0) {
          nextIdleAnimTime -= deltaTime;

          if (!isPlayingIdleAnim && !isLoadingIdleClip && nextIdleAnimTime <= 0) {
            const pickIdx = Math.floor(Math.random() * idleUrls.length);
            const cachedAction = idleActions[pickIdx];
            if (cachedAction) {
              isPlayingIdleAnim = true;
              currentIdleAction = cachedAction;
              currentIdleAction.setLoop(THREE.LoopOnce);
              currentIdleAction.clampWhenFinished = true;
              currentIdleAction.reset().play();
            } else {
              isLoadingIdleClip = true;
              const targetVrm = currentVrm;
              loadMixamoAnimation(idleUrls[pickIdx], targetVrm)
                .then((clip) => {
                  isLoadingIdleClip = false;
                  if (disposed || currentVrm !== targetVrm || !mixer || !clip) return;
                  const action = mixer.clipAction(clip);
                  idleActions[pickIdx] = action;
                  if (!isWalking && !isDragging && !isFalling && !isPlayingIdleAnim) {
                    isPlayingIdleAnim = true;
                    currentIdleAction = action;
                    currentIdleAction.setLoop(THREE.LoopOnce);
                    currentIdleAction.clampWhenFinished = true;
                    currentIdleAction.reset().play();
                  }
                })
                .catch(() => {
                  isLoadingIdleClip = false;
                  nextIdleAnimTime = 5;
                });
            }
          }

          if (isPlayingIdleAnim && currentIdleAction) {
            const timeRemaining = currentIdleAction.getClip().duration - currentIdleAction.time;
            if (timeRemaining <= 0.5) {
              manualAnimWeight = Math.max(0.0, timeRemaining / 0.5);
            } else if (currentIdleAction.time < 0.5) {
              manualAnimWeight = Math.min(1.0, currentIdleAction.time / 0.5);
            } else {
              manualAnimWeight = 1.0;
            }

            if (timeRemaining <= 0) {
              isPlayingIdleAnim = false;
              nextIdleAnimTime = Math.random() * 15 + 10;
              currentIdleAction.stop();
              currentIdleAction = null;
            }
          }
        } else if ((isWalking || isAirborne || fallFadeWeight > 0) && currentIdleAction) {
          currentIdleAction.stop();
          currentIdleAction = null;
          isPlayingIdleAnim = false;
        }

        if (mixer) {
          mixer.update(deltaTime);
        }

        // Capture pure mixer output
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

        // Blend procedural body bones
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

        // Keep torso upright and legs gently dangling during drag/fall (avoids deep squatting from Falling Idle.fbx)
        if (fallFadeWeight > 0) {
          const swing = Math.sin(time * 4.5) * 0.08;
          const legTargets = {
            leftUpperLeg: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06 + swing, 0, 0)),
            rightUpperLeg: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06 - swing, 0, 0)),
            leftLowerLeg: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.26 + swing * 0.8, 0, 0)),
            rightLowerLeg: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.26 - swing * 0.8, 0, 0))
          };
          for (const [boneName, targetQuat] of Object.entries(legTargets)) {
            const node = currentVrm.humanoid?.getNormalizedBoneNode(boneName);
            if (node) {
              node.quaternion.slerp(targetQuat, fallFadeWeight);
            }
          }
          if (hips && currentVrmRestHipsPos) {
            hips.quaternion.slerp(currentVrmRestHipsQuat, fallFadeWeight * 0.85);
            hips.position.lerp(currentVrmRestHipsPos, fallFadeWeight);
          }
          const spineNode = currentVrm.humanoid?.getNormalizedBoneNode('spine');
          if (spineNode) spineNode.quaternion.slerp(procTargets.spine, fallFadeWeight * 0.75);
          const chestNode = currentVrm.humanoid?.getNormalizedBoneNode('chest');
          if (chestNode) chestNode.quaternion.slerp(procTargets.chest, fallFadeWeight * 0.65);
        }

        if (headpatTimer > 0) headpatTimer = Math.max(0, headpatTimer - deltaTime);
        if (pokeTimer > 0) pokeTimer = Math.max(0, pokeTimer - deltaTime);

        let targetHappy = 0;
        let targetSurprised = 0;
        if (headpatTimer > 0 || (pokeTimer > 0 && pokeZone === 'head')) {
          targetHappy = 0.85;
        } else if (pokeTimer > 0 && pokeZone === 'body') {
          if (pokeTimer > 0.9) {
            targetSurprised = 0.85;
          } else {
            targetHappy = 0.45;
          }
        }

        const exprStep = Math.min(1, deltaTime * 8);
        exprHappy = THREE.MathUtils.lerp(exprHappy, targetHappy, exprStep);
        exprSurprised = THREE.MathUtils.lerp(exprSurprised, targetSurprised, exprStep);
        currentVrm.expressionManager?.setValue('happy', exprHappy);
        currentVrm.expressionManager?.setValue('surprised', exprSurprised);

        const blinkPhase = time % 4;
        let blinkValue = 0;
        if (blinkPhase < 0.15) {
          blinkValue = Math.sin((blinkPhase / 0.15) * Math.PI);
        }
        currentVrm.expressionManager?.setValue('blink', blinkValue * Math.max(0, 1 - exprHappy * 1.3));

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

        const head = currentVrm.humanoid?.getNormalizedBoneNode('head');
        if (head && mixerQuats['head']) {
          head.quaternion.slerpQuaternions(mixerQuats['head'], head.quaternion, procW);
        }
        if (head && headpatTimer > 0) {
          const tiltWeight = Math.min(1, headpatTimer);
          headTiltEuler.set(0.05 * tiltWeight, 0, (Math.sin(time * 6) * 0.05 + headpatTilt * 0.35) * tiltWeight);
          headTiltQuat.setFromEuler(headTiltEuler);
          head.quaternion.multiply(headTiltQuat);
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
      if (!container) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) return;

      const aspect = width / height;
      camera.aspect = aspect;
      camera.fov = aspect < 1.0 ? 30.0 / aspect : 30.0;
      syncCameraFloor();
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    });

    resizeObserver.observe(container);

    return () => {
      disposed = true;
      if (registerHitTestRef.current) registerHitTestRef.current(null);
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMoveDrag);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
      resizeObserver.disconnect();
      cancelAnimationFrame(animationFrameId);
      if (mixer) {
        mixer.stopAllAction();
        if (currentVrm?.scene) {
          mixer.uncacheRoot(currentVrm.scene);
        }
        mixer = null;
      }
      idleActions = [];
      walkAction = null;
      fallAction = null;
      currentIdleAction = null;
      if (currentVrm?.scene) {
        scene.remove(currentVrm.scene);
        VRMUtils.deepDispose(currentVrm.scene);
        currentVrm = undefined;
      }
      if (container && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [modelUrl]);

  return <div ref={containerRef} className="w-full h-full absolute inset-0" />;
}
