"use client";

import { useState, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import VrmScene from './VrmScene';
import { useCharlotteLogic } from '../hooks/useCharlotteLogic';

gsap.registerPlugin(useGSAP);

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
  const { state, actions, refs } = useCharlotteLogic();
  const [lookStatus, setLookStatus] = useState("Looking Forward");
  const [showChatLog, setShowChatLog] = useState(false);

  const splashRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const tl = gsap.timeline();
    tl.to(textRef.current, { opacity: 1, duration: 0.8, ease: "power2.out", delay: 0.2 })
      .to(splashRef.current, { 
        xPercent: 100, 
        duration: 1.2, 
        ease: "power3.inOut",
        delay: 1.0 
      });
  });

  return (
    <div className="relative w-screen h-screen overflow-hidden">
      {/* Loading Splash Screen */}
      <div 
        ref={splashRef} 
        className="absolute inset-0 bg-white z-50 flex items-center justify-center pointer-events-none"
      >
        <div ref={textRef} className="flex flex-col items-start opacity-0 font-sans -mt-20">
          <span className="text-2xl text-gray-400 font-light tracking-widest uppercase">Loading</span>
          <span className="text-6xl text-gray-900 font-black tracking-tighter mt-1 ml-12">Charlotte...</span>
        </div>
      </div>

      <VrmScene 
        analyserRef={refs.analyserRef} 
        onLookStatusChange={setLookStatus} 
      />

      {(state.displayedText || state.isLoading) && (
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 w-4/5 max-w-3xl p-6 text-center pointer-events-none">
          <p className="text-2xl leading-relaxed min-h-24 font-sans font-bold text-white tracking-wide" style={{ textShadow: '-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0px 2px 0 #000, 2px 0px 0 #000, 0px -2px 0 #000, -2px 0px 0 #000' }}>
            {state.isLoading ? <span className="animate-pulse opacity-70">Charlotte is thinking...</span> : state.displayedText}
          </p>
        </div>
      )}

      {showChatLog && (
        <div className="absolute top-4 left-4 bottom-24 w-80 bg-white/90 backdrop-blur-md border border-gray-200 rounded-lg shadow-xl flex flex-col overflow-hidden z-10">
          <div className="p-4 bg-gray-100 border-b border-gray-200 font-bold text-gray-700 flex justify-between items-center">
            <span>Chat History</span>
            <button onClick={() => setShowChatLog(false)} className="text-gray-500 hover:text-gray-800 text-lg leading-none">&times;</button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {state.chatHistory.length === 0 ? (
              <div className="text-gray-400 text-sm italic">No messages yet.</div>
            ) : (
              state.chatHistory.map((msg, idx) => (
                <div key={idx} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <span className="text-xs font-semibold text-gray-500 mb-1">{msg.role === 'user' ? 'You' : 'Charlotte'}</span>
                  <div className={`px-3 py-2 rounded-lg text-sm max-w-[90%] ${msg.role === 'user' ? 'bg-blue-500 text-white rounded-br-none' : 'bg-gray-200 text-gray-800 rounded-bl-none'}`}>
                    {msg.content}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-4/5 max-w-xl flex gap-2 items-center">
        <input
          type="text"
          value={state.inputText}
          onChange={(e) => actions.setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              actions.sendMessage(state.inputText);
              actions.setInputText("");
            }
          }}
          disabled={state.isLoading || state.isTyping}
          placeholder={state.isLoading ? "Thinking..." : state.isTyping ? "Charlotte is talking..." : "Talk to Charlotte..."}
          className="w-full px-6 py-4 rounded-full bg-white/80 backdrop-blur-md border border-gray-200 shadow-lg text-gray-800 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-400 transition-all text-lg disabled:opacity-50"
        />
        <button
          onClick={actions.toggleRecording}
          disabled={state.isLoading || state.isTyping}
          className={`shrink-0 flex items-center justify-center w-14 h-14 rounded-full shadow-lg transition-all border ${
            state.isRecording 
              ? 'bg-red-500 hover:bg-red-600 border-red-600 text-white animate-pulse' 
              : 'bg-white/80 hover:bg-white backdrop-blur-md border-gray-200 text-gray-700'
          } disabled:opacity-50 text-xl`}
          title={state.isRecording ? "Stop Recording" : "Start Recording"}
        >
          {state.isRecording ? '⏹️' : '🎙️'}
        </button>
      </div>

      <div className="absolute bottom-4 left-4">
        <button
          onClick={() => setShowChatLog(!showChatLog)}
          className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors"
        >
          {showChatLog ? 'Hide Chat Log' : 'Show Chat Log'}
        </button>
      </div>

      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {state.debugMode && (
          <div className="bg-black/70 text-white px-3 py-2 rounded font-mono text-sm shadow-lg pointer-events-none">
            State: {lookStatus}
          </div>
        )}
        {state.debugMode && state.ttsEnabled && (
          <div className="flex flex-col gap-2 items-end">
            <div className="flex flex-col gap-1 bg-white/80 p-2 rounded shadow border border-gray-200 items-center w-full">
              <label className="text-xs text-gray-700 font-medium w-full text-center">Pitch Shifter: {state.pitchDetune}</label>
              <input
                type="range"
                min="-600"
                max="600"
                step="50"
                value={state.pitchDetune}
                onChange={(e) => actions.setPitchDetune(Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div className="flex flex-row gap-2">
              <select
                value={state.selectedVoice}
                onChange={(e) => actions.setSelectedVoice(e.target.value)}
                className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors outline-none cursor-pointer"
              >
                {KOKORO_VOICES.map(v => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
              <button
                onClick={() => actions.playAudio("Hello! I am Charlotte. How does my voice sound?")}
                className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-2 rounded shadow text-sm font-medium transition-colors"
              >
                Test
              </button>
            </div>
          </div>
        )}
        <button
          onClick={() => actions.setTtsEnabled(!state.ttsEnabled)}
          className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors"
        >
          {state.ttsEnabled ? '🔊 TTS On' : '🔇 TTS Off'}
        </button>
        <button
          onClick={() => actions.setDebugMode(!state.debugMode)}
          className="bg-white/80 hover:bg-white text-gray-800 px-3 py-2 rounded shadow border border-gray-200 text-sm font-medium transition-colors"
        >
          {state.debugMode ? 'Hide Debug' : 'Show Debug'}
        </button>
      </div>
    </div>
  );
}
