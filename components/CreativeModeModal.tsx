import React, { useState, useEffect, useMemo } from 'react';
import { CreativeBrief, CreativeResult, Style } from '../types';
import { generateScriptFromBrief } from '../services/geminiService';
import { SpinnerIcon, LightbulbIcon, CheckIcon, ResetIcon } from './Icons';

type WizardStep = 'intro' | 'company' | 'product' | 'objective' | 'audience' | 'differentiator' | 'cta' | 'mandatoryInfo' | 'style' | 'generating' | 'result';

const TONES = ['Divertido', 'Emocional', 'Institucional', 'Urgente', 'Informativo', 'Jovem', 'Sofisticado', 'Acolhedor'];
const OBJECTIVES = ['Vender um produto/serviço', 'Promover um evento', 'Fortalecer a marca (Branding)', 'Informativo/Educativo'];

const ProgressStripesStyle = () => (
    <style>{`
        @keyframes progress-bar-stripes {
            from { background-position: 1rem 0; }
            to { background-position: 0 0; }
        }
    `}</style>
);

const ProgressBar = ({ current, total }: { current: number; total: number }) => (
    <div className="w-full bg-slate-700 rounded-full h-2 overflow-hidden">
        <div 
            className="bg-cyan-500 h-2 rounded-full transition-all duration-300" 
            style={{ 
                width: `${(current / total) * 100}%`,
                backgroundImage: 'linear-gradient(45deg, rgba(255, 255, 255, 0.15) 25%, transparent 25%, transparent 50%, rgba(255, 255, 255, 0.15) 50%, rgba(255, 255, 255, 0.15) 75%, transparent 75%, transparent)',
                backgroundSize: '1rem 1rem',
                animation: 'progress-bar-stripes 1s linear infinite'
            }}
        />
    </div>
);

const initialBriefState: Partial<CreativeBrief> = {
    duration: 30,
    mandatoryInfo: 'Nenhuma',
};

const exampleBrief: CreativeBrief = {
  company: "Café Aconchego",
  product: "Novo Frappuccino de Caramelo Salgado",
  objective: "Vender um produto/serviço",
  audience: "Jovens adultos e estudantes universitários (18-30 anos)",
  differentiator: "Feito com grãos de café especiais e caramelo artesanal, uma combinação única na cidade.",
  cta: "Passe no Café Aconchego na Av. Central, 500, e experimente o seu!",
  mandatoryInfo: "Oferta por tempo limitado.",
  tone: "Jovem",
  duration: 30,
};

const InfoIcon = ({ text }: { text: string }) => {
    const [isVisible, setIsVisible] = useState(false);
    return (
        <div 
            className="relative inline-block ml-2 group"
            onMouseEnter={() => setIsVisible(true)}
            onMouseLeave={() => setIsVisible(false)}
        >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-500 group-hover:text-cyan-400 transition-colors cursor-pointer" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 bg-slate-900 text-slate-300 text-xs rounded-md p-2 shadow-lg z-10 border border-slate-700 transition-opacity duration-200 pointer-events-none ${isVisible ? 'opacity-100' : 'opacity-0'}`}>
                {text}
            </div>
        </div>
    );
};


