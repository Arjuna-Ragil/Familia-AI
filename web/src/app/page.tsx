'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Link from 'next/link';
import EcosystemSection from '@/components/EcosystemSection';
import LocalBrainSection from '@/components/LocalBrainSection';
import CapabilitiesCarousel from '@/components/CapabilitiesCarousel';
import ExperienceSection from '@/components/ExperienceSection';
import PlatformsAndFooter from '@/components/PlatformsAndFooter';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const HeroVrmStage = dynamic(() => import('@/components/HeroVrmStage'), {
  ssr: false,
});

const GITHUB_URL = 'https://github.com/Arjuna-Ragil/Familia-AI';

export default function Home() {
  const container = useRef<HTMLDivElement>(null);
  const titleContainer = useRef<HTMLDivElement>(null);
  const splashBg = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const topNav = useRef<HTMLElement>(null);

  const [heroReady, setHeroReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!splashDone) {
      window.scrollTo(0, 0);
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
    } else {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    }
    return () => {
      document.documentElement.style.overflow = '';
      document.body.style.overflow = '';
    };
  }, [splashDone]);

  const projectWord = 'Project'.split('');
  const familiaWord = 'Familia'.split('');

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          isDesktop: '(min-width: 768px)',
          isMobile: '(max-width: 767px)',
        },
        (context) => {
          const { isDesktop } = context.conditions as { isDesktop: boolean };
          const targetTop = isDesktop ? '36px' : '24px';
          const targetLeft = isDesktop ? '56px' : '24px';

          const tl = gsap.timeline();

          gsap.set(titleContainer.current, {
            xPercent: -50,
            yPercent: -50,
            top: '50%',
            left: '50%',
            scale: isDesktop ? 1.45 : 1.2,
            autoAlpha: 1,
          });

          gsap.set(content.current, { opacity: 0, y: 24 });
          gsap.set(topNav.current, { opacity: 0, y: -10 });
          gsap.set('.letter', { opacity: 0, filter: 'blur(10px)' });

          tl.to(
            '.letter',
            {
              duration: 1.4,
              opacity: 1,
              filter: 'blur(0px)',
              stagger: {
                amount: 0.9,
                from: 'random',
              },
              ease: 'power2.out',
            },
            'start'
          )
            .to(
              titleContainer.current,
              {
                duration: 1.4,
                xPercent: 0,
                yPercent: 0,
                top: targetTop,
                left: targetLeft,
                scale: 1,
                ease: 'expo.inOut',
              },
              'start+=1.6'
            )
            .to(
              splashBg.current,
              {
                duration: 1.1,
                opacity: 0,
                ease: 'power2.inOut',
                display: 'none',
              },
              'start+=1.8'
            )
            .to(
              [content.current, topNav.current],
              {
                duration: 0.95,
                opacity: 1,
                y: 0,
                ease: 'power3.out',
              },
              'start+=2.25'
            )
            .call(
              () => {
                setSplashDone(true);
                setHeroReady(true);
                requestAnimationFrame(() => ScrollTrigger.refresh());
              },
              [],
              'start+=2.35'
            );
        }
      );

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const scrollReveal = (
          targets: gsap.TweenTarget,
          trigger: string | Element,
          fromVars: gsap.TweenVars,
          toVars: gsap.TweenVars = {},
          start = 'top 86%'
        ) => {
          gsap.fromTo(targets, fromVars, {
            opacity: 1,
            x: 0,
            y: 0,
            scale: 1,
            duration: 0.78,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            ...toVars,
            scrollTrigger: {
              trigger,
              start,
              once: true,
            },
          });
        };

        // Section 2 — Multi-Node P2P Ecosystem
        scrollReveal('[data-anim="eco-header"]', '[data-anim="eco-header"]', {
          opacity: 0,
          y: 26,
        });
        scrollReveal(
          '[data-anim="eco-stage"]',
          '[data-anim="eco-stage"]',
          { opacity: 0, y: 34, scale: 0.985 },
          { duration: 0.85 }
        );
        scrollReveal('[data-anim="eco-subhead"]', '[data-anim="eco-subhead"]', {
          opacity: 0,
          y: 20,
        });
        scrollReveal(
          '[data-anim="eco-pillar"]',
          '[data-anim="eco-pillar"]',
          { opacity: 0, y: 24 },
          { stagger: 0.1 }
        );

        // Section 3 — Local Brain (Alternating Diagonal Split)
        scrollReveal(
          '[data-anim="brain-left-a"]',
          '[data-anim="brain-left-a"]',
          { opacity: 0, x: -28, y: 16 },
          { duration: 0.82 }
        );
        scrollReveal(
          '[data-anim="brain-right-a"]',
          '[data-anim="brain-right-a"]',
          { opacity: 0, x: 28, y: 16 },
          { duration: 0.82, delay: 0.08 }
        );
        scrollReveal(
          '[data-anim="brain-left-b"]',
          '[data-anim="brain-left-b"]',
          { opacity: 0, x: -28, y: 16 },
          { duration: 0.82 }
        );
        scrollReveal(
          '[data-anim="brain-right-b"]',
          '[data-anim="brain-right-b"]',
          { opacity: 0, x: 28, y: 16 },
          { duration: 0.82, delay: 0.08 }
        );

        // Section 4 — Capabilities Carousel
        scrollReveal('[data-anim="cap-header"]', '[data-anim="cap-header"]', {
          opacity: 0,
          y: 24,
        });
        scrollReveal(
          '[data-anim="cap-pill"]',
          '[data-anim="cap-pill"]',
          { opacity: 0, y: 12 },
          { duration: 0.5, stagger: 0.055 }
        );
        scrollReveal(
          '[data-anim="cap-deck"]',
          '[data-anim="cap-deck"]',
          { opacity: 0, y: 28, scale: 0.985 },
          { duration: 0.82 }
        );

        // Section 5 — Desktop Simulator
        scrollReveal('[data-anim="exp-header"]', '[data-anim="exp-header"]', {
          opacity: 0,
          y: 24,
        });
        scrollReveal(
          '[data-anim="exp-desktop"]',
          '[data-anim="exp-desktop"]',
          { opacity: 0, y: 34, scale: 0.982 },
          { duration: 0.88 }
        );
        scrollReveal(
          '[data-anim="exp-card"]',
          '[data-anim="exp-card"]',
          { opacity: 0, y: 22 },
          { stagger: 0.1 }
        );

        // Section 6 — Platform Matrix, CTA & Credits
        scrollReveal('[data-anim="plat-header"]', '[data-anim="plat-header"]', {
          opacity: 0,
          y: 22,
        });
        scrollReveal(
          '[data-anim="plat-table"]',
          '[data-anim="plat-table"]',
          { opacity: 0, y: 26 },
          { duration: 0.82 }
        );
        scrollReveal(
          '[data-anim="plat-cta"]',
          '[data-anim="plat-cta"]',
          { opacity: 0, y: 30, scale: 0.975 },
          { duration: 0.82 },
          'top 92%'
        );
        scrollReveal(
          '[data-anim="credit-pill"]',
          'footer',
          { opacity: 0, y: 10 },
          { duration: 0.45, stagger: 0.035 },
          'top 98%'
        );

        let refreshRaf = 0;
        const ro = new ResizeObserver(() => {
          cancelAnimationFrame(refreshRaf);
          refreshRaf = requestAnimationFrame(() => ScrollTrigger.refresh());
        });
        if (container.current) {
          ro.observe(container.current);
        }

        return () => {
          cancelAnimationFrame(refreshRaf);
          ro.disconnect();
        };
      });

      return () => mm.revert();
    },
    { scope: container }
  );

  return (
    <main
      ref={container}
      className="relative w-full overflow-x-hidden bg-gray-50 text-gray-900 font-sans"
    >
      <section className="relative w-full min-h-screen lg:h-screen overflow-hidden">
      {/* Perspective Architectural Floor Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-1/2 pointer-events-none z-10 overflow-hidden"
        style={{ perspective: '1000px' }}
      >
        <div
          className="absolute w-[200vw] h-[200%] left-[-50vw] bottom-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to top, #94a3b8 1px, transparent 1px)',
            backgroundSize: '4rem 4rem',
            transform: 'rotateX(75deg)',
            transformOrigin: 'bottom center',
            maskImage: 'linear-gradient(to top, black 8%, transparent 62%)',
            WebkitMaskImage: 'linear-gradient(to top, black 8%, transparent 62%)',
          }}
        />
      </div>

      {/* Splash Screen Backdrop */}
      <div ref={splashBg} className="fixed inset-0 bg-white z-40" />

      {/* Morphing Title Lockup */}
      <div
        ref={titleContainer}
        className="absolute z-50 flex flex-col items-start leading-none invisible pointer-events-none select-none"
      >
        <h2 className="text-base sm:text-xl md:text-2xl font-light tracking-[0.26em] text-gray-500 uppercase ml-0.5 flex">
          {projectWord.map((letter, i) => (
            <span key={`p-${i}`} className="letter inline-block">
              {letter === ' ' ? '\u00A0' : letter}
            </span>
          ))}
        </h2>
        <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-[6.25rem] font-black tracking-tighter text-gray-950 -mt-1 flex">
          {familiaWord.map((letter, i) => (
            <span key={`w-${i}`} className="letter inline-block">
              {letter === ' ' ? '\u00A0' : letter}
            </span>
          ))}
        </h1>
      </div>

      {/* Minimal Top-Right Navigation */}
      <nav
        ref={topNav}
        aria-label="Primary navigation"
        className="absolute top-6 right-6 md:top-10 md:right-14 z-30 flex items-center gap-3 md:gap-5 text-sm font-medium text-gray-600"
      >
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200/80 bg-white/75 px-3.5 py-1.5 text-xs md:text-sm text-gray-700 backdrop-blur-md transition-all hover:border-gray-300 hover:bg-white hover:text-gray-950"
        >
          <span>GitHub</span>
          <svg
            className="h-3.5 w-3.5 text-gray-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </a>
      </nav>

      {/* Main Hero Grid */}
      <div
        ref={content}
        className="relative z-20 flex flex-col lg:flex-row items-stretch justify-between w-full h-full min-h-screen lg:min-h-0 px-6 md:px-14 pt-36 sm:pt-40 lg:pt-44"
      >
        {/* Left Column: Ecosystem Positioning & CTAs */}
        <div className="w-full lg:w-[48%] flex-1 lg:flex-initial flex flex-col justify-center pb-14 lg:pb-16 z-30">

          <h3 className="text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-gray-950 leading-[1.18] max-w-xl mb-5">
            Your devices, each carrying its own autonomous AI companion.
          </h3>

          <p className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl mb-8 font-normal">
            Instead of thin terminals sharing one centralized cloud bot,{' '}
            <span className="font-medium text-gray-900">Familia</span> runs
            independent companions on Desktop and Android—with plain Markdown
            memory, natural voice, 3D VRM &amp; 2D PNGTuber avatars, and direct
            peer-to-peer collaboration.
          </p>

          {/* Compact Ecosystem Capability Tags */}
          <div className="flex flex-wrap gap-2 mb-9 max-w-xl">
            {[
              'Familia-PC (Wails)',
              'Familia-Android',
              'Markdown Memory',
              'Hybrid Local / Cloud',
            ].map((tag) => (
              <span
                key={tag}
                className="rounded-lg border border-gray-200/80 bg-white/75 px-2.5 py-1 text-xs font-mono text-gray-600 backdrop-blur-xs"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
            <Link
              href="/download"
              className="group inline-flex items-center justify-center gap-2.5 bg-gray-950 text-white px-7 py-3.5 rounded-full font-semibold hover:bg-gray-800 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-black/15 text-base"
            >
              <svg
                className="h-4 w-4 transition-transform group-hover:translate-y-0.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              <span>Download</span>
            </Link>

            <Link
              href="/docs"
              className="group inline-flex items-center justify-center gap-2 bg-white/90 text-gray-900 border border-gray-200 px-7 py-3.5 rounded-full font-semibold hover:bg-white hover:border-gray-300 transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xs text-base backdrop-blur-md"
            >
              <span>Docs &amp; Guide</span>
              <svg
                className="h-4 w-4 text-gray-500 transition-transform group-hover:translate-x-0.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </Link>
          </div>
        </div>

        {/* Right Column: Live 3D Companion Stage (Desktop lg+ only) */}
        {isDesktopViewport && (
          <div className="relative hidden lg:block lg:w-[54%] lg:h-[calc(100vh-2rem)] lg:-mt-36 self-end pointer-events-auto">
            <HeroVrmStage heroReady={heroReady} />
          </div>
        )}
      </div>
      </section>

      <EcosystemSection />
      <LocalBrainSection />
      <CapabilitiesCarousel />
      <ExperienceSection />
      <PlatformsAndFooter />
    </main>
  );
}
