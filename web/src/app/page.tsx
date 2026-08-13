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

    gsap.set(titleContainer.current, {
      xPercent: -50,
      yPercent: -50,
      top: "50%",
      left: "50%",
      scale: 1.5,
      autoAlpha: 1
    });
    
    gsap.set(content.current, { opacity: 0, y: 30 });
    gsap.set(".letter", { opacity: 0, filter: "blur(10px)" });

    tl.to(".letter", {
      duration: 1.5,
      opacity: 1,
      filter: "blur(0px)",
      stagger: {
        amount: 1,
        from: "random"
      },
      ease: "power2.out"
    }, "start")
    
    .to(titleContainer.current, {
      duration: 1.5,
      xPercent: 0,
      yPercent: 0,
      top: "40px",
      left: "40px",
      scale: 1,
      ease: "expo.inOut",
    }, "start+=1.8")
    
    .to(splashBg.current, {
      duration: 1.2,
      opacity: 0,
      ease: "power2.inOut",
      display: "none"
    }, "start+=2.0")
    
    .to(content.current, {
      duration: 1,
      opacity: 1,
      y: 0,
      ease: "power3.out"
    }, "start+=2.5");

  }, { scope: container });

  return (
    <main ref={container} className="relative w-screen h-screen overflow-hidden bg-gray-50 text-gray-900 font-sans">
      
      <div className="absolute inset-x-0 bottom-0 h-1/2 pointer-events-none z-10 overflow-hidden" style={{ perspective: '1000px' }}>
        <div 
          className="absolute w-[200vw] h-[200%] left-[-50vw] bottom-0 opacity-20"
          style={{
            backgroundImage: `linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to top, #94a3b8 1px, transparent 1px)`,
            backgroundSize: '4rem 4rem',
            transform: 'rotateX(75deg)',
            transformOrigin: 'bottom center',
            maskImage: 'linear-gradient(to top, black 5%, transparent 60%)',
            WebkitMaskImage: 'linear-gradient(to top, black 5%, transparent 60%)'
          }}
        />
      </div>

      <div ref={splashBg} className="absolute inset-0 bg-white z-40"></div>

      <div 
        ref={titleContainer} 
        className="absolute z-50 flex flex-col items-start leading-none invisible"
      >
        <h2 className="text-xl md:text-2xl lg:text-3xl font-light tracking-widest text-gray-500 uppercase ml-1 flex">
          {projectWord.map((letter, i) => (
            <span key={`p-${i}`} className="letter inline-block">{letter === " " ? "\u00A0" : letter}</span>
          ))}
        </h2>
        <h1 className="text-5xl md:text-7xl lg:text-[7rem] font-black tracking-tighter text-gray-900 -mt-1.25 flex">
          {whiteRoomWord.map((letter, i) => (
            <span key={`w-${i}`} className="letter inline-block">{letter === " " ? "\u00A0" : letter}</span>
          ))}
        </h1>
      </div>

      <div ref={content} className="absolute inset-0 pt-36 md:pt-40 flex flex-col lg:flex-row items-center lg:items-center justify-start lg:justify-between z-30 pointer-events-none w-full px-10 lg:pr-24 overflow-y-auto lg:overflow-hidden pb-10 gap-16 lg:gap-0">
        
        <div className="max-w-xl shrink-0 pointer-events-auto flex flex-col md:items-center mt-10 lg:mt-0">
          <p className="text-lg md:text-xl lg:text-2xl text-gray-600 mb-10 leading-relaxed font-light md:text-center">
            An interactive AI experience featuring advanced Voice Synthesis, LLM integration, and real-time 3D avatars.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href="/charlotte" className="bg-black text-white px-8 py-4 rounded-full font-bold hover:bg-gray-800 transition-all hover:scale-105 active:scale-95 shadow-lg shadow-black/20 text-center text-lg">
              Meet Charlotte
            </Link>
            <button className="bg-white text-black border border-gray-200 px-8 py-4 rounded-full font-bold hover:bg-gray-50 transition-all hover:scale-105 active:scale-95 shadow-sm text-lg">
              Learn More
            </button>
          </div>
        </div>

        <div className="flex gap-4 md:gap-0 pointer-events-auto relative h-72 md:h-96 w-full max-w-sm md:max-w-lg mx-auto lg:mx-0">
           <div className="w-40 md:w-64 h-56 md:h-80 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-gray-200 transform lg:-rotate-6 hover:rotate-0 hover:scale-105 transition-all duration-500 bg-white p-2 group cursor-pointer z-20 absolute left-0 top-0 origin-bottom-left">
             <div className="w-full h-full relative rounded-xl overflow-hidden bg-gray-100">
               {/* eslint-disable-next-line @next/next/no-img-element */}
               <img src="/ilustration/Charlotte Ilustration.png" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" alt="Charlotte Illustration" />
             </div>
           </div>
           
           <div className="w-40 md:w-64 h-56 md:h-80 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-gray-200 transform rotate-6 md:translate-y-12 translate-x-20 md:-translate-x-12 hover:rotate-0 hover:translate-y-8 hover:scale-105 hover:z-30 transition-all duration-500 bg-white p-2 group cursor-pointer z-10 absolute right-0 md:left-32 top-8 origin-bottom-right">
             <div className="w-full h-full relative rounded-xl overflow-hidden bg-gray-100">
               {/* eslint-disable-next-line @next/next/no-img-element */}
               <img src="/ilustration/Charlotte Ilustartion 2.png" className="object-cover w-full h-full group-hover:scale-110 transition-transform duration-700" alt="Charlotte Illustration 2" />
             </div>
           </div>
        </div>

        <div className="lg:absolute bottom-6 left-10 max-w-2xl pointer-events-auto pr-10 mt-10 lg:mt-0 opacity-70">
          <p className="text-xs text-gray-400 italic leading-relaxed">
            * Disclaimer: The illustrations shown as cards are AI-generated placeholders. If you are an artist and want to help create real artwork for this project, please reach out! I am open to commissioning and paying for custom pieces.
          </p>
        </div>
      </div>
    </main>
  );
}
