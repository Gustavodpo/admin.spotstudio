import { AudioFormat } from "../types";

export const TARGET_SAMPLE_RATE = 24000;
export const TARGET_BIT_DEPTH = 16;

export function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

// FIX: Export this function to allow direct, synchronous creation of a WAV Blob from an AudioBuffer.
export function createWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const numFrames = buffer.length;
  const sampleRate = buffer.sampleRate;
  const bitsPerSample = TARGET_BIT_DEPTH;
  
  const dataSize = numFrames * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  
  const wavBufferSize = 44 + dataSize;
  const wavBuffer = new ArrayBuffer(wavBufferSize);
  const view = new DataView(wavBuffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  
  // fmt sub-chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // Subchunk1Size for PCM
  view.setUint16(20, 1, true); // AudioFormat 1 for PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  
  // data sub-chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Write the PCM data
  const channels = [];
  for (let i = 0; i < numChannels; i++) {
    channels.push(buffer.getChannelData(i));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(offset, intSample, true);
      offset += 2;
    }
  }

  return new Blob([view], { type: 'audio/wav' });
}

export function pcmToAudioBuffer(pcmData: Uint8Array, audioContext: AudioContext): AudioBuffer {
    const pcmDataInt16 = new Int16Array(pcmData.buffer);
    const frameCount = pcmDataInt16.length;
    const numChannels = 1;
    
    const audioBuffer = audioContext.createBuffer(numChannels, frameCount, audioContext.sampleRate);
    const channelData = audioBuffer.getChannelData(0);

    for (let i = 0; i < frameCount; i++) {
        channelData[i] = pcmDataInt16[i] / 32768.0;
    }

    return audioBuffer;
}

export function normalizeAudioBuffer(buffer: AudioBuffer): AudioBuffer {
    const numChannels = buffer.numberOfChannels;
    let peak = 0;

    // Find the absolute peak across all channels
    for (let i = 0; i < numChannels; i++) {
        const channelData = buffer.getChannelData(i);
        for (let j = 0; j < channelData.length; j++) {
            const sample = Math.abs(channelData[j]);
            if (sample > peak) {
                peak = sample;
            }
        }
    }

    if (peak > 0) {
        const targetPeak = 0.95; // Normalize to ~ -0.4dB to avoid clipping
        const gain = targetPeak / peak;

        // Apply gain to all channels
        for (let i = 0; i < numChannels; i++) {
            const channelData = buffer.getChannelData(i);
            for (let j = 0; j < channelData.length; j++) {
                channelData[j] *= gain;
            }
        }
    }

    return buffer;
}

export function applyFadeOut(buffer: AudioBuffer, fadeDurationSeconds: number): AudioBuffer {
    const sampleRate = buffer.sampleRate;
    const numChannels = buffer.numberOfChannels;
    const length = buffer.length;

    const fadeFrames = Math.min(Math.floor(fadeDurationSeconds * sampleRate), length);
    if (fadeFrames <= 0) {
        return buffer;
    }

    for (let c = 0; c < numChannels; c++) {
        const channelData = buffer.getChannelData(c);
        // Apply fade-out
        for (let i = 0; i < fadeFrames; i++) {
            const frameIndex = length - fadeFrames + i;
            // Linear fade-out
            const gain = 1.0 - (i / fadeFrames);
            channelData[frameIndex] *= gain;
        }
    }

    return buffer;
}


export async function createAudioBlob(
    base64Pcm: string,
    format: AudioFormat,
): Promise<Blob> {
    const sampleRate = TARGET_SAMPLE_RATE;
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate });
    const pcmData = decode(base64Pcm);
    const audioBuffer = pcmToAudioBuffer(pcmData, audioContext);
    
    const normalizedBuffer = normalizeAudioBuffer(audioBuffer);

    if (format === 'wav') {
        audioContext.close();
        return createWavBlob(normalizedBuffer);
    }
    
    return new Promise((resolve, reject) => {
        const source = audioContext.createBufferSource();
        source.buffer = normalizedBuffer;

        const destination = audioContext.createMediaStreamDestination();
        source.connect(destination);

        let mimeType: string;
        if (format === 'mp3') {
            if (MediaRecorder.isTypeSupported('audio/mpeg')) {
                mimeType = 'audio/mpeg';
            } else if (MediaRecorder.isTypeSupported('audio/mp3')) {
                mimeType = 'audio/mp3';
            } else {
                return reject(new Error(`Formato MP3 não é suportado pelo navegador.`));
            }
        } else if (format === 'ogg') {
            mimeType = 'audio/ogg;codecs=opus';
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                return reject(new Error(`Formato OGG não é suportado pelo navegador.`));
            }
        } else {
             return reject(new Error(`Formato de áudio desconhecido: ${format}`));
        }

        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(destination.stream, { mimeType });

        recorder.ondataavailable = (e) => chunks.push(e.data);
        
        recorder.onstop = () => {
            const blob = new Blob(chunks, { type: mimeType });
            resolve(blob);
            audioContext.close().catch(console.error);
        };
        
        recorder.onerror = (e) => {
            reject(e);
            audioContext.close().catch(console.error);
        };
        
        source.onended = () => {
            recorder.stop();
        };

        recorder.start();
        source.start();
    });
}

