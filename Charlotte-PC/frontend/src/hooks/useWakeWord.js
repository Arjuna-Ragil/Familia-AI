import { useState, useEffect, useRef } from 'react';
import { createModel } from 'vosk-browser';

export const useWakeWord = (targetWord = "charlotte", onWakeWord, threshold = 0.5, enabled = true) => {
    const [status, setStatus] = useState("Memuat model Vosk...");
    const [isListening, setIsListening] = useState(false);
    
    const onWakeWordRef = useRef(onWakeWord);
    useEffect(() => {
        onWakeWordRef.current = onWakeWord;
    }, [onWakeWord]);

    const audioContextRef = useRef(null);
    const processorRef = useRef(null);
    const streamRef = useRef(null);
    const recognizerRef = useRef(null);

    const lastTriggerRef = useRef(0);
    const cleanWord = (targetWord || "").trim().toLowerCase().split(/\s+/)[0];

    useEffect(() => {
        if (!enabled || !cleanWord) {
            setStatus("Wake word disabled");
            setIsListening(false);
            return;
        }

        let isCancelled = false;

        const initVosk = async () => {
            try {
                const model = await createModel('/vosk-model.tar.gz');
                if (isCancelled) return;
                
                const grammar = JSON.stringify([cleanWord, "[unk]"]);
                recognizerRef.current = new model.KaldiRecognizer(16000, grammar);
                recognizerRef.current.setWords(true);

                const triggerEvent = () => {
                    const now = Date.now();
                    if (now - lastTriggerRef.current < 3500) {
                        return; // Cooldown active, ignore rapid multi-triggers
                    }
                    lastTriggerRef.current = now;
                    if (onWakeWordRef.current) onWakeWordRef.current();
                };

                recognizerRef.current.on('result', (message) => {
                    const res = message.result;
                    if (res && res.text && res.text.includes(cleanWord)) {
                        if (res.result && Array.isArray(res.result)) {
                            const matchedWords = res.result.filter(w => w.word === cleanWord || cleanWord.includes(w.word));
                            if (matchedWords.length > 0) {
                                const avgConf = matchedWords.reduce((acc, curr) => acc + curr.conf, 0) / matchedWords.length;
                                console.log(`Wake word matched with confidence: ${avgConf.toFixed(2)}`);
                                if (avgConf >= threshold) {
                                    triggerEvent();
                                } else {
                                    console.log(`Wake word rejected due to low confidence (${avgConf.toFixed(2)} < ${threshold})`);
                                }
                            } else {
                                triggerEvent();
                            }
                        } else {
                            triggerEvent();
                        }
                    }
                });
                
                setStatus(`Standby. Say '${cleanWord}'...`);
                setIsListening(true);

                streamRef.current = await navigator.mediaDevices.getUserMedia({ 
                    audio: {
                        echoCancellation: true,
                        autoGainControl: true,
                        noiseSuppression: true,
                    }, 
                    video: false 
                });
                if (isCancelled) {
                    if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
                    return;
                }

                audioContextRef.current = new (window.AudioContext)({ sampleRate: 16000 });
                
                const source = audioContextRef.current.createMediaStreamSource(streamRef.current);
                processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);
                
                source.connect(processorRef.current);
                processorRef.current.connect(audioContextRef.current.destination);

                processorRef.current.onaudioprocess = (event) => {
                    if (!recognizerRef.current) {
                        return; 
                    }

                    try {
                        recognizerRef.current.acceptWaveform(event.inputBuffer);
                    } catch (error) {
                        console.error("Gagal processing Vosk:", error);
                    }
                };
            } catch (error) {
                console.error("Gagal menginisialisasi Vosk:", error);
                setStatus("Error: Gagal memuat AI atau izin mikrofon ditolak.");
                setIsListening(false);
            }
        };

        initVosk();

        return () => {
            isCancelled = true;
            if (processorRef.current) {
                try { processorRef.current.disconnect(); } catch (_) {}
            }
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                try { audioContextRef.current.close(); } catch (_) {}
            }
            if (streamRef.current) {
                try { streamRef.current.getTracks().forEach(track => track.stop()); } catch (_) {}
            }
            if (recognizerRef.current) {
                try { recognizerRef.current.free(); } catch (_) {}
            }
        };
    }, [cleanWord, threshold, enabled]);

    return { status, isListening };
};