export function decodeBase64ToArrayBuffer(base64Audio) {
  const binaryStr = window.atob(base64Audio);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function playBase64AudioClip(base64Audio, audioCtx) {
  if (!base64Audio || !audioCtx) return null;
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }
  const buffer = await audioCtx.decodeAudioData(decodeBase64ToArrayBuffer(base64Audio));
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  const savedPitch = localStorage.getItem('familia_voice_pitch');
  source.detune.value = savedPitch !== null ? parseInt(savedPitch, 10) : 150;

  const gainNode = audioCtx.createGain();
  const savedVol = localStorage.getItem('familia_voice_vol');
  gainNode.gain.value = savedVol !== null ? parseFloat(savedVol) : 1.0;

  source.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  source.start();
  return source;
}