export async function mixAudio(voiceBlob: Blob, trackBlob: Blob, trackVolume: number, trimToVoice: boolean): Promise<Blob> {
    const tempAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    const voiceBuffer = await tempAudioContext.decodeAudioData(await voiceBlob.arrayBuffer());
    const trackBuffer = await tempAudioContext.decodeAudioData(await trackBlob.arrayBuffer());
    
    await tempAudioContext.close();

    const duration = trimToVoice ? voiceBuffer.duration : Math.max(voiceBuffer.duration, trackBuffer.duration);
    const sampleRate = TARGET_SAMPLE_RATE;

    const numberOfChannels = Math.max(voiceBuffer.numberOfChannels, trackBuffer.numberOfChannels);
    
    const offlineContext = new OfflineAudioContext(numberOfChannels, Math.ceil(sampleRate * duration), sampleRate);

    // Voice Source
    const voiceSource = offlineContext.createBufferSource();
    voiceSource.buffer = voiceBuffer;

    // Track Source with Gain
    const trackSource = offlineContext.createBufferSource();
    trackSource.buffer = trackBuffer;
    const trackGainNode = offlineContext.createGain();
    trackGainNode.gain.value = trackVolume;

    trackSource.connect(trackGainNode).connect(offlineContext.destination);
    voiceSource.connect(offlineContext.destination);
    
    voiceSource.start(0);
    trackSource.start(0);

    const mixedBuffer = await offlineContext.startRendering();
    
    const fadedBuffer = applyFadeOut(mixedBuffer, 1.0); // 1-second fade-out for mixed audio
    
    return createWavBlob(fadedBuffer);
}


export function playNotificationSound(): void {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (!audioContext) return;

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Sound parameters
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, audioContext.currentTime); // A5 note

    // Volume envelope for a "ping" sound
    const now = audioContext.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.4, now + 0.05); // Quick attack
    gainNode.gain.exponentialRampToValueAtTime(0.00001, now + 0.3); // Fade out

    oscillator.start(now);
    oscillator.stop(now + 0.3);

    // Clean up the context after the sound is done
    oscillator.onended = () => {
        audioContext.close().catch(console.error);
    };
  } catch (e) {
    console.error("Could not play notification sound:", e);
  }
}

export function playConfirmationSound(): void {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (!audioContext) return;

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Sound parameters for a short "select" sound
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1200, audioContext.currentTime); // Higher pitch

    // Volume envelope for a "blip" sound
    const now = audioContext.currentTime;
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.3, now + 0.02); // Very quick attack
    gainNode.gain.exponentialRampToValueAtTime(0.00001, now + 0.15); // Quick decay

    oscillator.start(now);
    oscillator.stop(now + 0.15);

    // Clean up
    oscillator.onended = () => {
        audioContext.close().catch(console.error);
    };
  } catch (e) {
    console.error("Could not play confirmation sound:", e);
  }
}

export const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onloadend = () => {
      // result is "data:audio/wav;base64,...."
      // we need to remove the prefix
      const base64data = reader.result as string;
      resolve(base64data.split(',')[1]);
    };
    reader.onerror = (error) => reject(error);
  });
};

export function combineAudioBuffers(buffers: AudioBuffer[], context: AudioContext): AudioBuffer {
  if (!buffers || buffers.length === 0) {
    // Return a silent, 1-frame buffer if input is empty
    return context.createBuffer(1, 1, context.sampleRate);
  }

  const numberOfChannels = Math.max(...buffers.map(b => b.numberOfChannels));
  const totalLength = buffers.reduce((acc, b) => acc + b.length, 0);
  const resultBuffer = context.createBuffer(numberOfChannels, totalLength, buffers[0].sampleRate);

  let offset = 0;
  for (const buffer of buffers) {
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      if (channel < resultBuffer.numberOfChannels) {
        resultBuffer.getChannelData(channel).set(buffer.getChannelData(channel), offset);
      }
    }
    offset += buffer.length;
  }
  return resultBuffer;
}