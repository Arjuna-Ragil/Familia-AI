'use client';

import { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Link from 'next/link';

gsap.registerPlugin(useGSAP);

export default function Home() {
  const container = useRef<HTMLDivElement>(null);
  const titleContainer = useRef<HTMLDivElement>(null);
  const splashBg = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const projectWord = "Project".split("");
  const whiteRoomWord = "WhiteRoom".split("");

  useGSAP(() => {
    const tl = gsap.timeline();

    // Fix FOUC: Set initial states before revealing
    gsap.set(titleContainer.current, {
      xPercent: -50,
      yPercent: -50,
      top: "50%",
      left: "50%",
      scale: 1.5,
      autoAlpha: 1 // Reveals the container now that it's centered
    });
    
    gsap.set(content.current, { opacity: 0, y: 30 });
    gsap.set(".letter", { opacity: 0, filter: "blur(10px)" });

    // 1. Reveal letters randomly (not left to right)
    tl.to(".letter", {
      duration: 1.5,
      opacity: 1,
      filter: "blur(0px)",
      stagger: {
        amount: 1,
        from: "random" // This makes them pop in randomly!
      },
      ease: "power2.out"
    }, "start")
    
    // 2. Move title to top left
    .to(titleContainer.current, {
      duration: 1.5,
      xPercent: 0,
      yPercent: 0,
      top: "40px",
      left: "40px",
      scale: 1,
      ease: "expo.inOut",
    }, "start+=1.8") // Wait for the text reveal to finish
    
    // 3. Fade out splash background
    .to(splashBg.current, {
      duration: 1.2,
      opacity: 0,
      ease: "power2.inOut",
      display: "none"
    }, "start+=2.0")
    
    // 4. Fade in actual landing page content
    .to(content.current, {
      duration: 1,
      opacity: 1,
      y: 0,
      ease: "power3.out"
    }, "start+=2.5");

  }, { scope: container });

  return (
    <main ref={container} className="relative w-screen h-screen overflow-hidden bg-gray-50 text-gray-900 font-sans">
      {/* Splash Screen Background */}
      <div ref={splashBg} className="absolute inset-0 bg-white z-40"></div>

      {/* Title that animates from splash to header */}
      {/* invisible class prevents FOUC; autoAlpha in GSAP reveals it */}
      <div 
        ref={titleContainer} 
        className="absolute z-50 flex flex-col items-start leading-none invisible"
      >
        <h2 className="text-xl md:text-3xl font-light tracking-widest text-gray-500 uppercase ml-1 flex">
          {projectWord.map((letter, i) => (
            <span key={`p-${i}`} className="letter inline-block">{letter === " " ? "\u00A0" : letter}</span>
          ))}
        </h2>
        <h1 className="text-6xl md:text-[7rem] font-black tracking-tighter text-gray-900 -mt-1.25 flex">
          {whiteRoomWord.map((letter, i) => (
            <span key={`w-${i}`} className="letter inline-block">{letter === " " ? "\u00A0" : letter}</span>
          ))}
        </h1>
      </div>

      {/* Landing Page Content */}
      <div ref={content} className="absolute inset-0 pt-60 px-10 md:px-24 flex flex-col items-start z-30">
        <div className="max-w-2xl mt-10">
          <p className="text-xl md:text-2xl text-gray-600 mb-10 leading-relaxed font-light">
            An interactive AI experience featuring advanced Voice Synthesis, LLM integration, and real-time 3D avatars.
          </p>
          <div className="flex gap-4">
            <Link href="/charlotte" className="bg-black text-white px-8 py-4 rounded-full font-bold hover:bg-gray-800 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-black/20 text-lg">
              Meet Charlotte
            </Link>
            <button className="bg-white text-black border border-gray-200 px-8 py-4 rounded-full font-bold hover:bg-gray-50 transition-all hover:scale-105 active:scale-95 shadow-sm text-lg">
              Learn More
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
