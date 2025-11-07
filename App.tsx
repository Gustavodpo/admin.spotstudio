import React, { useState, useEffect, useCallback, useRef } from 'react';
import { HistoryItem, Suggestion, VoiceConfig, VoiceItem, Gender, Style, Rhythm, DurationAdjustmentResult, HistoryVoiceConfig, AudioFormat, CreativeResult, VoicePreset } from './types';
import * as historyUtils from './utils/history';
import * as settingsUtils from './utils/settings';
import { getSuggestions, generateAudioChunk, ajustarDuracaoSpot, generatePreviewAudio } from './services/geminiService';
// FIX: Import createWavBlob to correctly create a blob from the final AudioBuffer.
import { createAudioBlob, playNotificationSound, mixAudio, blobToBase64, playConfirmationSound, decode, pcmToAudioBuffer, combineAudioBuffers, createWavBlob, normalizeAudioBuffer, TARGET_SAMPLE_RATE, applyFadeOut } from './utils/audio';
import { AppUI } from './components/AppUI';
import { TourStep } from './components/Tour';
import { COMPATIBLE_STYLES } from './constants';

const MAX_HISTORY_STATE_ITEMS = 50;
const TOUR_COMPLETED_KEY = 'spotstudio_tour_completed_v1';

const tourSteps: TourStep[] = [
  {
    elementId: 'tour-step-1-script',
    title: '1. O Roteiro',
    content: 'Bem-vindo ao SpotStudio! Comece aqui, digitando ou colando o seu roteiro. Este é o coração da sua produção.',
    position: 'bottom',
  },
  {
    elementId: 'tour-step-2-creative-mode',
    title: '2. Modo Criativo',
    content: "Sem inspiração? Clique em 'Criar com IA' para que nosso assistente gere um roteiro completo a partir de um briefing simples.",
    position: 'bottom',
  },
  {
    elementId: 'tour-step-3-suggest',
    title: '3. Sugestão Inteligente',
    content: 'Com o roteiro pronto, clique aqui. A IA analisará o texto e recomendará as melhores configurações de voz para você.',
    position: 'bottom',
  },
  {
    elementId: 'tour-step-4-voice-config',
    title: '4. Personalize a Voz',
    content: 'Aqui você personaliza a(s) voz(es). Escolha no catálogo, ajuste os detalhes e salve suas configurações favoritas como um preset para usar depois.',
    position: 'top',
  },
  {
    elementId: 'tour-step-5-soundtrack',
    title: '5. Adicione Trilha Sonora',
    content: 'Dê mais vida à sua produção! Adicione uma trilha sonora de fundo e ajuste o volume para a mixagem perfeita com a locução.',
    position: 'top',
  },
  {
    elementId: 'tour-step-6-duration-adjuster',
    title: '6. Ajuste a Duração',
    content: 'Seu roteiro está muito longo ou curto? Clique aqui para que a IA o ajuste automaticamente para a duração desejada.',
    position: 'top',
  },
  {
    elementId: 'tour-step-7-generate',
    title: '7. Gere o Áudio',
    content: 'Tudo pronto? Clique aqui para transformar seu roteiro em um áudio com qualidade de estúdio em segundos.',
    position: 'bottom',
  },
  {
    elementId: 'tour-step-8-result',
    title: '8. Resultado Final',
    content: "Seu áudio aparecerá aqui. Ouça, baixe ou clique em 'Compartilhar' para enviar um link de prévia para outras pessoas.",
    position: 'top',
  },
  {
    elementId: 'tour-step-9-history',
    title: '9. Histórico de Produção',
    content: 'Cada áudio que você gera é salvo automaticamente. Acesse seu histórico para ouvir, reutilizar configurações ou baixar novamente.',
    position: 'top',
  },
];


const progressMap: { [key: string]: number } = {
  'Iniciando geração...': 5,
  'Montando áudio final...': 70,
  'Mixando com trilha sonora...': 80,
  'Preparando áudio final...': 90,
  'Salvando no histórico...': 95,
};

// Helper function to handle Unicode strings for btoa
function unicodeStringToBase64(str: string) {
    return btoa(
        encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => {
            return String.fromCharCode(parseInt(p1, 16));
        })
    );
}

