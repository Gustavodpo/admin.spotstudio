import { VoiceConfig, VoicePreset } from '../types';

const PRESET_KEY = 'voice_preset_v1';
const VOICE_PRESETS_KEY = 'spotstudio_voice_presets_v1';


interface Preset {
  single: VoiceConfig;
  dialogue: {
    v1: VoiceConfig;
    v2: VoiceConfig;
  }
}

const DEFAULT_PRESET: Preset = {
    single: { voiceId: 'br-ana-01', gender: 'Feminino', style: 'Conversacional', tone: 'amigável e claro', toneIntensity: 0 },
    dialogue: {
        v1: { voiceId: 'br-bruno-01', gender: 'Masculino', style: 'Noticioso', tone: 'sério e informativo', toneIntensity: 0 },
        v2: { voiceId: 'br-ana-01', gender: 'Feminino', style: 'Emocional', tone: 'calmo e gentil', toneIntensity: 0 }
    }
};

export function savePreset(preset: Preset): void {
  try {
    localStorage.setItem(PRESET_KEY, JSON.stringify(preset));
  } catch (error) {
    console.error("Failed to save preset:", error);
  }
}

export function loadPreset(): Preset {
  try {
    const stored = localStorage.getItem(PRESET_KEY);
    if (!stored) return DEFAULT_PRESET;

    const loadedPreset = JSON.parse(stored);

    // Ensure all keys from default are present for backward compatibility
    const single = { ...DEFAULT_PRESET.single, ...loadedPreset.single };
    const dialogueV1 = { ...DEFAULT_PRESET.dialogue.v1, ...(loadedPreset.dialogue?.v1 || {}) };
    const dialogueV2 = { ...DEFAULT_PRESET.dialogue.v2, ...(loadedPreset.dialogue?.v2 || {}) };

    return {
      single,
      dialogue: { v1: dialogueV1, v2: dialogueV2 }
    };
    
  } catch (error) {
    console.error("Failed to load preset:", error);
    return DEFAULT_PRESET;
  }
}


export function getVoicePresets(): VoicePreset[] {
  try {
    const stored = localStorage.getItem(VOICE_PRESETS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch (error) {
    console.error("Failed to load voice presets:", error);
    return [];
  }
}

export function saveVoicePresets(presets: VoicePreset[]): void {
  try {
    localStorage.setItem(VOICE_PRESETS_KEY, JSON.stringify(presets));
  } catch (error) {
    console.error("Failed to save voice presets:", error);
  }
}