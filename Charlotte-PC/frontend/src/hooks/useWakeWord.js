import { useState, useEffect, useRef } from 'react';
import { createModel } from 'vosk-browser';

export const useWakeWord = (targetWord = "charlotte", onWakeWord, threshold = 0.5) => {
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

    useEffect(() => {
        const initVosk = async () => {
            try {
                const model = await createModel('/vosk-model.tar.gz');
                
                const grammar = `["${targetWord}", "[unk]"]`;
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
                    if (res && res.text && res.text.includes(targetWord)) {
                        if (res.result && Array.isArray(res.result)) {
                            const matchedWords = res.result.filter(w => w.word === targetWord || targetWord.includes(w.word));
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
                
                setStatus(`Standby. Katakan '${targetWord}'...`);
                setIsListening(true);

                streamRef.current = await navigator.mediaDevices.getUserMedia({ 
                    audio: {
                        echoCancellation: true,
                        autoGainControl: true,
                        noiseSuppression: true,
                    }, 
                    video: false 
                });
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
            if (processorRef.current) processorRef.current.disconnect();
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') audioContextRef.current.close();
            if (streamRef.current) streamRef.current.getTracks().forEach(track => track.stop());
            if (recognizerRef.current) recognizerRef.current.free();
        };
    }, [targetWord]);

    return { status, isListening };
};