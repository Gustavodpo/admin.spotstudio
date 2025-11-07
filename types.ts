export type Gender = "Masculino" | "Feminino" | "Neutro";
export type Style =
  | "Conversacional" | "Sério" | "Emocional" | "Noticioso"
  | "Anunciante Clássico" | "Jovem Dinâmico" | "Institucional"
  | "Storytelling" | "Promoção/Retail" | "Sussurrado" | "Alto Impacto"
  | "Caricato" | "Documentário" | "Infantil" | "Varejo Animado"
  | "Sarcástico" | "Dramático" | "Informativo Técnico"
  | "Urgente" | "Poético" | "Épico" | "Robótico" | "Relaxante" | "Educacional";

export interface VoiceItem {
  id: string;
  name: string;
  description: string;
  gender: Gender;
  styles: Style[];
  language: "pt-BR";
  provider: "gemini";
  apiName: 'Zephyr' | 'Puck' | 'Charon' | 'Kore' | 'Fenrir';
  sampleUrl?: string|null;
}

export interface VoiceConfig {
    voiceId: string;
    style: Style;
    tone: string;
    gender: Gender;
    toneIntensity: number;
}

export interface VoicePreset extends VoiceConfig {
  presetId: string;
  presetName: string;
}

export interface HistoryVoiceConfig extends VoiceConfig {
    voiceName: string;
}

export interface Suggestion {
  mode: "single" | "dialogue";
  voice1: { gender: Gender; style: Style; tone: string; toneIntensity: number; };
  voice2?: { gender: Gender; style: Style; tone: string; toneIntensity: number; };
}

export interface HistoryItem {
  id: string;
  createdAt: string;      // ISO
  script: string;
  mode: "single" | "dialogue";
  voices: Array<HistoryVoiceConfig>;
  soundtrack?: { name: string; volume: number };
  blob?: Blob;
  isFavorite?: boolean;
}

export type Rhythm = 'lento' | 'normal' | 'rápido' | 'varejo_turbo';

export type AudioFormat = 'wav' | 'mp3' | 'ogg';

export interface DurationAdjustmentResult {
  wordCount: number;
  estimatedDuration: number;
  status: 'ok' | 'longo' | 'curto';
  suggestion?: string;
}

export interface CreativeBrief {
  company: string;
  product: string;
  audience: string;
  objective: string;
  differentiator: string;
  cta: string;
  mandatoryInfo: string;
  tone: string;
  duration: number;
}

export interface CreativeVoiceSuggestion {
  papel: 'Locutor 1' | 'Locutor 2' | 'Locutor';
  genero: Gender;
  estilo: Style;
  tom: string;
  intensidade: number;
}

export interface CreativeResult {
  titulo: string;
  roteiro: string;
  vozes: CreativeVoiceSuggestion[];
  trilha: string;
}