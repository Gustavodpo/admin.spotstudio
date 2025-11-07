
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { HistoryItem, Suggestion, VoiceConfig, VoiceItem, Style, Gender, Rhythm, DurationAdjustmentResult, AudioFormat, CreativeResult, VoicePreset } from '../types';
import { STYLES, STYLE_DESCRIPTIONS } from '../constants';
import { DownloadIcon, HistoryIcon, LightbulbIcon, PauseIcon, PlayIcon, ResetIcon, RestartIcon, SaveIcon, SpinnerIcon, TrashIcon, UserIcon, UsersIcon, CheckIcon, SwapIcon, ChevronDownIcon, StarIcon, StarOutlineIcon, MicrophoneIcon, SparklesIcon, QuestionMarkCircleIcon, ShareIcon, MusicNoteIcon, XCircleIcon, EditIcon, PulsatingWaveIcon, LogoIcon } from './Icons';
import { generateSampleAudio } from '../services/geminiService';
import { createAudioBlob, playConfirmationSound } from '../utils/audio';
import { MAX_HISTORY_ITEMS } from '../utils/history';
import { CreativeModeModal } from './CreativeModeModal';
import { Tour, TourStep } from './Tour';

// --- Sub-Components ---

const ScriptDisplay = ({ script }: { script: string }) => {
    const lines = useMemo(() => script.split('\n'), [script]);

    return (
        <div className="w-full h-48 bg-slate-900 border border-slate-700 rounded-md p-3 text-white overflow-y-auto font-mono text-sm">
            {lines.map((line, index) => (
                <p 
                    key={index}
                    className="px-1 rounded"
                >
                    {line || <br />} {/* Render a break for empty lines to preserve spacing */}
                </p>
            ))}
        </div>
    );
};


