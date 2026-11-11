import { useState, useEffect, useRef } from 'react';
import { EventsOn, EventsOff } from '../../wailsjs/runtime/runtime';

export function useAutonomousWebcam() {
  const [isLooking, setIsLooking] = useState(false);
  const isLookingRef = useRef(false);

  useEffect(() => {
    isLookingRef.current = isLooking;
  }, [isLooking]);

  useEffect(() => {
    const handleRequestFrame = async () => {
      if (isLookingRef.current) return;
      setIsLooking(true);

      let stream = null;
      let video = null;

      const respond = (base64, err) => {
        try {
          if (window.go?.handlers?.ChatHandler?.ReceiveWebcamFrame) {
            window.go.handlers.ChatHandler.ReceiveWebcamFrame(base64 || '', err || '');
          }
        } catch (e) {
          console.error('[useAutonomousWebcam] Failed to call ReceiveWebcamFrame:', e);
        } finally {
          setIsLooking(false);
        }
      };

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Webcam media API (getUserMedia) not supported in this environment');
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user'
          },
          audio: false
        });

        video = document.createElement('video');
        video.playsInline = true;
        video.muted = true;
        video.srcObject = stream;

        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('Webcam stream timed out waiting for video frame'));
          }, 3500);

          video.onloadeddata = () => {
            clearTimeout(timeout);
            resolve();
          };
          video.onerror = (e) => {
            clearTimeout(timeout);
            reject(e);
          };

          const playPromise = video.play();
          if (playPromise !== undefined) {
            playPromise.catch(() => {});
          }
        });

        await new Promise(r => setTimeout(r, 150));

        const canvas = document.createElement('canvas');
        const vWidth = video.videoWidth || 960;
        const vHeight = video.videoHeight || 540;

        const scale = Math.min(1, 1280 / vWidth);
        canvas.width = Math.round(vWidth * scale);
        canvas.height = Math.round(vHeight * scale);

        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const base64Data = canvas.toDataURL('image/jpeg', 0.85);

        if (stream) {
          stream.getTracks().forEach(t => {
            try {
              t.stop();
            } catch (err) {}
          });
          stream = null;
        }

        if (video) {
          video.srcObject = null;
          video.remove();
          video = null;
        }

        respond(base64Data, '');
      } catch (err) {
        console.warn('[useAutonomousWebcam] Camera capture failed:', err);
        if (stream) {
          stream.getTracks().forEach(t => {
            try {
              t.stop();
            } catch (e) {}
          });
        }
        if (video) {
          video.srcObject = null;
          video.remove();
        }
        respond('', err?.message || 'Failed to capture webcam frame');
      }
    };

    let cancel;
    if (typeof EventsOn === 'function') {
      cancel = EventsOn('request_webcam_frame', handleRequestFrame);
    } else if (window.runtime?.EventsOn) {
      cancel = window.runtime.EventsOn('request_webcam_frame', handleRequestFrame);
    }

    return () => {
      if (typeof cancel === 'function') {
        cancel();
      } else if (typeof EventsOff === 'function') {
        EventsOff('request_webcam_frame');
      } else if (window.runtime?.EventsOff) {
        window.runtime.EventsOff('request_webcam_frame');
      }
    };
  }, []);

  return { isLooking };
}

