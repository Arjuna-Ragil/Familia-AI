import { useEffect, useRef } from 'react';

export default function PngTuberScene({
  imageUrl = '',
  isSpeaking = false,
  analyserRef,
  idleBrightness = 0.45,
  onImageLoad
}) {
  const imgRef = useRef(null);
  const notifiedEmptyRef = useRef(false);

  useEffect(() => {
    if (!imageUrl && !notifiedEmptyRef.current) {
      notifiedEmptyRef.current = true;
      onImageLoad?.();
    }
    if (imageUrl) {
      notifiedEmptyRef.current = false;
    }
  }, [imageUrl, onImageLoad]);

  // Run audio-reactive transform loop ONLY while speaking to minimize battery/CPU usage.
  useEffect(() => {
    const imgEl = imgRef.current;
    if (!imgEl) return;

    if (!isSpeaking) {
      imgEl.style.transform = 'translateY(0px) scale(1)';
      return;
    }

    let rafId = 0;
    let smoothed = 0;
    const dataArray = analyserRef?.current
      ? new Uint8Array(analyserRef.current.frequencyBinCount || 128)
      : null;

    const tick = () => {
      let level = 0.35;
      const analyser = analyserRef?.current;
      if (analyser && dataArray) {
        analyser.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          const norm = (dataArray[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        level = Math.min(1, rms * 5.5);
      }

      smoothed = smoothed * 0.65 + level * 0.35;
      const bounceY = -(smoothed * 10);
      const scale = 1 + smoothed * 0.035;
      imgEl.style.transform = `translateY(${bounceY.toFixed(2)}px) scale(${scale.toFixed(4)})`;

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (imgRef.current) {
        imgRef.current.style.transform = 'translateY(0px) scale(1)';
      }
    };
  }, [isSpeaking, analyserRef]);

  if (!imageUrl) {
    return (
      <div className="w-screen h-screen flex items-center justify-center pointer-events-none select-none px-6">
        <div className="px-4 py-3 rounded-xl bg-black/75 text-white text-xs text-center backdrop-blur-sm border border-white/15 max-w-xs space-y-1">
          <div className="font-semibold">2D PNGTuber Mode Active</div>
          <div className="text-white/75 text-[11px]">
            Add <code className="font-mono text-white">default.png</code> to <code className="font-mono text-white">frontend/src/assets/model/</code> or import an image in Settings → Character.
          </div>
        </div>
      </div>
    );
  }

  const brightness = isSpeaking ? 1 : Math.max(0.15, Math.min(0.95, Number(idleBrightness) || 0.45));
  const saturate = isSpeaking ? 1 : 0.85;

  return (
    <div className="w-screen h-screen flex items-end justify-center pointer-events-none select-none overflow-hidden pb-2">
      <img
        ref={imgRef}
        src={imageUrl}
        alt="Character Avatar"
        draggable={false}
        onLoad={() => onImageLoad?.()}
        onError={() => onImageLoad?.()}
        style={{
          filter: `brightness(${brightness}) saturate(${saturate})`,
          transition: 'filter 160ms ease, transform 90ms ease-out',
          willChange: isSpeaking ? 'transform, filter' : 'auto'
        }}
        className="max-h-[92vh] max-w-[92vw] object-contain"
      />
    </div>
  );
}