export default function App() {
  const [voices, setVoices] = useState<VoiceItem[]>([]);
  const [script, setScript] = useState<string>(`Locutor(a):
“No mundo da comunicação, tempo é tudo.
E qualidade... é o que faz a diferença.

Com o SpotStudio, você tem uma nova forma de produzir áudio:
rápida, inteligente e profissional.

Aqui, a inteligência artificial entende o seu texto, sugere vozes ideais
e entrega resultados com padrão de estúdio — em poucos segundos.

SpotStudio.
Transforme ideias em som.
E som, em resultado.”`);
  const [mode, setMode] = useState<'single' | 'dialogue'>('single');
  
  const [voice1Config, setVoice1Config] = useState<VoiceConfig>(() => settingsUtils.loadPreset().single);
  const [voice2Config, setVoice2Config] = useState<VoiceConfig>(() => settingsUtils.loadPreset().dialogue.v2);

  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [voicePresets, setVoicePresets] = useState<VoicePreset[]>([]);
  
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [voiceAudioBlob, setVoiceAudioBlob] = useState<Blob | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStage, setLoadingStage] = useState<string>('');
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  
  const [isAdjustingDuration, setIsAdjustingDuration] = useState<boolean>(false);
  const [durationAdjustmentResult, setDurationAdjustmentResult] = useState<DurationAdjustmentResult | null>(null);

  const [outputFormat, setOutputFormat] = useState<AudioFormat>('wav');
  const [supportedFormats, setSupportedFormats] = useState<Record<AudioFormat, boolean>>({ wav: true, mp3: false, ogg: false });

  const [previewState, setPreviewState] = useState<{ loadingId: string | null; playingId: string | null }>({ loadingId: null, playingId: null });
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [highlightedSpeaker, setHighlightedSpeaker] = useState<number | null>(null);
  
  const [catalogState, setCatalogState] = useState<{isOpen: boolean; target: 'v1' | 'v2' | null; gender: Gender}>({ isOpen: false, target: null, gender: 'Feminino' });
  const [areVoicesLoading, setAreVoicesLoading] = useState<boolean>(false);
  const voiceLoaderPromise = useRef<Promise<VoiceItem[]> | null>(null);

  const [isCreativeModeOpen, setIsCreativeModeOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [hasTourBeenSeen, setHasTourBeenSeen] = useState(true);

  const [soundtrack, setSoundtrack] = useState<{ file: File, volume: number, trim: boolean } | null>(null);
  const [isRemixNeeded, setIsRemixNeeded] = useState<boolean>(false);
  const [shareNotification, setShareNotification] = useState<string | null>(null);

  const [pendingResult, setPendingResult] = useState<HistoryItem | null>(null);
  const [audioName, setAudioName] = useState('spot_studio_audio');
  const [isResultSaved, setIsResultSaved] = useState(false);
  
  const [generationController, setGenerationController] = useState<AbortController | null>(null);

  const [lastAnalyzedScript, setLastAnalyzedScript] = useState<string>('');
  const [showAnalysisPrompt, setShowAnalysisPrompt] = useState(false);


  const handleClearResult = () => {
    setAudioBlob(null);
    setVoiceAudioBlob(null);
    setPendingResult(null);
  };
  
  const handleSoundtrackChange = (newSoundtrack: { file: File, volume: number, trim: boolean } | null) => {
      setSoundtrack(newSoundtrack);
      if (voiceAudioBlob) {
          setIsRemixNeeded(true);
      }
      if (!newSoundtrack && voiceAudioBlob) {
          setAudioBlob(voiceAudioBlob);
          setIsRemixNeeded(false);
      }
  };

  const loadVoices = useCallback(async (): Promise<VoiceItem[]> => {
    if (voices.length > 0) {
      return voices;
    }
    if (voiceLoaderPromise.current) {
      return voiceLoaderPromise.current;
    }

    const promise = (async () => {
      setAreVoicesLoading(true);
      try {
        const res = await fetch('/voices.json');
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        const data = await res.json();
        setVoices(data);
        return data;
      } catch (err) {
        console.error("Failed to load voices.json:", err);
        setError("Não foi possível carregar o catálogo de vozes. A funcionalidade pode ser limitada.");
        voiceLoaderPromise.current = null; // Reset on error to allow retry
        return [];
      } finally {
        setAreVoicesLoading(false);
      }
    })();
    voiceLoaderPromise.current = promise;
    return promise;
  }, [voices]);

  useEffect(() => {
    setHistory(historyUtils.getHistory());
    setVoicePresets(settingsUtils.getVoicePresets());

    const tourSeen = localStorage.getItem(TOUR_COMPLETED_KEY) === 'true';
    setHasTourBeenSeen(tourSeen);
    if (!tourSeen) {
        setIsTourOpen(true);
    }

    setSupportedFormats({
      wav: true,
      mp3: MediaRecorder.isTypeSupported('audio/mpeg') || MediaRecorder.isTypeSupported('audio/mp3'),
      ogg: MediaRecorder.isTypeSupported('audio/ogg;codecs=opus'),
    });

    const audio = new Audio();
    previewAudioRef.current = audio;
    
    const onEnded = () => setPreviewState(prev => ({ ...prev, playingId: null }));
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onEnded);

    return () => {
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('pause', onEnded);
        audio.pause();
    };
  }, []);
  
  const scriptChangeTimeout = useRef<number | null>(null);
  useEffect(() => {
    if (scriptChangeTimeout.current) {
        clearTimeout(scriptChangeTimeout.current);
    }
    scriptChangeTimeout.current = window.setTimeout(() => {
        // Only show prompt for non-trivial scripts that have changed
        const isScriptNew = script.trim().length > 50 && script.trim() !== lastAnalyzedScript.trim();
        if (isScriptNew) {
           setShowAnalysisPrompt(true);
        }
    }, 1500);

    return () => {
        if (scriptChangeTimeout.current) {
            clearTimeout(scriptChangeTimeout.current);
        }
    };
  }, [script, lastAnalyzedScript]);

  const handleTourClose = () => {
      setIsTourOpen(false);
      localStorage.setItem(TOUR_COMPLETED_KEY, 'true');
      setHasTourBeenSeen(true);
  };

  const findBestVoice = useCallback((
    gender: Gender,
    style: Style,
    excludeVoiceId: string | null = null,
    customVoiceList?: VoiceItem[]
  ): VoiceItem | undefined => {
    const voiceSource = customVoiceList || voices;
    if (!voiceSource || voiceSource.length === 0) return undefined;

    const availableVoices = voiceSource.filter(v => v.id !== excludeVoiceId);
    if (availableVoices.length === 0) return voiceSource[0]; // Fallback se a exclusão não deixar opções

    const scoredVoices = availableVoices
      .map(voice => {
        let score = 0;
        const genderMatch = voice.gender === gender;
        const styleMatch = voice.styles.includes(style);
        
        const compatibleStylesForRequested = COMPATIBLE_STYLES[style] || [];
        const hasCompatibleStyle = voice.styles.some(s => compatibleStylesForRequested.includes(s));

        if (genderMatch && styleMatch) {
          score = 10; // Prioridade máxima: gênero e estilo exatos
        } else if (styleMatch) {
          score = 5;  // Estilo exato, gênero diferente
        } else if (genderMatch && hasCompatibleStyle) {
          score = 4;  // Gênero exato, estilo compatível
        } else if (genderMatch) {
          score = 2;   // Apenas gênero exato
        } else if (hasCompatibleStyle) {
          score = 1; // Apenas estilo compatível
        }
        
        return { voice, score };
      })
      .sort((a, b) => b.score - a.score);

    if (scoredVoices.length > 0 && scoredVoices[0].score > 0) {
      return scoredVoices[0].voice;
    }
    
    // Fallback para a primeira voz disponível se nenhuma pontuação for feita
    return availableVoices[0];
  }, [voices]);

  const handleOpenCatalog = (target: 'v1' | 'v2', gender: Gender) => {
    loadVoices();
    setCatalogState({ isOpen: true, target, gender });
  };

  const handleSelectFromCatalog = (selection: string | VoicePreset) => {
    if (!catalogState.target) return;

    if (typeof selection === 'string') { // It's a voiceId
        if (catalogState.target === 'v1') {
            setVoice1Config(prev => ({ ...prev, voiceId: selection }));
        } else {
            setVoice2Config(prev => ({ ...prev, voiceId: selection }));
        }
    } else { // It's a VoicePreset object
        const { presetId, presetName, ...config } = selection;
        if (catalogState.target === 'v1') {
            setVoice1Config(config);
        } else {
            setVoice2Config(config);
        }
    }
    setCatalogState({ isOpen: false, target: null, gender: 'Feminino' });
  };

  const handleSaveCurrentVoiceAsPreset = (target: 'v1' | 'v2') => {
    const presetName = prompt("Digite um nome para o seu preset de voz:");
    if (!presetName || !presetName.trim()) return;

    const configToSave = target === 'v1' ? voice1Config : voice2Config;
    
    const newPreset: VoicePreset = {
        ...configToSave,
        presetId: new Date().toISOString() + Math.random(),
        presetName: presetName.trim(),
    };

    const updatedPresets = [...voicePresets, newPreset];
    setVoicePresets(updatedPresets);
    settingsUtils.saveVoicePresets(updatedPresets);
    playConfirmationSound();
  };

  const handleDeletePreset = (presetId: string) => {
    if (confirm("Tem certeza que deseja excluir este preset?")) {
        const updatedPresets = voicePresets.filter(p => p.presetId !== presetId);
        setVoicePresets(updatedPresets);
        settingsUtils.saveVoicePresets(updatedPresets);
    }
  };

  const handleEditPreset = (presetId: string, newName: string) => {
      if (!newName || !newName.trim()) return;
      
      const updatedPresets = voicePresets.map(p => 
          p.presetId === presetId ? { ...p, presetName: newName.trim() } : p
      );
      
      setVoicePresets(updatedPresets);
      settingsUtils.saveVoicePresets(updatedPresets);
  };

  const handleAnalyzeScript = useCallback(async () => {
    if (!script.trim()) {
      setError("O roteiro não pode estar vazio.");
      return;
    }
    setIsLoading(true);
    setLoadingStage('Analisando roteiro...');
    setError(null);
    setSuggestion(null);

    setLastAnalyzedScript(script);
    setShowAnalysisPrompt(false);

    try {
      const loadedVoices = await loadVoices();
      if (loadedVoices.length === 0) {
        setError("O catálogo de vozes não pôde ser carregado. Tente novamente.");
        setIsLoading(false);
        return;
      }
      
      const result = await getSuggestions(script);
      setSuggestion(result);

    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Falha ao obter sugestões da IA.");
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  }, [script, loadVoices]);

  const handleApplySuggestion = useCallback(async () => {
    if (!suggestion) return;

    const loadedVoices = await loadVoices();
    if (loadedVoices.length === 0) {
        setError("O catálogo de vozes não está carregado. Não é possível aplicar a sugestão.");
        return;
    }

    setMode(suggestion.mode);
    
    if (suggestion.voice1) {
      const bestVoice1 = findBestVoice(suggestion.voice1.gender, suggestion.voice1.style, null, loadedVoices);
      if (bestVoice1) {
        setVoice1Config({ 
          voiceId: bestVoice1.id, 
          gender: suggestion.voice1.gender, 
          style: suggestion.voice1.style, 
          tone: suggestion.voice1.tone, 
          toneIntensity: suggestion.voice1.toneIntensity ?? 0,
        });
      
        if (suggestion.mode === 'dialogue' && suggestion.voice2) {
            const bestVoice2 = findBestVoice(suggestion.voice2.gender, suggestion.voice2.style, bestVoice1.id, loadedVoices);
            if (bestVoice2) {
                setVoice2Config({ 
                  voiceId: bestVoice2.id, 
                  gender: suggestion.voice2.gender, 
                  style: suggestion.voice2.style, 
                  tone: suggestion.voice2.tone, 
                  toneIntensity: suggestion.voice2.toneIntensity ?? 0,
                });
            }
        }
      }
    }
    playConfirmationSound();
  }, [suggestion, findBestVoice, loadVoices]);

  const handleGenerate = useCallback(async () => {
    const initialStage = 'Iniciando geração...';
    setIsLoading(true);
    setLoadingStage(initialStage);
    setProgress(progressMap[initialStage]);
    setError(null);
    setAudioBlob(null);
    setVoiceAudioBlob(null);
    setPendingResult(null);
    setHighlightedSpeaker(null); // Clear highlight on new generation

    const controller = new AbortController();
    setGenerationController(controller);

    const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: TARGET_SAMPLE_RATE });
    
    try {
        const loadedVoices = await loadVoices();
        if (loadedVoices.length === 0) {
          throw new Error("O catálogo de vozes não pôde ser carregado. Tente novamente.");
        }
        const voice1 = loadedVoices.find(v => v.id === voice1Config.voiceId);
        const voice2 = loadedVoices.find(v => v.id === voice2Config.voiceId);
        if (!voice1 || (mode === 'dialogue' && !voice2)) {
            throw new Error("Voz(es) selecionada(s) não foi(foram) encontrada(s) no catálogo.");
        }

        const generatedBuffers: AudioBuffer[] = [];

        let chunks: string[];
        if (mode === 'single') {
            const trimmedScript = script.trim().replace(/^(Locutor|Locutora|Locutor\(a\)):/i, '').trim();
            chunks = trimmedScript.split(/\n\s*\n+/).map(s => s.trim()).filter(Boolean);
            if (chunks.length === 1 && chunks[0].includes('\n')) {
                 chunks = chunks[0].split('\n').map(s => s.trim()).filter(Boolean);
            }
        } else { // 'dialogue' mode
            chunks = script.trim().split('\n').filter(Boolean);
        }

        if (chunks.length === 0) throw new Error("O roteiro está vazio ou é inválido para geração.");
        
        setLoadingStage('Gerando áudio...');

        const speakerMap = new Map<string, { config: VoiceConfig, voice: VoiceItem }>();
        const uniqueSpeakerTagsFound: string[] = [];
        
        // Determine if the script has *any* explicit speaker tags (e.g., "Locutor 1:")
        const hasAnyExplicitTag = mode === 'dialogue' && chunks.some(chunk => /^([^:]+):/.test(chunk));

        let lastSpokenConfig: VoiceConfig | null = null; // Tracks the config actually used for the previous chunk
        let lastSpokenVoice: VoiceItem | null = null; // Tracks the voice actually used for the previous chunk

        for (let i = 0; i < chunks.length; i++) {
            if (controller.signal.aborted) throw new DOMException('Geração cancelada', 'AbortError');
            
            const progressPercentage = Math.round(((i + 1) / chunks.length) * 60);
            setProgress(progressPercentage);

            let chunk = chunks[i];
            let currentConfig: VoiceConfig;
            let currentVoice: VoiceItem;
            let speakerId: number; // 1 for voice1, 2 for voice2
            
            if (mode === 'dialogue') {
                const match = chunk.match(/^([^:]+):/);
                if (match) { // Explicitly tagged line
                    const speakerIdentifier = match[1].trim();
                    if (!speakerMap.has(speakerIdentifier)) {
                        // Assign voice configs to the first two unique speaker identifiers
                        if (uniqueSpeakerTagsFound.length === 0) {
                            speakerMap.set(speakerIdentifier, { config: voice1Config, voice: voice1 });
                        } else if (uniqueSpeakerTagsFound.length === 1) {
                            speakerMap.set(speakerIdentifier, { config: voice2Config, voice: voice2 });
                        } else { // More than 2 unique speakers, alternate between V1 and V2
                            const assignedVoiceIdx = uniqueSpeakerTagsFound.length % 2;
                            speakerMap.set(speakerIdentifier, { 
                                config: (assignedVoiceIdx === 0) ? voice1Config : voice2Config,
                                voice: (assignedVoiceIdx === 0) ? voice1 : voice2
                            });
                        }
                        uniqueSpeakerTagsFound.push(speakerIdentifier);
                    }
                    const speakerData = speakerMap.get(speakerIdentifier)!;
                    currentConfig = speakerData.config;
                    currentVoice = speakerData.voice;
                    speakerId = (currentConfig === voice1Config) ? 1 : 2;
                    chunk = chunk.substring(match[0].length).trim();
                    
                } else { // Untagged line in dialogue mode
                    if (hasAnyExplicitTag) {
                        // If the script overall has tags, and this line is untagged:
                        // Force alternation based on the last spoken voice.
                        // This ensures both voices are used even if tags are omitted.
                        if (lastSpokenConfig === voice1Config) {
                            currentConfig = voice2Config;
                            currentVoice = voice2;
                        } else if (lastSpokenConfig === voice2Config) {
                            currentConfig = voice1Config;
                            currentVoice = voice1;
                        } else {
                            // Default for the very first untagged chunk if no speaker has spoken yet
                            // This ensures a starting point for alternation if the script begins with an untagged line but has tags later
                            currentConfig = voice1Config;
                            currentVoice = voice1;
                        }
                    } else {
                        // No explicit tags at all in the dialogue script, strictly alternate speakers
                        currentConfig = (i % 2 === 0) ? voice1Config : voice2Config;
                        currentVoice = (i % 2 === 0) ? voice1 : voice2;
                    }
                    speakerId = (currentConfig === voice1Config) ? 1 : 2;
                }
            } else { // 'single' mode
                currentConfig = voice1Config;
                currentVoice = voice1;
                speakerId = 1;
            }

            if (!chunk.trim()) {
                continue;
            }
            
            // Update last spoken config/voice *after* assigning for this chunk
            lastSpokenConfig = currentConfig;
            lastSpokenVoice = currentVoice;

            setHighlightedSpeaker(speakerId); // Highlight speaker panel during generation
            const base64Audio = await generateAudioChunk(chunk, currentConfig, currentVoice);
            if (controller.signal.aborted) throw new DOMException('Geração cancelada', 'AbortError');
            
            const pcmData = decode(base64Audio);
            const audioBuffer = pcmToAudioBuffer(pcmData, outputAudioContext);
            generatedBuffers.push(audioBuffer);
        }
        
        if (controller.signal.aborted) throw new DOMException('Geração cancelada', 'AbortError');

        setHighlightedSpeaker(null); // Clear highlight after all chunks are generated
        setLoadingStage('Montando áudio final...');
        setProgress(70);
        const combinedBuffer = combineAudioBuffers(generatedBuffers, outputAudioContext);
        const normalizedBuffer = normalizeAudioBuffer(combinedBuffer);
        
        // Create the "dry" voice blob (unfaded) for potential remixing
        const voiceBlob = createWavBlob(normalizedBuffer);
        setVoiceAudioBlob(voiceBlob);
        setIsRemixNeeded(false);

        let finalAudioBlob: Blob;
        
        if (soundtrack) {
            setLoadingStage('Mixando com trilha sonora...');
            setProgress(progressMap['Mixando com trilha sonora...']);
            // mixAudio will apply the fade out internally
            finalAudioBlob = await mixAudio(voiceBlob, soundtrack.file, soundtrack.volume, soundtrack.trim);
        } else {
            // No soundtrack, so we apply fade out to the voice-only track.
            // Create a copy of the buffer to avoid modifying the original used by voiceBlob.
            const bufferToFade = outputAudioContext.createBuffer(
                normalizedBuffer.numberOfChannels,
                normalizedBuffer.length,
                normalizedBuffer.sampleRate
            );
            for (let i = 0; i < normalizedBuffer.numberOfChannels; i++) {
                bufferToFade.copyToChannel(normalizedBuffer.getChannelData(i), i);
            }
            const fadedBuffer = applyFadeOut(bufferToFade, 0.5); // 0.5-second fade
            finalAudioBlob = createWavBlob(fadedBuffer);
        }
        
        setAudioBlob(finalAudioBlob);
        
        setLoadingStage('Salvando no histórico...');
        setProgress(progressMap['Salvando no histórico...']);
        const configs = mode === 'single' ? [voice1Config] : [voice1Config, voice2Config];
        const configsWithNames: HistoryVoiceConfig[] = configs.map(config => {
            const voice = loadedVoices.find(v => v.id === config.voiceId);
            return { ...config, voiceName: voice ? voice.name : 'Desconhecido' };
        });
        
        const soundtrackMeta = soundtrack ? { name: soundtrack.file.name, volume: soundtrack.volume } : undefined;

        const newHistoryItem = historyUtils.addHistoryItem({ 
            script, 
            mode, 
            voices: configsWithNames, 
            blob: finalAudioBlob,
            soundtrack: soundtrackMeta
        });
        setHistory(prev => [newHistoryItem, ...prev].slice(0, MAX_HISTORY_STATE_ITEMS));
        setPendingResult(newHistoryItem);
        setAudioName(script.substring(0, 30).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase() || 'spot_audio');
        setIsResultSaved(false);
        
        setProgress(100);
        setLoadingStage('Concluído!');

        setTimeout(() => {
            setIsLoading(false);
            setLoadingStage('');
            setProgress(0);
        }, 700);

    } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
             console.log("Geração cancelada pelo usuário.");
             setError("Geração cancelada.");
        } else {
             console.error(err);
             setError(err instanceof Error ? err.message : "Falha ao gerar o áudio.");
        }
        setIsLoading(false);
        setLoadingStage('');
        setProgress(0);
        setHighlightedSpeaker(null); // Clear highlight on error
    } finally {
        setGenerationController(null);
        if (outputAudioContext.state !== 'closed') {
           outputAudioContext.close();
        }
    }
}, [script, mode, voice1Config, voice2Config, outputFormat, soundtrack, loadVoices]);

  const handleCancelGeneration = () => {
    generationController?.abort();
    setIsLoading(false);
    setLoadingStage('');
    setProgress(0);
    setError("Geração cancelada.");
    setHighlightedSpeaker(null); // Clear highlight on cancel
  };

  const handleRemix = useCallback(async () => {
    if (!voiceAudioBlob || !soundtrack) return;

    setIsLoading(true);
    setLoadingStage('Atualizando mixagem...');
    setProgress(50);
    setError(null);

    try {
        const mixedBlob = await mixAudio(voiceAudioBlob, soundtrack.file, soundtrack.volume, soundtrack.trim);

        if (outputFormat !== 'wav') {
            setOutputFormat('wav');
        }
        setAudioBlob(mixedBlob);
        setIsRemixNeeded(false);

        setProgress(100);
        setLoadingStage('Concluído!');

        setTimeout(() => {
            setIsLoading(false);
            setLoadingStage('');
            setProgress(0);
        }, 700);

    } catch (err) {
        console.error("Remix failed:", err);
        setError(err instanceof Error ? err.message : "Falha ao aplicar a mixagem.");
        setIsLoading(false);
        setLoadingStage('');
        setProgress(0);
    }
  }, [voiceAudioBlob, soundtrack, outputFormat]);
  
  const handleAdjustDuration = useCallback(async (duration: number, rhythm: Rhythm) => {
    if (!script.trim()) {
        setError("O roteiro não pode estar vazio para o ajuste de duração.");
        return;
    }
    setIsAdjustingDuration(true);
    setError(null);
    setDurationAdjustmentResult(null);

    try {
        const result = await ajustarDuracaoSpot(script, duration, rhythm);
        setDurationAdjustmentResult(result);
    } catch (err) {
        console.error("Duration adjustment failed:", err);
        setError(err instanceof Error ? err.message : "Falha ao ajustar a duração do roteiro.");
    } finally {
        setIsAdjustingDuration(false);
    }
  }, [script]);
  
  const handleShare = useCallback(async (item: HistoryItem) => {
      if (!item.blob) {
          setError("Áudio não disponível para compartilhamento.");
          return;
      }
      try {
          const audioBase64 = await blobToBase64(item.blob);
          const payload = {
              script: item.script,
              voices: item.voices,
              mode: item.mode,
              soundtrack: item.soundtrack,
              audioBase64: audioBase64,
              format: 'wav' // Assuming WAV for now
          };

          const jsonString = JSON.stringify(payload);
          const compressed = unicodeStringToBase64(jsonString);

          const url = new URL('share.html', window.location.origin);
          url.hash = compressed;

          await navigator.clipboard.writeText(url.toString());
          setShareNotification('Link copiado para a área de transferência!');
          setTimeout(() => setShareNotification(null), 3000);

      } catch (err) {
          console.error("Failed to create share link", err);
          setError("Não foi possível criar o link de compartilhamento.");
      }
  }, []);

  const handleAcceptSuggestion = (newScript: string) => {
      setScript(newScript);
      setDurationAdjustmentResult(null); 
  };

  const handleSavePreset = useCallback(() => {
      settingsUtils.savePreset({
          single: { ...voice1Config },
          dialogue: { v1: { ...voice1Config }, v2: { ...voice2Config }}
      });
  }, [voice1Config, voice2Config]);

  const handleLoadPreset = useCallback(() => {
      const preset = settingsUtils.loadPreset();
      setVoice1Config(mode === 'single' ? preset.single : preset.dialogue.v1);
      setVoice2Config(preset.dialogue.v2);
  }, [mode]);

  const handleClearHistory = () => {
    historyUtils.clearHistory();
    setHistory([]);
  };

  const handleSwapVoices = useCallback(() => {
    const temp = voice1Config;
    setVoice1Config(voice2Config);
    setVoice2Config(temp);
  }, [voice1Config, voice2Config]);
  
  const handleToggleFavorite = (id: string) => {
    const updatedHistory = historyUtils.toggleFavoriteStatus(id);
    setHistory(updatedHistory);
  };

  const loadFromHistory = (item: HistoryItem) => {
    setScript(item.script);
    setMode(item.mode);
    setAudioBlob(item.blob || null);
    setVoiceAudioBlob(item.blob || null); // Assume history blob is the voice for re-mixing purposes
    setPendingResult(item);
    setAudioName(item.script.substring(0, 30).replace(/[^a-zA-Z0-9]/g, '_').toLowerCase() || 'spot_audio');
    setIsResultSaved(true);

    const defaultVoiceConfig = { toneIntensity: 0 };
    
    if(item.mode === 'single' && item.voices[0]) {
        setVoice1Config({ ...defaultVoiceConfig, ...item.voices[0] });
    } else if (item.mode === 'dialogue' && item.voices[0] && item.voices[1]) {
        setVoice1Config({ ...defaultVoiceConfig, ...item.voices[0] });
        setVoice2Config({ ...defaultVoiceConfig, ...item.voices[1] });
    }
  };

  const handlePreviewVoice = useCallback(async (target: 'v1' | 'v2') => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    
    if (previewState.loadingId) return;

    if (previewState.playingId === target) {
        audio.pause();
        return;
    }

    if (previewState.playingId) {
        audio.pause();
    }

    const config = target === 'v1' ? voice1Config : voice2Config;
    
    const loadedVoices = await loadVoices();
    if (loadedVoices.length === 0) {
        setError("O catálogo de vozes não pôde ser carregado. Tente novamente.");
        return;
    }

    const voice = loadedVoices.find(v => v.id === config.voiceId);

    if (!voice) {
        setError("Voz selecionada não encontrada para a prévia.");
        return;
    }

    setPreviewState({ loadingId: target, playingId: null });
    setError(null);
    
    try {
        const base64Audio = await generatePreviewAudio(config, voice);
        const audioBlob = await createAudioBlob(base64Audio, 'wav');
        
        if (audio.src && audio.src.startsWith('blob:')) {
            URL.revokeObjectURL(audio.src);
        }

        audio.src = URL.createObjectURL(audioBlob);
        await audio.play();
        setPreviewState({ loadingId: null, playingId: target });
    } catch (err) {
        console.error("Falha ao gerar prévia:", err);
        setError(err instanceof Error ? err.message : "Não foi possível gerar a prévia da voz.");
        setPreviewState({ loadingId: null, playingId: null });
    }
  }, [loadVoices, voice1Config, voice2Config, previewState.loadingId, previewState.playingId]);

  const handleApplyCreativeResult = useCallback(async (result: CreativeResult) => {
    const loadedVoices = await loadVoices();
    if (loadedVoices.length === 0) {
      setError("Não foi possível carregar o catálogo de vozes para aplicar o resultado criativo.");
      return;
    }
    
    setScript(result.roteiro);
    
    const isDialogue = result.vozes.length > 1;
    setMode(isDialogue ? 'dialogue' : 'single');

    const voice1Suggestion = result.vozes[0];
    if (voice1Suggestion) {
        const bestVoice1 = findBestVoice(voice1Suggestion.genero, voice1Suggestion.estilo, null, loadedVoices);
        if (bestVoice1) {
            setVoice1Config({
                voiceId: bestVoice1.id,
                gender: voice1Suggestion.genero,
                style: voice1Suggestion.estilo,
                tone: voice1Suggestion.tom,
                toneIntensity: voice1Suggestion.intensidade,
            });
        
            if (isDialogue) {
                const voice2Suggestion = result.vozes[1];
                if (voice2Suggestion) {
                    const bestVoice2 = findBestVoice(voice2Suggestion.genero, voice2Suggestion.estilo, bestVoice1.id, loadedVoices);
                    if (bestVoice2) {
                        setVoice2Config({
                            voiceId: bestVoice2.id,
                            gender: voice2Suggestion.genero,
                            style: voice2Suggestion.estilo,
                            tone: voice2Suggestion.tom,
                            toneIntensity: voice2Suggestion.intensidade,
                        });
                    }
                }
            }
        }
    }
    
    setIsCreativeModeOpen(false);
  }, [findBestVoice, loadVoices]);

  // FIX: Add a handler for saving the result, which is expected by AppUI.
  const handleSaveResult = () => setIsResultSaved(true);

  return (
    <AppUI
      script={script}
      setScript={setScript}
      mode={mode}
      setMode={setMode}
      voice1Config={voice1Config}
      setVoice1Config={setVoice1Config}
      voice2Config={voice2Config}
      setVoice2Config={setVoice2Config}
      voices={voices}
      suggestion={suggestion}
      history={history}
      audioBlob={audioBlob}
      isLoading={isLoading}
      areVoicesLoading={areVoicesLoading}
      loadingStage={loadingStage}
      progress={progress}
      error={error}
      onAnalyzeScript={handleAnalyzeScript}
      onApplySuggestion={handleApplySuggestion}
      onGenerate={handleGenerate}
      onSavePreset={handleSavePreset}
      onLoadPreset={handleLoadPreset}
      onClearHistory={handleClearHistory}
      onLoadFromHistory={loadFromHistory}
      onSwapVoices={handleSwapVoices}
      onToggleFavorite={handleToggleFavorite}
      isAdjustingDuration={isAdjustingDuration}
      durationAdjustmentResult={durationAdjustmentResult}
      onAdjustDuration={handleAdjustDuration}
      onAcceptSuggestion={handleAcceptSuggestion}
      outputFormat={outputFormat}
      setOutputFormat={setOutputFormat}
      supportedFormats={supportedFormats}
      previewState={previewState}
      onPreviewVoice={handlePreviewVoice}
      highlightedSpeaker={highlightedSpeaker}
      onHighlightSpeaker={setHighlightedSpeaker}
      catalogState={catalogState}
      setCatalogState={setCatalogState}
      onOpenCatalog={handleOpenCatalog}
      onSelectFromCatalog={handleSelectFromCatalog}
      isCreativeModeOpen={isCreativeModeOpen}
      onOpenCreativeMode={() => setIsCreativeModeOpen(true)}
      onCloseCreativeMode={() => setIsCreativeModeOpen(false)}
      onApplyCreativeResult={handleApplyCreativeResult}
      voicePresets={voicePresets}
      onSaveCurrentVoiceAsPreset={handleSaveCurrentVoiceAsPreset}
      onDeletePreset={handleDeletePreset}
      onEditPreset={handleEditPreset}
      isTourOpen={isTourOpen}
      tourSteps={tourSteps}
      onTourClose={handleTourClose}
      onTourStart={() => setIsTourOpen(true)}
      hasTourBeenSeen={hasTourBeenSeen}
      soundtrack={soundtrack}
      setSoundtrack={handleSoundtrackChange}
      onShare={handleShare}
      shareNotification={shareNotification}
      // FIX: Pass the correct handler for onRemix.
      onRemix={handleRemix}
      isRemixNeeded={isRemixNeeded}
      hasGeneratedVoice={!!voiceAudioBlob}
      pendingResult={pendingResult}
      audioName={audioName}
      setAudioName={setAudioName}
      onSaveResult={handleSaveResult}
      isResultSaved={isResultSaved}
      onClearResult={handleClearResult}
      onCancelGeneration={handleCancelGeneration}
      showAnalysisPrompt={showAnalysisPrompt}
    />
  );
}