"use client";

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const KOKORO_VOICES = [
  { id: "af_heart", name: "Heart (US Female)" },
  { id: "af_aoede", name: "Aoede (US Female)" },
  { id: "af_bella", name: "Bella (US Female)" },
  { id: "af_kore", name: "Kore (US Female)" },
  { id: "af_nova", name: "Nova (US Female)" },
  { id: "af_river", name: "River (US Female) X" },
  { id: "af_sky", name: "Sky (US Female) X" },
  { id: "bf_alice", name: "Alice (UK Female) X" },
  { id: "bf_emma", name: "Emma (UK Female) X" },
  { id: "bf_isabella", name: "Isabella (UK Female)" },
  { id: "bf_lily", name: "Lily (UK Female) X" },
];

export default function VrmViewer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [debugMode, setDebugMode] = useState(false);
  const [lookStatus, setLookStatus] = useState("Looking Forward");
  const [selectedVoice, setSelectedVoice] = useState("af_heart");

  const [inputText, setInputText] = useState("");
  const [fullText, setFullText] = useState("");
  const [displayedText, setDisplayedText] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [pitchDetune, setPitchDetune] = useState(150);
  const pitchDetuneRef = useRef(150);
  useEffect(() => { pitchDetuneRef.current = pitchDetune; }, [pitchDetune]);

  const ttsRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    let mounted = true;
    const initTTS = async () => {
      try {
        const { KokoroTTS } = await import("kokoro-js");
        const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8" });
        if (mounted) {
          ttsRef.current = tts;
          console.log("Kokoro-JS loaded!");
        }
      } catch (e) {
        console.error("Failed to load Kokoro", e);
      }
    };
    initTTS();
    return () => { mounted = false; };
  }, []);

  const playAudio = async (text: string) => {
    if (!ttsRef.current) return;
    try {
      const audioData = await ttsRef.current.generate(text, { voice: selectedVoice });

      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        analyserRef.current = audioCtxRef.current.createAnalyser();
        analyserRef.current.fftSize = 256;
        analyserRef.current.connect(audioCtxRef.current.destination);
      }
      const audioCtx = audioCtxRef.current;
      const analyser = analyserRef.current!;

      const buffer = audioCtx.createBuffer(1, audioData.audio.length, audioData.sampling_rate);
      buffer.getChannelData(0).set(audioData.audio);

      if (audioSourceRef.current) {
        audioSourceRef.current.stop();
        audioSourceRef.current.disconnect();
      }

      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.detune.value = pitchDetuneRef.current;
      source.connect(analyser);
      source.start();
      audioSourceRef.current = source;
    } catch (e) {
      console.error("Audio generation failed:", e);
    }
  };

  useEffect(() => {
    if (isTyping && displayedText.length < fullText.length) {
      const timeoutId = setTimeout(() => {
        setDisplayedText(fullText.slice(0, displayedText.length + 1));
      }, 35);
      return () => clearTimeout(timeoutId);
    } else if (isTyping && displayedText.length === fullText.length) {
      setIsTyping(false);
    }
  }, [displayedText, isTyping, fullText]);

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    setIsLoading(true);
    setFullText("");
    setDisplayedText("");

    try {
      const res = await fetch("http://localhost:8080/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gemma-4-E4B",
          messages: [
            { role: "system", content: "You are Charlotte. Keep your answers conversational. Max character is 500 for each respond. Do NOT use emojis, asterisks, or special formatting, because your text will be sent directly to a speech synthesizer." },
            { role: "user", content: text }
          ]
        })
      });
      const data = await res.json();

      if (data.error) {
        setFullText("LLM Error: " + (data.error.message || JSON.stringify(data.error)));
      } else if (data.choices && data.choices.length > 0) {
        const reply = data.choices[0].message?.content || "...";
        setFullText(reply);
        if (ttsEnabled) {
          playAudio(reply);
        }
      } else {
        setFullText("Unexpected response: " + JSON.stringify(data));
      }

      setIsTyping(true);
    } catch (e: any) {
      console.error(e);
      setFullText("Connection failed: " + e.message);
      setIsTyping(true);
    } finally {
      setIsLoading(false);
    }
  };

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
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.screenSpacePanning = true;
    controls.target.set(0.0, 1.2, 0.0);
    controls.update();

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

        // Audio Lip Sync
        if (analyserRef.current) {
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

      {(displayedText || isLoading) && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 w-4/5 max-w-3xl p-6 text-center pointer-events-none">
          <p className="text-2xl leading-relaxed min-h-24 font-sans font-bold text-white tracking-wide" style={{ textShadow: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0px 2px 0 #000, 2px 0px 0 #000, 0px -2px 0 #000, -2px 0px 0 #000' }}>
            {isLoading ? <span className="animate-pulse opacity-70">Charlotte is thinking...</span> : displayedText}
          </p>
        </div>
      )}

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-4/5 max-w-xl">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              sendMessage(inputText);
              setInputText("");
            }
          }}
          disabled={isLoading || isTyping}
          placeholder={isLoading ? "Thinking..." : isTyping ? "Charlotte is talking..." : "Talk to Charlotte..."}
          className="w-full px-6 py-4 rounded-full bg-white/80 backdrop-blur-md border border-gray-200 shadow-lg text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all text-lg disabled:opacity-50"
        />
      </div>

      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {debugMode && (
          <div className="bg-black/70 text-white px-3 py-2 rounded font-mono text-sm shadow-lg pointer-events-none">
            State: {lookStatus}
          </div>
        )}
        {debugMode && ttsEnabled && (
          <div className="flex flex-col gap-2 items-end">
            <div className="flex flex-col gap-1 bg-white/80 p-2 rounded shadow border border-gray-200 items-center w-full">
              <label className="text-xs text-gray-700 font-medium w-full text-center">Pitch Shifter: {pitchDetune}</label>
              <input
                type="range"
                min="-600"
                max="600"
                step="50"
                value={pitchDetune}
                onChange={(e) => setPitchDetune(Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="flex flex-row gap-2">
              <select
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors outline-none cursor-pointer"
              >
                {KOKORO_VOICES.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
              <button
                onClick={() => playAudio("Hello! I am Charlotte. How does my voice sound?")}
                className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-2 rounded shadow text-sm font-medium transition-colors"
              >
                Test
              </button>
            </div>
          </div>
        )}
        <button
          onClick={() => setTtsEnabled(!ttsEnabled)}
          className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors"
        >
          {ttsEnabled ? '🔊 TTS On' : '🔇 TTS Off'}
        </button>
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