const WaveformPlayer = ({ audioBlob }: { audioBlob: Blob | null }) => {
    // FIX: Initialize useRef with null.
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const waveformDataRef = useRef<Float32Array | undefined>(undefined);

    const draw = (progress = 0, waveformData?: Float32Array) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
        }
        
        const ctx = canvas.getContext('2d');
        if (!ctx || !waveformData) return;
        
        ctx.scale(dpr, dpr);
        const width = canvas.width / dpr;
        const height = canvas.height / dpr;
        const data = waveformData;
        const step = Math.ceil(data.length / width);
        const amp = height / 2;

        ctx.clearRect(0, 0, width, height);
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        
        const progressX = width * progress;

        const drawWaveform = (strokeStyle: string | CanvasGradient) => {
            ctx.strokeStyle = strokeStyle;
            ctx.beginPath();
            for (let i = 0; i < width; i++) {
                let min = 1.0;
                let max = -1.0;
                for (let j = 0; j < step; j++) {
                    const datum = data[(i * step) + j];
                    if (datum < min) min = datum;
                    if (datum > max) max = datum;
                }
                ctx.moveTo(i, (1 + min) * amp);
                ctx.lineTo(i, (1 + max) * amp);
            }
            ctx.stroke();
        };

        drawWaveform('#475569'); 

        if (progress > 0) {
            const gradient = ctx.createLinearGradient(0, 0, 0, height);
            gradient.addColorStop(0, '#67e8f9');
            gradient.addColorStop(1, '#06b6d4');
            
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, progressX, height);
            ctx.clip();
            drawWaveform(gradient);
            ctx.restore();
        }
    };
    
    useEffect(() => {
        if (!audioBlob) return;
        
        const audio = new Audio();
        audio.src = URL.createObjectURL(audioBlob);
        audioRef.current = audio;

        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

        audioBlob.arrayBuffer().then(buffer => audioContext.decodeAudioData(buffer)).then(decodedData => {
            waveformDataRef.current = decodedData.getChannelData(0);
            draw(0, waveformDataRef.current);
        });

        const updateProgress = () => {
            if (audio.duration > 0) {
                const progress = audio.currentTime / audio.duration;
                setCurrentTime(audio.currentTime);
                draw(progress, waveformDataRef.current);
            }
            animationFrameRef.current = requestAnimationFrame(updateProgress);
        };
        
        const onPlay = () => {
            setIsPlaying(true);
            animationFrameRef.current = requestAnimationFrame(updateProgress);
        };
        const onPause = () => {
            setIsPlaying(false);
            if(animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        };
        const onEnded = () => {
            onPause();
            audio.currentTime = 0;
            draw(0, waveformDataRef.current);
        };
        const onLoadedMetadata = () => {
            setDuration(audio.duration);
        };

        audio.addEventListener('play', onPlay);
        audio.addEventListener('pause', onPause);
        audio.addEventListener('ended', onEnded);
        audio.addEventListener('loadedmetadata', onLoadedMetadata);

        return () => {
            audio.removeEventListener('play', onPlay);
            audio.removeEventListener('pause', onPause);
            audio.removeEventListener('ended', onEnded);
            audio.removeEventListener('loadedmetadata', onLoadedMetadata);
            if(animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
            URL.revokeObjectURL(audio.src);
        };
    }, [audioBlob]);


    const handlePlayPause = () => {
        playConfirmationSound();
        const audio = audioRef.current;
        if (!audio) return;
        
        if (isPlaying) {
            audio.pause();
        } else {
            audio.play().catch(console.error);
        }
    };

    const handleRestart = () => {
        playConfirmationSound();
        const audio = audioRef.current;
        if (!audio) return;
        audio.pause();
        audio.currentTime = 0;
        setCurrentTime(0);
        draw(0, waveformDataRef.current);
    };
    
    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    if (!audioBlob) return null;

    return (
        <div className="bg-slate-900/50 p-3 rounded-lg">
            <canvas ref={canvasRef} className="w-full h-24" />
            <div className="flex items-center justify-between mt-2">
                <div className="flex items-center gap-2">
                    <button onClick={handlePlayPause} className="text-cyan-400 hover:text-cyan-300 transition-colors">
                        {isPlaying ? <PauseIcon className="w-6 h-6"/> : <PlayIcon className="w-6 h-6"/>}
                    </button>
                    <button onClick={handleRestart} className="text-slate-400 hover:text-cyan-300 transition-colors" title="Reiniciar">
                        <RestartIcon className="w-6 h-6" />
                    </button>
                </div>
                <div className="text-sm font-mono text-slate-400">
                    {formatTime(currentTime)} / {formatTime(duration)}
                </div>
            </div>
        </div>
    );
};

const Tooltip = ({ text, children }: { text: string; children: React.ReactNode }) => {
    return (
        <div className="relative group flex items-center">
            {children}
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-xs bg-slate-900 text-slate-300 text-xs rounded-md p-2 shadow-lg z-10 border border-slate-700 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                {text}
            </div>
        </div>
    );
};


const GlobalModalStyles = () => (
    <style>{`
        .horizontal-scrollbar::-webkit-scrollbar {
            height: 4px;
        }
        .horizontal-scrollbar::-webkit-scrollbar-track {
            background: #1e293b; /* slate-800 */
        }
        .horizontal-scrollbar::-webkit-scrollbar-thumb {
            background: #475569; /* slate-600 */
            border-radius: 4px;
        }
        .horizontal-scrollbar::-webkit-scrollbar-thumb:hover {
            background: #64748b; /* slate-500 */
        }
        @keyframes pulse-shadow {
          0% {
            box-shadow: 0 0 0 0 rgba(34, 211, 238, 0.4); /* cyan-400 */
          }
          70% {
            box-shadow: 0 0 0 10px rgba(34, 211, 238, 0);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(34, 211, 238, 0);
          }
        }
        .animate-pulse-glow {
          animation: pulse-shadow 2s infinite cubic-bezier(0.66, 0, 0, 1);
        }
    `}</style>
);


const VoiceCatalogModal = ({ isOpen, onClose, voices, presets, onSelect, onDeletePreset, onEditPreset, genderFilter, selectedVoiceId, isLoading }) => {
    const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
    const [loadingVoiceId, setLoadingVoiceId] = useState<string | null>(null);
    const [selectedStyles, setSelectedStyles] = useState<Style[]>([]);
    const [confirmingVoiceId, setConfirmingVoiceId] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [isAnimating, setIsAnimating] = useState(false);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const sampleCacheRef = useRef<Record<string, string>>({});
    const [editingPreset, setEditingPreset] = useState<{ id: string; name: string } | null>(null);


    const handleStartEdit = (preset: VoicePreset) => {
        setEditingPreset({ id: preset.presetId, name: preset.presetName });
    };

    const handleSaveEdit = () => {
        if (editingPreset && editingPreset.name.trim()) {
            onEditPreset(editingPreset.id, editingPreset.name.trim());
        }
        setEditingPreset(null);
    };

    const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSaveEdit();
        } else if (e.key === 'Escape') {
            setEditingPreset(null);
        }
    };

    useEffect(() => {
        const audio = new Audio();
        audioRef.current = audio;

        const handlePlaying = () => {
            const currentVoiceId = audio.dataset.voiceId;
            if (currentVoiceId) {
                setPlayingVoiceId(currentVoiceId);
                setLoadingVoiceId(null);
            }
        };

        const handlePauseOrEnd = () => {
            setPlayingVoiceId(null);
        };

        const handleError = () => {
            console.error("Error playing audio source:", audio.src);
            setPlayingVoiceId(null);
            setLoadingVoiceId(null);
        };

        audio.addEventListener('playing', handlePlaying);
        audio.addEventListener('pause', handlePauseOrEnd);
        audio.addEventListener('ended', handlePauseOrEnd);
        audio.addEventListener('error', handleError);

        return () => {
            audio.removeEventListener('playing', handlePlaying);
            audio.removeEventListener('pause', handlePauseOrEnd);
            audio.removeEventListener('ended', handlePauseOrEnd);
            audio.removeEventListener('error', handleError);
            audio.pause();
            
            Object.values(sampleCacheRef.current).forEach(url => URL.revokeObjectURL(url as string));
            sampleCacheRef.current = {};
        };
    }, []);

    const handlePlayToggle = async (voice: VoiceItem) => {
        const audio = audioRef.current;
        if (!audio) return;

        if (loadingVoiceId === voice.id) return;
        if (playingVoiceId === voice.id) {
            audio.pause();
            return;
        }
        
        if (playingVoiceId) {
            audio.pause();
        }

        setLoadingVoiceId(voice.id);
        setPlayingVoiceId(null);
        audio.dataset.voiceId = voice.id;

        try {
            let audioUrl = sampleCacheRef.current[voice.id];
            if (!audioUrl) {
                const base64Audio = await generateSampleAudio(voice);
                const wavBlob = await createAudioBlob(base64Audio, 'wav');
                audioUrl = URL.createObjectURL(wavBlob);
                sampleCacheRef.current[voice.id] = audioUrl;
            }
            
            audio.src = audioUrl;
            await audio.play();
        } catch (err) {
            console.error(`Failed to play sample for ${voice.name}:`, err);
            setLoadingVoiceId(null);
        }
    };

    const handleConfirmAndSelect = (item: VoiceItem | VoicePreset) => {
        if (confirmingVoiceId) return;

        const audio = audioRef.current;
        if (audio && !audio.paused) audio.pause();
        
        playConfirmationSound();
        
        const itemId = 'presetId' in item ? item.presetId : item.id;
        const selectionPayload = 'presetId' in item ? item : item.id;

        setConfirmingVoiceId(itemId);
        setTimeout(() => {
            onSelect(selectionPayload);
        }, 800);
    };
    
    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => setIsAnimating(true), 100);
            return () => clearTimeout(timer);
        } else {
            if (audioRef.current) {
                audioRef.current.pause();
                audioRef.current.removeAttribute('src');
                audioRef.current.load();
            }
            setPlayingVoiceId(null);
            setLoadingVoiceId(null);
            setSelectedStyles([]);
            setConfirmingVoiceId(null);
            setSearchTerm('');
            setIsAnimating(false);
        }
    }, [isOpen]);

    const handleStyleToggle = (style: Style) => {
        setSelectedStyles(prev =>
            prev.includes(style)
                ? prev.filter(s => s !== style)
                : [...prev, style]
        );
    };

    const groupedVoices = useMemo(() => {
        let filtered = voices;
         if (searchTerm) {
            const lowercasedTerm = searchTerm.toLowerCase();
            filtered = filtered.filter(v => 
                v.name.toLowerCase().includes(lowercasedTerm) ||
                v.description.toLowerCase().includes(lowercasedTerm)
            );
        }

        if (selectedStyles.length > 0) {
           const scoredVoices = filtered.map(voice => {
                const matchCount = voice.styles.reduce((count, style) => {
                    return count + (selectedStyles.includes(style) ? 1 : 0);
                }, 0);
                return { voice, matchCount };
            });

            filtered = scoredVoices
                .filter(item => item.matchCount > 0)
                .sort((a, b) => b.matchCount - a.matchCount)
                .map(item => item.voice);
        }
        
        const result: { voice: VoiceItem, presets: VoicePreset[] }[] = [];
        const seenVoices = new Set<string>();

        filtered.forEach(voice => {
            if (!seenVoices.has(voice.id)) {
                const relatedPresets = presets.filter(p => p.voiceId === voice.id);
                result.push({ voice, presets: relatedPresets });
                seenVoices.add(voice.id);
            }
        });
        
        return result.filter(group => group.voice.gender === genderFilter);
    }, [voices, presets, genderFilter, selectedStyles, searchTerm]);

    if (!isOpen) return null;

    return (
        <div className={`fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center transition-opacity duration-300 ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose}>
            <div className={`bg-slate-800 rounded-lg shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col transform transition-all duration-300 ${isAnimating ? 'scale-100 opacity-100 translate-y-0' : 'scale-95 opacity-0 -translate-y-4'}`} onClick={e => e.stopPropagation()}>
                <div className="p-4 border-b border-slate-700 space-y-4">
                    <h2 className="text-xl font-bold text-cyan-400">Catálogo de Vozes ({genderFilter})</h2>
                </div>
                <div className="p-4 overflow-y-auto">
                    {isLoading ? (
                        <div className="flex flex-col justify-center items-center h-64 text-slate-400">
                            <SpinnerIcon className="w-12 h-12 text-cyan-400" />
                            <p className="mt-4">Carregando...</p>
                        </div>
                    ) : (
                        <>
                         <input
                                type="text"
                                placeholder="Buscar por nome ou palavra-chave..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                                className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 mb-4"
                            />
                             <div className="flex justify-between items-center mb-2">
                              <label className="text-sm font-medium text-slate-400">Filtrar por Estilo:</label>
                               {selectedStyles.length > 0 && (
                                    <button onClick={() => setSelectedStyles([])} className="text-xs text-cyan-400 hover:text-cyan-300">Limpar filtros</button>
                               )}
                            </div>
                            <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 horizontal-scrollbar mb-4">
                                 {STYLES.map(style => (
                                    <div key={style}>
                                        {/* FIX: The Tooltip component requires a `children` prop. The button element is now wrapped by Tooltip to provide the required child. */}
                                        <Tooltip text={STYLE_DESCRIPTIONS[style] || 'Sem descrição.'}>
                                            <button onClick={() => handleStyleToggle(style)} className={`px-3 py-1 text-sm rounded-full transition-colors shrink-0 ${selectedStyles.includes(style) ? 'bg-cyan-500 text-slate-900 font-semibold' : 'bg-slate-700 hover:bg-slate-600'}`}>
                                                {style}
                                            </button>
                                        </Tooltip>
                                    </div>
                                ))}
                            </div>
                        <div className="space-y-4">
                            {groupedVoices.map(({ voice, presets }) => {
                                const isPlaying = playingVoiceId === voice.id;
                                const isSampleLoading = loadingVoiceId === voice.id;
                                const isSelected = selectedVoiceId === voice.id;
                                const isConfirming = confirmingVoiceId === voice.id;
                                
                                return (
                                <div key={voice.id} className="space-y-3">
                                    <div className={`bg-slate-900 rounded-lg p-4 flex flex-col justify-between border-2 transition-all ${isSelected ? 'border-cyan-500' : 'border-slate-700'} ${isConfirming ? 'scale-95 bg-green-500/20' : ''}`}>
                                        <div>
                                            <div className="flex items-start justify-between">
                                                <h3 className="text-lg font-bold text-white">{voice.name}</h3>
                                                <button onClick={() => handlePlayToggle(voice)} className="text-cyan-400 hover:text-cyan-300 transition-colors" disabled={isSampleLoading} aria-label={`Ouvir amostra de ${voice.name}`}>
                                                    {isSampleLoading ? <SpinnerIcon className="w-6 h-6"/> : isPlaying ? <PauseIcon /> : <PlayIcon />}
                                                </button>
                                            </div>
                                            <p className="text-sm text-slate-400 mt-1">{voice.description}</p>
                                            <div className="mt-3 flex flex-wrap gap-1">
                                                {voice.styles.slice(0, 3).map(s => (
                                                    <div key={s}>
                                                        {/* FIX: The Tooltip component requires a `children` prop. The span element is now wrapped by Tooltip to provide the required child. */}
                                                        <Tooltip text={STYLE_DESCRIPTIONS[s] || 'Sem descrição.'}>
                                                            <span className="bg-slate-700 text-slate-300 text-xs px-2 py-0.5 rounded-full">{s}</span>
                                                        </Tooltip>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <button onClick={() => handleConfirmAndSelect(voice)} disabled={isConfirming} className="mt-4 w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 text-sm rounded-md transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-wait">
                                           {isConfirming ? <CheckIcon className="text-white"/> : 'Selecionar Voz'}
                                        </button>
                                    </div>
                                    {presets.length > 0 && (
                                        <div className="pl-4 border-l-2 border-indigo-500/30 ml-4 space-y-2">
                                        {presets.map(preset => {
                                            const isPresetConfirming = confirmingVoiceId === preset.presetId;
                                            return (
                                                <div key={preset.presetId} className={`relative bg-slate-900/50 rounded-lg p-3 flex justify-between items-center border border-slate-700 transition-all ${isPresetConfirming ? 'scale-95 bg-green-500/20' : ''}`}>
                                                    {editingPreset?.id === preset.presetId ? (
                                                        <div className="flex-grow flex items-center gap-2">
                                                            <input
                                                                type="text"
                                                                value={editingPreset.name}
                                                                onChange={(e) => setEditingPreset(p => p ? { ...p, name: e.target.value } : null)}
                                                                onKeyDown={handleEditKeyDown}
                                                                className="w-full bg-slate-700 border border-cyan-500 rounded px-2 py-1 text-white"
                                                                autoFocus
                                                                onBlur={handleSaveEdit}
                                                            />
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="flex-grow cursor-pointer" onDoubleClick={() => handleStartEdit(preset)}>
                                                                <h4 className="font-semibold text-indigo-300">{preset.presetName}</h4>
                                                                <p className="text-xs text-slate-400 truncate" title={`${preset.style} | ${preset.tone}`}>{preset.style} | {preset.tone}</p>
                                                            </div>
                                                            <div className="flex items-center gap-1">
                                                                <button onClick={() => handleConfirmAndSelect(preset)} disabled={isPresetConfirming} className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1 px-3 text-sm rounded-md transition-all flex items-center justify-center disabled:opacity-50">
                                                                    {isPresetConfirming ? <CheckIcon className="w-4 h-4" /> : 'Usar'}
                                                                </button>
                                                                <button onClick={() => handleStartEdit(preset)} className="p-1 text-slate-500 hover:text-cyan-400 transition-colors" aria-label="Editar nome do preset">
                                                                    <EditIcon className="w-4 h-4" />
                                                                </button>
                                                                <button onClick={() => onDeletePreset(preset.presetId)} className="p-1 text-slate-500 hover:text-red-400 transition-colors" aria-label="Excluir preset">
                                                                    <TrashIcon className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            )
                                        })}
                                        </div>
                                    )}
                                </div>
                                );
                            })}
                        </div>
                        </>
                    )}
                </div>
                 <div className="p-4 border-t border-slate-700 text-right">
                    <button onClick={onClose} className="bg-slate-600 hover:bg-slate-500 text-white font-bold py-2 px-4 rounded-md transition-colors">Fechar</button>
                </div>
            </div>
        </div>
    );
};

const Section = ({ title, icon, children, className = '', id = '', actions }: { title: string; icon: React.ReactNode; children?: React.ReactNode; className?: string; id?: string; actions?: React.ReactNode; }) => (
    <div id={id} className={`bg-slate-800/50 rounded-lg shadow-lg ${className}`}>
        <div className="p-4 border-b border-slate-700 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <div className="text-cyan-400">{icon}</div>
                <h2 className="text-lg font-bold text-slate-200">{title}</h2>
            </div>
            {actions && <div>{actions}</div>}
        </div>
        <div className="p-4">
            {children}
        </div>
    </div>
);

const VoiceControl = ({ config, setConfig, voices, onPreview, previewState, label, onOpenCatalog, onSaveAsPreset, areVoicesLoading, isHighlighted }) => {
    if (areVoicesLoading) {
        return (
            <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 h-full flex flex-col items-center justify-center text-center space-y-3">
                <div className="relative w-16 h-16">
                    <div className="absolute inset-0 border-2 border-slate-700 rounded-full"></div>
                    <div className="absolute inset-0 border-2 border-cyan-400 rounded-full border-t-transparent animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                        <MicrophoneIcon className="w-6 h-6 text-slate-400"/>
                    </div>
                </div>
                <div>
                    <p className="text-slate-300 font-semibold">Carregando Catálogo</p>
                    <p className="text-sm text-slate-500">Aguarde um momento...</p>
                </div>
            </div>
        );
    }

    const selectedVoice = voices.find(v => v.id === config.voiceId);
    const customSelectStyle = {
        backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%239ca3af' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='M6 8l4 4 4-4'/%3e%3c/svg%3e")`,
        backgroundPosition: 'right 0.5rem center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: '1.5em 1.5em'
    };
    
    const expressivenessOptions = [
        { label: 'Normal', value: 0 },
        { label: 'Expressivo', value: 1 },
        { label: 'Bem Expressivo', value: 2 },
    ];

    const isLoading = previewState.loadingId === label;
    const isPlaying = previewState.playingId === label;
    const isPulsing = isLoading || isPlaying;

    const handleStyleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newStyle = e.target.value as Style;
        if (label === 'v1' && newStyle === "Promoção/Retail") {
            setConfig({
                ...config,
                style: newStyle,
                tone: "urgente e promocional",
                toneIntensity: 2,
            });
        } else {
            setConfig({ ...config, style: newStyle });
        }
    };

    return (
        <div className={`bg-slate-900/60 p-4 rounded-lg border-2 space-y-4 h-full flex flex-col transition-all duration-300 ${isHighlighted ? 'border-cyan-500 shadow-lg shadow-cyan-500/30' : 'border-slate-700'}`}>
            <div className="flex items-stretch gap-3">
                <button onClick={onOpenCatalog} className="flex-grow bg-slate-800 p-3 rounded-md hover:bg-slate-700/80 transition-colors text-left border border-slate-600">
                    <p className="text-xs text-slate-400">Voz Selecionada</p>
                    <p className="font-semibold text-cyan-400">{selectedVoice ? `${selectedVoice.name}` : 'Selecione...'}</p>
                    <p className="text-xs text-slate-500">{selectedVoice ? `(${selectedVoice.gender})` : '(Clique para abrir)'}</p>
                </button>
                <button onClick={onSaveAsPreset} className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-md transition-colors aspect-square flex items-center justify-center" title="Salvar como Preset">
                    <SaveIcon />
                </button>
                <button
                    onClick={onPreview}
                    className={`bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-600 text-white p-3 rounded-md transition-colors aspect-square flex items-center justify-center ${isPulsing ? 'animate-pulse-glow' : ''}`}
                    disabled={previewState.loadingId !== null}
                    title={isPulsing ? "Parar prévia" : "Ouvir Prévia"}
                >
                   {isPulsing ? <PulsatingWaveIcon /> : <PlayIcon className="w-6 h-6" />}
                </button>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="text-sm font-medium text-slate-400 block mb-1">Gênero</label>
                    <select value={config.gender} onChange={e => setConfig({ ...config, gender: e.target.value as Gender })} className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 appearance-none pr-8" style={customSelectStyle}>
                        <option>Feminino</option>
                        <option>Masculino</option>
                        <option>Neutro</option>
                    </select>
                </div>
                 <div>
                    <label className="text-sm font-medium text-slate-400 block mb-1">Estilo</label>
                    {/* FIX: The Tooltip component requires a `children` prop. The select element is now wrapped by Tooltip to provide the required child. */}
                    <Tooltip text={STYLE_DESCRIPTIONS[config.style] || 'Sem descrição.'}>
                        <select value={config.style} onChange={handleStyleChange} className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-cyan-500 appearance-none pr-8" style={customSelectStyle}>
                            {STYLES.map(s => <option key={s}>{s}</option>)}
                        </select>
                    </Tooltip>
                </div>
            </div>

            <div>
                <label htmlFor={`tone-input-${label}`} className="text-sm font-medium text-slate-400 block mb-1">Tom (Instrução da IA)</label>
                <input id={`tone-input-${label}`} type="text" value={config.tone} onChange={e => setConfig({ ...config, tone: e.target.value })} className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500" />
            </div>
            
            <div className="pt-4 border-t border-slate-700/50 mt-auto">
                <label className="text-sm font-medium text-slate-400 block mb-2">Expressividade</label>
                <div className="flex bg-slate-800 p-1 rounded-lg">
                    {expressivenessOptions.map(({ label, value }) => (
                        <button
                            key={value}
                            onClick={() => setConfig({ ...config, toneIntensity: value })}
                            className={`flex-1 px-3 py-1.5 text-sm font-semibold rounded-md transition-colors ${config.toneIntensity === value ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};

const HistoryPanel = ({ history, onLoad, onToggleFavorite, onClear, onShare }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [showFavorites, setShowFavorites] = useState(false);
    const [playingHistoryId, setPlayingHistoryId] = useState<string | null>(null);
    const historyAudioRef = useRef<HTMLAudioElement | null>(null);


    useEffect(() => {
        const audio = new Audio();
        historyAudioRef.current = audio;
        
        const onEnded = () => setPlayingHistoryId(null);
        audio.addEventListener('ended', onEnded);
        audio.addEventListener('pause', onEnded);

        return () => {
            audio.removeEventListener('ended', onEnded);
            audio.removeEventListener('pause', onEnded);
            audio.pause();
        };
    }, []);

    const handlePreviewToggle = (item: HistoryItem) => {
        const audio = historyAudioRef.current;
        if (!audio || !item.blob) return;

        if (playingHistoryId === item.id) {
            audio.pause();
        } else {
            if (audio.src.startsWith('blob:')) {
                URL.revokeObjectURL(audio.src);
            }
            audio.src = URL.createObjectURL(item.blob);
            audio.play().catch(e => console.error("Error playing history preview:", e));
            setPlayingHistoryId(item.id);
        }
    };


    const filteredHistory = useMemo(() => {
        return history.filter(item => {
            const matchesSearch = (item.name?.toLowerCase() || item.script.toLowerCase()).includes(searchTerm.toLowerCase());
            const matchesFavorite = !showFavorites || item.isFavorite;
            return matchesSearch && matchesFavorite;
        });
    }, [history, searchTerm, showFavorites]);

    return (
         <div className="space-y-4">
            <div className="flex gap-2 items-center">
                 <input
                    type="text"
                    placeholder="Buscar por nome ou roteiro..."
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <button onClick={() => setShowFavorites(p => !p)} className={`p-2 rounded-md transition-colors ${showFavorites ? 'bg-yellow-500/20 text-yellow-400' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`} title="Mostrar favoritos">
                    <StarIcon />
                </button>
            </div>
            <div className="flex justify-between items-center">
                 <p className="text-sm text-slate-400">{history.length} de {MAX_HISTORY_ITEMS} itens.</p>
                <button onClick={onClear} className="flex items-center gap-1 text-sm text-red-400 hover:text-red-300 transition-colors">
                    <TrashIcon className="w-4 h-4" /> Limpar
                </button>
            </div>
            <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
                {filteredHistory.length === 0 && (
                    <p className="text-slate-500 text-center py-4">
                        {history.length === 0 ? "Nenhuma produção salva." : "Nenhum item encontrado."}
                    </p>
                )}
                {filteredHistory.map(item => (
                    <div key={item.id} className="bg-slate-900/70 p-3 rounded-md flex justify-between items-start gap-2">
                        <button 
                            onClick={() => handlePreviewToggle(item)} 
                            disabled={!item.blob}
                            className="shrink-0 text-cyan-400 hover:text-cyan-300 disabled:text-slate-600 disabled:cursor-not-allowed transition-colors p-1"
                        >
                           {playingHistoryId === item.id ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
                        </button>
                        <div className="flex-grow cursor-pointer" onClick={() => onLoad(item)}>
                             <p className="text-sm font-semibold text-slate-200 truncate">{item.name || "Produção sem nome"}</p>
                            <p className="text-xs text-slate-400 truncate">{item.script}</p>
                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-4 flex-wrap">
                                <span>{new Date(item.createdAt).toLocaleString()}</span>
                                <span className="flex items-center gap-1">{item.mode === 'dialogue' ? <UsersIcon /> : <UserIcon />} {item.voices.map(v => v.voiceName).join(' & ')}</span>
                            </div>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                           <button onClick={() => onToggleFavorite(item.id)} className="text-yellow-400 hover:text-yellow-300 transition-transform hover:scale-110 p-1">
                                {item.isFavorite ? <StarIcon /> : <StarOutlineIcon />}
                            </button>
                           <button onClick={() => onShare(item)} className="text-slate-400 hover:text-cyan-400 transition-colors p-1" title="Compartilhar">
                                <ShareIcon />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

const DurationAdjuster = ({ onAdjust, onAccept, result, isLoading }) => {
    const [duration, setDuration] = useState(30);
    const [rhythm, setRhythm] = useState<Rhythm>('normal');

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
                    <div>
                    <label className="text-sm font-medium text-slate-400 block mb-1">Duração (segundos)</label>
                    <input type="number" value={duration} onChange={e => setDuration(parseInt(e.target.value))} className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-white" />
                </div>
                    <div>
                    <label className="text-sm font-medium text-slate-400 block mb-1">Ritmo</label>
                    <select value={rhythm} onChange={e => setRhythm(e.target.value as Rhythm)} className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-white">
                        <option value="lento">Lento</option>
                        <option value="normal">Normal</option>
                        <option value="rápido">Rápido</option>
                        <option value="varejo_turbo">Varejo Turbo</option>
                    </select>
                </div>
            </div>
                <button onClick={() => onAdjust(duration, rhythm)} disabled={isLoading} className="w-full flex justify-center items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:opacity-50">
                {isLoading ? <SpinnerIcon /> : <LightbulbIcon />}
                Ajustar Roteiro
            </button>

            {result && (
                    <div className={`p-3 rounded-md ${result.status === 'ok' ? 'bg-green-500/20' : 'bg-yellow-500/20'}`}>
                    <p className="font-semibold text-sm">Status: {result.status === 'ok' ? 'OK' : result.status === 'curto' ? 'Curto demais' : 'Longo demais'}</p>
                    <p className="text-xs">Duração estimada: {result.estimatedDuration}s | Palavras: {result.wordCount}</p>
                    {result.suggestion && result.status !== 'ok' && (
                        <div className="mt-2 bg-slate-900 p-2 rounded text-sm text-slate-300">
                            <p className="font-bold mb-1">Sugestão:</p>
                            <p className="whitespace-pre-wrap">{result.suggestion}</p>
                            <button onClick={() => onAccept(result.suggestion)} className="mt-2 text-sm bg-green-600 hover:bg-green-500 px-3 py-1 rounded-md font-semibold">
                                Aceitar Sugestão
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

const SoundtrackManager = ({ soundtrack, setSoundtrack, onRemix, isRemixNeeded, hasGeneratedVoice }) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            setSoundtrack({ file, volume: soundtrack?.volume ?? 0.3, trim: soundtrack?.trim ?? true });
        }
    };
    
    useEffect(() => {
        if (soundtrack?.file && audioRef.current) {
            const url = URL.createObjectURL(soundtrack.file);
            audioRef.current.src = url;
            return () => URL.revokeObjectURL(url);
        } else if (!soundtrack && audioRef.current) {
            audioRef.current.removeAttribute('src');
            audioRef.current.load();
        }
    }, [soundtrack?.file]);

     useEffect(() => {
        if (audioRef.current && soundtrack) {
            audioRef.current.volume = soundtrack.volume;
        }
    }, [soundtrack?.volume]);

    return (
        <div>
            <input type="file" accept="audio/*" onChange={handleFileChange} ref={fileInputRef} className="hidden" />
            {!soundtrack ? (
                <button onClick={() => fileInputRef.current?.click()} className="w-full border-2 border-dashed border-slate-600 hover:border-cyan-500 hover:text-cyan-500 text-slate-500 p-4 rounded-lg transition-colors">
                    Adicionar Trilha Sonora
                </button>
            ) : (
                <div className="space-y-3 bg-slate-900/50 p-3 rounded-lg">
                    <div className="flex justify-between items-center gap-2">
                        <p className="text-sm text-slate-300 truncate font-semibold flex-grow" title={soundtrack.file.name}>{soundtrack.file.name}</p>
                        <div className="flex items-center gap-1 shrink-0">
                            <button onClick={() => fileInputRef.current?.click()} className="text-slate-400 hover:text-cyan-400 p-1" title="Substituir trilha">
                                <EditIcon />
                            </button>
                            <button onClick={() => setSoundtrack(null)} className="text-slate-500 hover:text-red-400 p-1" title="Remover trilha">
                                <XCircleIcon />
                            </button>
                        </div>
                    </div>
                    <div>
                        <div className="flex justify-between items-center mb-1">
                             <label className="text-sm font-medium text-slate-400">Volume da Trilha</label>
                             <span className="text-sm font-mono text-slate-500">{(soundtrack.volume * 100).toFixed(0)}%</span>
                        </div>
                        <input 
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={soundtrack.volume}
                            onChange={(e) => setSoundtrack({ ...soundtrack, volume: parseFloat(e.target.value) })}
                            className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                        />
                    </div>
                    
                    <div className="pt-3 border-t border-slate-700/50">
                        <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer group">
                            <input 
                                type="checkbox"
                                checked={soundtrack.trim}
                                onChange={(e) => setSoundtrack({ ...soundtrack, trim: e.target.checked })}
                                className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-cyan-600 focus:ring-cyan-500 focus:ring-offset-slate-800"
                            />
                            <span className="group-hover:text-cyan-400 transition-colors">
                                Finalizar trilha com a locução
                            </span>
                        </label>
                    </div>

                    {hasGeneratedVoice && (
                        <button 
                            onClick={onRemix} 
                            disabled={!isRemixNeeded}
                            className={`w-full mt-2 flex justify-center items-center gap-2 font-bold py-2 px-4 rounded-md transition-colors disabled:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed ${isRemixNeeded ? 'bg-cyan-600 hover:bg-cyan-500 text-white animate-pulse' : 'bg-slate-700 text-white'}`}
                        >
                            <CheckIcon className="w-5 h-5" />
                            Aplicar Mixagem
                        </button>
                    )}

                    <audio ref={audioRef} controls className="w-full h-10 mt-2" />
                </div>
            )}
        </div>
    );
};


export const AppUI = ({
    script, setScript, mode, setMode, voice1Config, setVoice1Config, voice2Config, setVoice2Config,
    voices, suggestion, history, audioBlob, isLoading, areVoicesLoading, loadingStage, progress, error,
    onAnalyzeScript, onGenerate, onSavePreset, onLoadPreset, onClearHistory, onLoadFromHistory,
    onSwapVoices, onToggleFavorite, isAdjustingDuration, durationAdjustmentResult, onAdjustDuration,
    onAcceptSuggestion, outputFormat, setOutputFormat, supportedFormats, previewState, onPreviewVoice,
    highlightedSpeaker, onHighlightSpeaker, catalogState, setCatalogState,
    onOpenCatalog, onSelectFromCatalog, isCreativeModeOpen, onOpenCreativeMode, onCloseCreativeMode, onApplyCreativeResult,
    voicePresets, onSaveCurrentVoiceAsPreset, onDeletePreset, onEditPreset,
    isTourOpen, tourSteps, onTourClose, onTourStart, hasTourBeenSeen,
    soundtrack, setSoundtrack, onShare, shareNotification,
    onRemix, isRemixNeeded, hasGeneratedVoice, onApplySuggestion,
    audioName, setAudioName, onSaveResult, isResultSaved, pendingResult, onClearResult,
    onCancelGeneration, showAnalysisPrompt
}) => {
    const [activePanel, setActivePanel] = useState<'history' | 'adjust'>('history');
    
    const audioUrl = useMemo(() => audioBlob ? URL.createObjectURL(audioBlob) : null, [audioBlob]);
    const lastHistoryItem = useMemo(() => history[0], [history]);

    return (
        <div className="min-h-screen p-4 sm:p-6 lg:p-8 relative">
            <GlobalModalStyles />
            <Tour isOpen={isTourOpen} onClose={onTourClose} steps={tourSteps} />
            <VoiceCatalogModal
                isOpen={catalogState.isOpen}
                onClose={() => setCatalogState(p => ({ ...p, isOpen: false }))}
                voices={voices}
                presets={voicePresets}
                onSelect={onSelectFromCatalog}
                onDeletePreset={onDeletePreset}
                onEditPreset={onEditPreset}
                genderFilter={catalogState.gender}
                selectedVoiceId={catalogState.target === 'v1' ? voice1Config.voiceId : voice2Config.voiceId}
                isLoading={areVoicesLoading && voices.length === 0}
            />
            {/* FIX: Removed 'brief' and 'onGenerate' props as they are not part of CreativeModeModal's public API. */}
            <CreativeModeModal
                isOpen={isCreativeModeOpen}
                onClose={onCloseCreativeMode}
                onApply={onApplyCreativeResult}
            />
             {shareNotification && (
                <div className="fixed top-5 right-5 bg-green-500 text-white text-sm font-bold px-4 py-2 rounded-md shadow-lg z-[200]">
                    {shareNotification}
                </div>
            )}

            <header className="text-center mb-8 relative">
                <LogoIcon className="h-20 sm:h-24 w-auto mx-auto" />
                {hasTourBeenSeen && (
                    <button onClick={onTourStart} title="Fazer Tour" className="absolute top-0 right-0 text-slate-500 hover:text-cyan-400 transition-colors">
                        <QuestionMarkCircleIcon />
                    </button>
                )}
            </header>

            <main className="grid grid-cols-1 lg:grid-cols-5 gap-8">
                {/* Coluna Esquerda */}
                <div className="lg:col-span-3 space-y-6">
                    <div id="tour-step-1-script" className="bg-slate-800/50 rounded-lg shadow-lg">
                        <div className="p-4 border-b border-slate-700 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="text-cyan-400"><MicrophoneIcon /></div>
                                <h2 className="text-lg font-bold text-slate-200">Roteiro</h2>
                            </div>
                            <button 
                                id="tour-step-2-creative-mode"
                                onClick={onOpenCreativeMode} 
                                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm py-1.5 px-3 rounded-md transition-colors"
                            >
                                <SparklesIcon />
                                Criar com IA
                            </button>
                        </div>
                        <div className="p-4">
                            {isLoading ? (
                                <ScriptDisplay script={script} />
                            ) : (
                                <textarea
                                    value={script}
                                    onChange={(e) => setScript(e.target.value)}
                                    placeholder="Digite ou cole seu roteiro aqui..."
                                    className="w-full h-48 bg-slate-900 border border-slate-700 rounded-md p-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 resize-y"
                                />
                            )}
                             <div className="flex justify-end mt-2">
                                 <span className="text-sm text-slate-500">{script.length} caracteres</span>
                            </div>
                        </div>
                    </div>

                    {suggestion && (
                        <div className="bg-sky-900/50 border border-sky-700 p-4 rounded-lg space-y-3">
                            <div>
                                <p className="font-bold text-sky-300">Sugestão da IA:</p>
                                <p className="text-sm text-slate-300 leading-relaxed">
                                    <strong>Modo:</strong> {suggestion.mode === 'dialogue' ? 'Diálogo' : 'Monólogo'}<br />
                                    <strong>Voz 1:</strong> {suggestion.voice1.gender}, {suggestion.voice1.style}, {suggestion.voice1.tone}.<br />
                                    {suggestion.voice2 && <><strong>Voz 2:</strong> {suggestion.voice2.gender}, {suggestion.voice2.style}, {suggestion.voice2.tone}.</>}
                                </p>
                            </div>
                             <button 
                                onClick={onApplySuggestion} 
                                className="w-full bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm py-2 px-3 rounded-md transition-colors flex items-center justify-center gap-2"
                            >
                                <CheckIcon className="w-4 h-4" />
                                Aplicar Sugestão
                            </button>
                        </div>
                    )}

                    <Section id="tour-step-4-voice-config" title="Configuração de Voz" icon={mode === 'single' ? <UserIcon /> : <UsersIcon />}>
                        <div className="flex items-center justify-between mb-4">
                             <div className="flex gap-2 bg-slate-900 p-1 rounded-lg">
                                 <button onClick={() => setMode('single')} className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors ${mode === 'single' ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>Monólogo</button>
                                 <button onClick={() => setMode('dialogue')} className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors ${mode === 'dialogue' ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>Diálogo</button>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={onSavePreset} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-md transition-colors" title="Salvar Setup como Padrão"><SaveIcon /></button>
                                <button onClick={onLoadPreset} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-md transition-colors" title="Carregar Setup Padrão"><ResetIcon /></button>
                            </div>
                        </div>

                        <div className="relative grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                             <div>
                                <h3 className="font-bold text-slate-300 mb-2 text-center">{mode === 'dialogue' ? 'Locutor 1' : 'Locutor'}</h3>
                                <VoiceControl config={voice1Config} setConfig={setVoice1Config} voices={voices} label="v1" onPreview={() => onPreviewVoice('v1')} previewState={previewState} onOpenCatalog={() => onOpenCatalog('v1', voice1Config.gender)} onSaveAsPreset={() => onSaveCurrentVoiceAsPreset('v1')} areVoicesLoading={areVoicesLoading && voices.length === 0} isHighlighted={highlightedSpeaker === 1} />
                            </div>
                            {mode === 'dialogue' && (
                                <>
                                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 hidden md:block">
                                        <button onClick={onSwapVoices} className="bg-slate-800 p-2 rounded-full border-2 border-slate-600 hover:bg-slate-700 hover:border-cyan-500 transition-all" title="Trocar Vozes"><SwapIcon /></button>
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-slate-300 mb-2 text-center">Locutor 2</h3>
                                        <VoiceControl config={voice2Config} setConfig={setVoice2Config} voices={voices} label="v2" onPreview={() => onPreviewVoice('v2')} previewState={previewState} onOpenCatalog={() => onOpenCatalog('v2', voice2Config.gender)} onSaveAsPreset={() => onSaveCurrentVoiceAsPreset('v2')} areVoicesLoading={areVoicesLoading && voices.length === 0} isHighlighted={highlightedSpeaker === 2} />
                                    </div>
                                </>
                            )}
                        </div>
                    </Section>
                    
                </div>

                {/* Coluna Direita */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                        <button 
                            id="tour-step-3-suggest" 
                            onClick={onAnalyzeScript} 
                            disabled={isLoading || (areVoicesLoading && voices.length === 0)} 
                            className={`w-full flex justify-center items-center gap-2 font-bold py-3 px-4 rounded-md transition-colors disabled:opacity-50 ${
                                showAnalysisPrompt 
                                ? 'bg-sky-600 hover:bg-sky-500 text-white animate-pulse-glow' 
                                : 'bg-slate-700 hover:bg-slate-600 text-white'
                            }`}
                        >
                             {isLoading && loadingStage.includes('Analisando') ? <SpinnerIcon /> : <LightbulbIcon />}
                            {showAnalysisPrompt ? 'Analisar com IA' : 'Analisar Roteiro'}
                        </button>
                         {isLoading ? (
                            <button onClick={onCancelGeneration} className="w-full flex justify-center items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold py-3 px-4 rounded-md transition-colors">
                                <XCircleIcon /> Cancelar
                            </button>
                         ) : (
                            <button id="tour-step-7-generate" onClick={onGenerate} disabled={areVoicesLoading && voices.length === 0} className="w-full flex justify-center items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 px-4 rounded-md transition-colors disabled:opacity-50">
                                <PlayIcon className="w-5 h-5" />
                                Gerar Áudio
                            </button>
                         )}
                    </div>

                     {error && (
                        <div className="bg-red-500/20 border border-red-500 text-red-300 p-3 rounded-md text-sm">
                            <span className="font-bold">Erro:</span> {error}
                        </div>
                    )}

                    {isLoading && (
                         <div className="bg-slate-800 p-4 rounded-lg">
                            <p className="text-cyan-400 font-semibold">{loadingStage}</p>
                            <div className="w-full bg-slate-700 rounded-full h-2.5 mt-2">
                                <div className="bg-cyan-500 h-2.5 rounded-full" style={{ width: `${progress}%`, transition: 'width 0.3s' }}></div>
                            </div>
                        </div>
                    )}
                    
                    <div id="tour-step-8-result">
                        {pendingResult && audioUrl && (
                             <Section
                                title="Resultado"
                                icon={<PlayIcon className="w-5 h-5"/>}
                                actions={
                                    <button onClick={onClearResult} className="text-slate-400 hover:text-red-400 transition-colors p-1" title="Descartar resultado">
                                        <TrashIcon />
                                    </button>
                                }
                             >
                                <div className="space-y-4">
                                    <WaveformPlayer audioBlob={audioBlob} />
                                    
                                    <div>
                                        <label htmlFor="audioName" className="text-sm font-medium text-slate-400 block mb-1">Nome do Áudio</label>
                                        <input
                                            id="audioName"
                                            type="text"
                                            value={audioName}
                                            onChange={(e) => setAudioName(e.target.value)}
                                            className="w-full bg-slate-800 border border-slate-600 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                                        />
                                    </div>

                                     <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <label htmlFor="format" className="text-sm text-slate-400">Formato:</label>
                                            <select id="format" value={outputFormat} onChange={e => setOutputFormat(e.target.value as AudioFormat)} className="bg-slate-700 text-white text-sm rounded p-1">
                                                {Object.entries(supportedFormats).map(([format, isSupported]) => (
                                                     <option key={format} value={format} disabled={!isSupported}>{format.toUpperCase()}{!isSupported ? " (não suportado)" : ""}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="flex items-center gap-2">
                                             <button onClick={() => onShare(lastHistoryItem)} className="flex items-center gap-2 bg-slate-600 hover:bg-slate-500 text-white font-bold py-2 px-4 rounded-md transition-colors">
                                                <ShareIcon /> Compartilhar
                                            </button>
                                            <a href={audioUrl} download={`${audioName}.${outputFormat}`} className="flex items-center gap-2 bg-green-600 hover:bg-green-500 text-white font-bold py-2 px-4 rounded-md transition-colors">
                                                <DownloadIcon /> Download
                                            </a>
                                        </div>
                                    </div>
                                    
                                    <button 
                                        onClick={onSaveResult} 
                                        disabled={isResultSaved}
                                        className="w-full flex justify-center items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-4 rounded-md transition-colors disabled:opacity-50 disabled:bg-indigo-800"
                                    >
                                        {isResultSaved ? <><CheckIcon /> Salvo no Histórico</> : <><SaveIcon /> Salvar no Histórico</>}
                                    </button>
                                </div>
                            </Section>
                        )}
                    </div>
                    
                    <Section id="tour-step-5-soundtrack" title="Trilha Sonora e Mixagem" icon={<MusicNoteIcon />}>
                        <SoundtrackManager 
                            soundtrack={soundtrack} 
                            setSoundtrack={setSoundtrack}
                            onRemix={onRemix}
                            isRemixNeeded={isRemixNeeded}
                            hasGeneratedVoice={hasGeneratedVoice}
                        />
                        {soundtrack && outputFormat !== 'wav' && (
                            <p className="text-xs text-yellow-400 mt-2 text-center">A mixagem com trilha sonora força a saída para o formato WAV.</p>
                        )}
                    </Section>

                     <div className="bg-slate-800/50 rounded-lg shadow-lg overflow-hidden">
                        <div className="flex">
                            <button
                                id="tour-step-9-history"
                                onClick={() => setActivePanel('history')}
                                className={`relative flex-1 p-4 text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus:outline-none ${activePanel === 'history' ? 'text-cyan-400' : 'text-slate-400 hover:text-white'}`}
                            >
                                <HistoryIcon />
                                Histórico
                                {activePanel === 'history' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-400" />}
                            </button>
                            <button
                                id="tour-step-6-duration-adjuster"
                                onClick={() => setActivePanel('adjust')}
                                className={`relative flex-1 p-4 text-sm font-semibold transition-colors flex items-center justify-center gap-2 focus:outline-none ${activePanel === 'adjust' ? 'text-cyan-400' : 'text-slate-400 hover:text-white'}`}
                            >
                                <LightbulbIcon />
                                Ajuste de Duração
                                 {activePanel === 'adjust' && <div className="absolute bottom-0 left-0 w-full h-0.5 bg-cyan-400" />}
                            </button>
                        </div>
                        <div className="p-4 bg-slate-900/30">
                           {activePanel === 'history' ? (
                              <HistoryPanel history={history} onLoad={onLoadFromHistory} onToggleFavorite={onToggleFavorite} onClear={onClearHistory} onShare={onShare} />
                           ) : (
                               <DurationAdjuster onAdjust={onAdjustDuration} onAccept={onAcceptSuggestion} result={durationAdjustmentResult} isLoading={isAdjustingDuration} />
                           )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
};
