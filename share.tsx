import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { HistoryVoiceConfig } from './types';

interface SharedData {
    script: string;
    voices: HistoryVoiceConfig[];
    mode: 'single' | 'dialogue';
    soundtrack?: { name: string; volume: number };
    audioUrl: string;
}

const base64ToBlob = (base64: string, contentType = 'audio/wav') => {
    const byteCharacters = atob(base64);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += 512) {
        const slice = byteCharacters.slice(offset, offset + 512);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        byteArrays.push(byteArray);
    }
    return new Blob(byteArrays, { type: contentType });
};

// Helper function to decode from base64 to a Unicode string
function base64ToUnicodeString(str: string) {
    return decodeURIComponent(
        atob(str)
            .split('')
            .map((c) => {
                return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
            })
            .join('')
    );
}

const SharePage = () => {
    const [data, setData] = useState<SharedData | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadData = () => {
            try {
                const hash = window.location.hash.substring(1);
                if (!hash) {
                    setError("Nenhum dado de áudio encontrado.");
                    return;
                }

                const jsonString = base64ToUnicodeString(hash);
                const payload = JSON.parse(jsonString);

                if (!payload.audioBase64) {
                    setError("Dados de áudio inválidos.");
                    return;
                }

                const audioBlob = base64ToBlob(payload.audioBase64, 'audio/wav');
                const audioUrl = URL.createObjectURL(audioBlob);

                setData({
                    script: payload.script,
                    voices: payload.voices,
                    mode: payload.mode,
                    soundtrack: payload.soundtrack,
                    audioUrl: audioUrl,
                });
            } catch (err) {
                console.error("Failed to decode share data:", err);
                setError("Não foi possível carregar a prévia. O link pode estar corrompido.");
            }
        };

        loadData();
    }, []);

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8">
            <header className="text-center mb-8">
                <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl md:text-6xl">
                    <span className="text-cyan-400">Spot</span>Studio
                </h1>
                <p className="mt-3 text-base text-slate-400 sm:text-lg">
                    Prévia de Áudio
                </p>
            </header>

            <main className="w-full max-w-2xl bg-slate-800/50 rounded-lg shadow-lg p-6 space-y-6">
                {error && (
                    <div className="bg-red-500/20 text-red-300 text-center p-4 rounded-md">
                        <p className="font-bold">Ocorreu um erro</p>
                        <p>{error}</p>
                    </div>
                )}
                {data && (
                    <>
                        <div>
                            <h2 className="text-lg font-bold text-slate-200 mb-2">Áudio</h2>
                            <audio src={data.audioUrl} controls className="w-full" />
                        </div>

                        <div>
                            <h2 className="text-lg font-bold text-slate-200 mb-2">Roteiro</h2>
                            <div className="bg-slate-900 p-4 rounded-md max-h-48 overflow-y-auto">
                                <p className="text-slate-300 whitespace-pre-wrap">{data.script}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <h2 className="text-lg font-bold text-slate-200 mb-2">Vozes</h2>
                                <div className="bg-slate-900 p-4 rounded-md space-y-2">
                                    {data.voices.map((voice, index) => (
                                        <div key={index}>
                                            <p className="font-semibold text-cyan-400">{data.mode === 'single' ? 'Locutor' : `Locutor ${index + 1}`}: {voice.voiceName}</p>
                                            <p className="text-sm text-slate-400">{voice.style} | {voice.tone}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            {data.soundtrack && (
                                <div>
                                    <h2 className="text-lg font-bold text-slate-200 mb-2">Trilha Sonora</h2>
                                    <div className="bg-slate-900 p-4 rounded-md">
                                        <p className="font-semibold text-cyan-400 truncate" title={data.soundtrack.name}>{data.soundtrack.name}</p>
                                        <p className="text-sm text-slate-400">Volume: {(data.soundtrack.volume * 100).toFixed(0)}%</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </>
                )}
                 <footer className="text-center pt-4 border-t border-slate-700">
                     <p className="text-sm text-slate-500">
                         Gerado com SpotStudio.
                    </p>
                 </footer>
            </main>
        </div>
    );
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <SharePage />
  </React.StrictMode>
);