export const CreativeModeModal = ({ isOpen, onClose, onApply }: { isOpen: boolean; onClose: () => void; onApply: (result: CreativeResult) => void; }) => {
    const [isAnimating, setIsAnimating] = useState(false);
    const [step, setStep] = useState<WizardStep>('intro');
    const [brief, setBrief] = useState<Partial<CreativeBrief>>(initialBriefState);
    const [result, setResult] = useState<CreativeResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => setIsAnimating(true), 50);
            return () => clearTimeout(timer);
        } else {
            setIsAnimating(false);
        }
    }, [isOpen]);

    const handleClose = () => {
        setIsAnimating(false);
        setTimeout(() => {
            onClose();
            setTimeout(() => {
                setStep('intro');
                setBrief(initialBriefState);
                setResult(null);
                setError(null);
            }, 300);
        }, 300);
    };
    
    const handleGenerate = async () => {
        const errors: string[] = [];

        // Validate text fields (must not be empty after trimming)
        if (!brief.company || brief.company.trim() === '') errors.push("O campo 'Empresa/Marca' é obrigatório.");
        if (!brief.product || brief.product.trim() === '') errors.push("O campo 'Produto/Serviço/Evento' é obrigatório.");
        if (!brief.objective || brief.objective.trim() === '') errors.push("O campo 'Objetivo Principal' é obrigatório."); 
        if (!brief.audience || brief.audience.trim() === '') errors.push("O campo 'Público-Alvo' é obrigatório.");
        if (!brief.differentiator || brief.differentiator.trim() === '') errors.push("O campo 'Diferencial/Mensagem Chave' é obrigatório.");
        if (!brief.cta || brief.cta.trim() === '') errors.push("O campo 'Chamada para Ação (CTA)' é obrigatório.");
        // mandatoryInfo can be 'Nenhuma' or empty, which is allowed.
        if (!brief.tone || brief.tone.trim() === '') errors.push("O campo 'Tom Desejado' é obrigatório."); 

        // Validate duration (must be a positive number)
        if (typeof brief.duration !== 'number' || isNaN(brief.duration) || brief.duration <= 0) {
            errors.push("A 'Duração Desejada' deve ser um número positivo.");
        }

        if (errors.length > 0) {
            setError(errors.join('\n'));
            return;
        }
        
        setError(null); // Clear any previous errors

        setStep('generating');
        try {
            const finalBrief = brief as CreativeBrief;
            const generationResult = await generateScriptFromBrief(finalBrief);
            setResult(generationResult);
            setStep('result');
        } catch(err) {
            console.error(err);
            setError(err instanceof Error ? err.message : "Não foi possível gerar o roteiro. Tente ajustar o briefing ou tente novamente.");
            setStep('style'); // Go back to the last input step
        }
    };

    const handleApply = () => {
        if (result) {
            onApply(result);
            handleClose();
        }
    };
    
    const wizardSteps: WizardStep[] = ['company', 'product', 'objective', 'audience', 'differentiator', 'cta', 'mandatoryInfo', 'style'];
    const currentStepIndex = wizardSteps.indexOf(step);

    const renderStep = () => {
        switch (step) {
            case 'intro': return <IntroStep onNext={() => setStep('company')} onShowExample={() => { setBrief(exampleBrief); setStep('company'); }} />;
            case 'company': return <InputStep title="Qual o nome da empresa ou marca?" field="company" nextStep="product" placeholder="Ex: Sapataria do Zé" tooltipText="A IA usará o nome da sua marca no roteiro. O tom da comunicação será adaptado à identidade da empresa." />;
            case 'product': return <InputStep title="O que está sendo divulgado?" field="product" nextStep="objective" placeholder="Ex: Sapatos de couro artesanais" tooltipText="Descreva o que será anunciado. A IA criará uma mensagem persuasiva em torno deste produto, serviço ou evento." />;
            case 'objective': return <ObjectiveStep />;
            case 'audience': return <InputStep title="Para quem estamos falando?" field="audience" nextStep="differentiator" placeholder="Ex: Homens e mulheres de 30 a 50 anos" tooltipText="Para quem é o anúncio? A IA ajustará a linguagem e o estilo para se conectar diretamente com seu público-alvo." />;
            case 'differentiator': return <InputStep title="Qual é o grande diferencial?" field="differentiator" nextStep="cta" placeholder="Ex: Feito à mão com garantia de 5 anos" isTextArea tooltipText="Qual é a sua vantagem competitiva? A IA usará esta informação como o principal argumento de venda no roteiro." />;
            case 'cta': return <InputStep title="O que você quer que o ouvinte faça?" field="cta" nextStep="mandatoryInfo" placeholder="Ex: Visite nossa loja na Rua Principal, 123" tooltipText="Qual ação o ouvinte deve tomar? A IA incluirá esta chamada para ação de forma clara e direta no final do roteiro." />;
            case 'mandatoryInfo': return <InputStep title="Alguma informação obrigatória?" field="mandatoryInfo" nextStep="style" placeholder="Ex: Promoção válida até dia 30, beba com moderação" isTextArea tooltipText="Informações que precisam obrigatoriamente aparecer (endereço, telefone, regras, etc.). A IA garantirá que nada seja esquecido." />;
            case 'style': return <StyleStep />;
            case 'generating': return <GeneratingStep />;
            case 'result': return <ResultView />;
        }
    };
    
    const InputStep = ({ title, field, nextStep, placeholder, isTextArea = false, tooltipText }) => {
        const fieldValue = brief[field];
        const isDisabled = !fieldValue || (typeof fieldValue === 'string' && fieldValue.trim() === '');
        return (
            <div>
                <div className="flex items-center mb-4">
                    <label className="text-lg font-semibold text-slate-300">{title}</label>
                    <InfoIcon text={tooltipText} />
                </div>
                {isTextArea ? (
                     <textarea 
                        value={brief[field] || ''}
                        onChange={e => setBrief(prev => ({...prev, [field]: e.target.value}))}
                        placeholder={placeholder}
                        rows={3}
                        className="w-full bg-slate-900 border border-slate-700 rounded-md p-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-lg resize-y"
                        autoFocus
                    />
                ) : (
                    <input 
                        type="text"
                        value={brief[field] || ''}
                        onChange={e => setBrief(prev => ({...prev, [field]: e.target.value}))}
                        placeholder={placeholder}
                        className="w-full bg-slate-900 border border-slate-700 rounded-md p-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-lg"
                        autoFocus
                        onKeyDown={(e) => { if (e.key === 'Enter' && !isDisabled) setStep(nextStep) }}
                    />
                )}
                <button onClick={() => setStep(nextStep)} disabled={isDisabled} className="mt-6 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 px-6 rounded-md transition-colors w-full disabled:bg-slate-600 disabled:cursor-not-allowed">Próximo</button>
            </div>
        );
    };

    const ObjectiveStep = () => (
        <div>
            <div className="flex items-center mb-4">
                <label className="text-lg font-semibold text-slate-300">Qual é o principal objetivo do spot?</label>
                <InfoIcon text="Defina o objetivo principal. A IA moldará a estrutura e o tone do roteiro para alcançar esta meta (vender, informar, etc.)." />
            </div>
            <div className="grid grid-cols-2 gap-3">
                 {OBJECTIVES.map(obj => (
                    <button key={obj} onClick={() => { setBrief(p => ({...p, objective: obj})); setStep('audience') }} className={`p-4 h-full rounded-md border-2 transition-colors text-center font-semibold ${brief.objective === obj ? 'bg-cyan-500 border-cyan-500 text-slate-900' : 'bg-slate-700 border-slate-700 hover:border-cyan-600'}`}>
                        {obj}
                    </button>
                ))}
            </div>
        </div>
    );

    const StyleStep = () => {
        const isGenerateDisabled = !brief.tone || brief.tone.trim() === '' || typeof brief.duration !== 'number' || brief.duration <= 0;

        return (
            <div className="space-y-6">
                <div>
                    <div className="flex items-center mb-4">
                        <label className="text-lg font-semibold text-slate-300">Qual tom de voz o spot deve ter?</label>
                        <InfoIcon text="Qual sentimento o spot deve transmitir? A IA usará essa escolha para definir o humor, o ritmo e o vocabulário do roteiro." />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {TONES.map(tone => (
                            <button key={tone} onClick={() => setBrief(p => ({...p, tone}))} className={`p-4 rounded-md border-2 transition-colors text-center font-semibold ${brief.tone === tone ? 'bg-cyan-500 border-cyan-500 text-slate-900' : 'bg-slate-700 border-slate-700 hover:border-cyan-600'}`}>
                                {tone}
                            </button>
                        ))}
                    </div>
                </div>
                 <div>
                    <div className="flex items-center mb-4">
                        <label className="text-lg font-semibold text-slate-300">Qual a duração do spot?</label>
                        <InfoIcon text="A IA ajustará a quantidade de texto do roteiro para que a locução se encaixe perfeitamente na duração informada." />
                    </div>
                     <div className="flex items-center gap-2">
                        <div className="flex bg-slate-900 p-1 rounded-lg">
                            {[15, 30, 60].map(d => (
                                <button key={d} onClick={() => setBrief(p => ({...p, duration: d}))} className={`w-14 px-3 py-2 text-sm font-semibold rounded-md transition-colors ${brief.duration === d ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-700'}`}>{d}s</button>
                            ))}
                        </div>
                         <input
                            type="number"
                            value={brief.duration || ''}
                            onChange={e => setBrief(p => ({...p, duration: parseInt(e.target.value) || 0}))}
                            className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                            min="1"
                        />
                    </div>
                </div>
                <button onClick={handleGenerate} disabled={isGenerateDisabled} className="bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-6 rounded-md transition-colors w-full flex items-center justify-center gap-2 disabled:bg-slate-600 disabled:cursor-not-allowed">
                    <LightbulbIcon /> Gerar Roteiro com IA
                </button>
            </div>
        );
    };

    const IntroStep = ({ onNext, onShowExample }: { onNext: () => void; onShowExample: () => void; }) => (
        <div className="text-center">
            <h2 className="text-2xl font-bold text-cyan-400 mb-2">Briefing Instantâneo</h2>
            <p className="text-slate-400 mb-6">Vamos criar um spot incrível do zero. Responda algumas perguntas rápidas e a IA fará a mágica acontecer.</p>
            <div className="flex flex-col gap-3">
                <button onClick={onNext} className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3 px-6 rounded-md transition-colors w-full">Começar</button>
                <button onClick={onShowExample} className="bg-transparent border border-slate-600 hover:bg-slate-700 text-slate-300 font-bold py-2 px-6 rounded-md transition-colors w-full">Ver Exemplo</button>
            </div>
        </div>
    );
    
    const GeneratingStep = () => (
        <div className="text-center flex flex-col items-center justify-center h-48">
            <SpinnerIcon className="w-12 h-12 text-cyan-400" />
            <p className="mt-4 text-slate-300 font-semibold animate-pulse">Gerando roteiro, vozes e trilha...</p>
            <p className="text-sm text-slate-500">Isso pode levar alguns segundos.</p>
        </div>
    );

    const ResultView = () => result && (
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
            <h2 className="text-2xl font-bold text-cyan-400">{result.titulo}</h2>
            
            <div className="bg-slate-900 p-4 rounded-md">
                <h3 className="font-semibold text-slate-300 mb-2">Roteiro Gerado:</h3>
                <p className="text-slate-400 whitespace-pre-wrap">{result.roteiro}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-900 p-4 rounded-md">
                    <h3 className="font-semibold text-slate-300 mb-2">Vozes Sugeridas:</h3>
                    {result.vozes.map((v, i) => (
                       <div key={i} className="text-sm text-slate-400 border-t border-slate-700 pt-2 mt-2 first:mt-0 first:border-t-0 first:pt-0">
                           <p><span className="font-semibold text-slate-300">{v.papel}:</span> {v.genero}, {v.estilo}, {v.tom}</p>
                       </div>
                    ))}
                </div>
                <div className="bg-slate-900 p-4 rounded-md">
                    <h3 className="font-semibold text-slate-300 mb-2">Trilha Sonora:</h3>
                    <p className="text-sm text-slate-400">{result.trilha}</p>
                </div>
            </div>
            
            <div className="flex gap-4 pt-4 border-t border-slate-700">
                <button onClick={handleGenerate} className="flex-1 flex items-center justify-center gap-2 bg-slate-600 hover:bg-slate-500 text-white font-bold py-3 px-4 rounded-md transition-colors">
                    <ResetIcon /> Gerar Outro
                </button>
                <button onClick={handleApply} className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-4 rounded-md transition-colors">
                    <CheckIcon /> Usar no SpotStudio
                </button>
            </div>
        </div>
    );
    
    if (!isOpen) return null;

    return (
        <div className={`fixed inset-0 bg-slate-900 bg-opacity-80 backdrop-blur-sm z-50 flex items-center justify-center transition-opacity duration-300 ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={handleClose}>
            <ProgressStripesStyle />
            <div className={`bg-slate-800 rounded-lg shadow-2xl w-full max-w-2xl transform transition-all duration-300 m-4 ${isAnimating ? 'scale-100 opacity-100' : 'scale-95 opacity-0'}`} onClick={e => e.stopPropagation()}>
                <div className="p-6 space-y-4">
                    {currentStepIndex >= 0 && step !== 'style' && (
                        <ProgressBar current={currentStepIndex} total={wizardSteps.length} />
                    )}
                    {error && <div className="bg-red-500/20 text-red-300 text-sm p-3 rounded-md">{error}</div>}
                    {renderStep()}
                </div>
            </div>
        </div>
    );
};