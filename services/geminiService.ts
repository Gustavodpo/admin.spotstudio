import { GoogleGenAI, Modality, Type } from "@google/genai";
import { Gender, Style, Suggestion, VoiceConfig, VoiceItem, Rhythm, DurationAdjustmentResult, CreativeBrief, CreativeResult } from '../types';
import { STYLES } from '../constants';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const suggestionSchema = {
  type: Type.OBJECT,
  properties: {
    mode: { type: Type.STRING, enum: ["single", "dialogue"], description: "Se o roteiro é um monólogo (single) ou diálogo (dialogue)." },
    voice1: {
      type: Type.OBJECT,
      properties: {
        gender: { type: Type.STRING, enum: ["Masculino", "Feminino", "Neutro"] },
        style: { type: Type.STRING, enum: STYLES },
        tone: { type: Type.STRING, description: "Um tom de voz conciso e descritivo (ex: 'calmo e informativo', 'animado e promocional')." },
        toneIntensity: { type: Type.NUMBER, description: "A expressividade da voz em uma escala de -2 (muito contido) a 2 (muito expressivo), onde 0 é normal." },
      },
      required: ["gender", "style", "tone", "toneIntensity"]
    },
    voice2: {
      type: Type.OBJECT,
      properties: {
        gender: { type: Type.STRING, enum: ["Masculino", "Feminino", "Neutro"] },
        style: { type: Type.STRING, enum: STYLES },
        tone: { type: Type.STRING, description: "Tom de voz para o segundo locutor, se for um diálogo." },
        toneIntensity: { type: Type.NUMBER, description: "A expressividade da voz para o segundo locutor." },
      },
      required: ["gender", "style", "tone", "toneIntensity"]
    }
  },
  required: ["mode", "voice1"]
};

export async function getSuggestions(script: string): Promise<Suggestion> {
  const prompt = `Analise o roteiro a seguir para determinar se é um monólogo (single) ou um diálogo (dialogue).

**Regras de Análise de Diálogo:**
1.  **Diálogo Explícito:** Se o roteiro contiver marcadores de locutor no início das linhas (ex: "Locutor 1:", "Mulher:", "João:", etc.), considere-o um **diálogo**.
2.  **Diálogo por Alternância:** Se houver uma clara alternância de parágrafos ou linhas que sugiram falas de pessoas diferentes, mesmo sem marcadores, é um **diálogo**.
3.  **Monólogo Padrão:** Se o texto for um bloco contínuo narrado por uma única voz, sem marcadores ou alternância clara, é um **monólogo**. A presença de um único marcador genérico como "Locutor:" no início de todo o texto não o classifica como diálogo.

**Análise Nuançada para Sugestão de Voz:**
Além da análise de monólogo/diálogo, faça uma leitura aprofundada do roteiro para inferir:
1.  **Tom Emocional Dominante:** Qual a emoção central ou o arco emocional do texto? (e.g., 'otimista', 'sério', 'entusiasmado', 'confiante', 'relaxante', 'urgente', 'dramático', 'divertido').
2.  **Ritmo de Leitura Sugerido:** Como o roteiro deve ser lido em termos de velocidade, cadência e pausas? (e.g., 'rápido e direto', 'lento e contemplativo', 'variado e dinâmico', 'pausado para impacto').
3.  **Características Implícitas do Público-Alvo:** Embora não explicitamente informado, que tipo de público este roteiro parece querer alcançar através de sua linguagem, vocabulário e conteúdo? (e.g., 'jovens, antenados', 'famílias', 'profissionais experientes', 'crianças', 'consumidores de varejo').

Com base em **TODAS** essas inferências e na sua análise de monólogo/diálogo, gere as sugestões de voz:
- Para **diálogo**, forneça sugestões para 'voice1' e 'voice2'.
- Para **monólogo**, forneça sugestão apenas para 'voice1'.

Para cada locutor, sugira:
- Gênero: "Masculino", "Feminino" ou "Neutro", escolhendo o que melhor se alinha com o público-alvo e o tom emocional inferido.
- Estilo: Um da lista [${STYLES.join(', ')}], selecionado para complementar o tom emocional e o ritmo sugerido.
- Tom: Um tom de voz conciso e descritivo (ex: 'calmo e informativo', 'animado e promocional'), que reflita o tom emocional dominante do roteiro.
- Expressividade (toneIntensity): Um valor numérico de -2 (muito contido) a 2 (muito expressivo), onde 0 é normal. Ajuste-o para alinhar com a intensidade emocional e o ritmo de leitura sugerido.

Responda **APENAS** com o objeto JSON.

Roteiro:
---
${script}
---`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-pro',
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: suggestionSchema,
    },
  });

  const jsonText = response.text.trim();
  return JSON.parse(jsonText) as Suggestion;
}

const STYLE_RHYTHM_MAP: Partial<Record<Style, string>> = {
  "Conversacional": "natural e fluído",
  "Sério": "sério e pausado",
  "Emocional": "emotivo com pausas expressivas",
  "Noticioso": "informativo e direto",
  "Anunciante Clássico": "clássico e marcante",
  "Jovem Dinâmico": "dinâmico e conversado",
  "Institucional": "corporativo e claro",
  "Storytelling": "envolvente com pausas dramáticas",
  "Promoção/Retail": "rápido e promocional",
  "Sussurrado": "suave e próximo ao microfone",
  "Alto Impacto": "forte e rápido",
  "Caricato": "exagerado e cômico",
  "Documentário": "calmo e informativo",
  "Infantil": "lúdico e animado",
  "Varejo Animado": "muito rápido e energético",
  "Sarcástico": "irônico e com intenção",
  "Dramático": "intenso e emotivo",
  "Informativo Técnico": "preciso e didático",
  "Urgente": "rápido e enfático",
  "Poético": "lírico e cadenciado",
  "Épico": "grandioso e imponente",
  "Robótico": "mecanizado e sem emoção",
  "Relaxante": "muito calmo e suave",
  "Educacional": "claro e didático",
};


export async function generateAudioChunk(
  scriptChunk: string,
  voiceConfig: VoiceConfig,
  voice: VoiceItem,
): Promise<string> {
    const model = "gemini-2.5-flash-preview-tts";
    const intensityMap: { [key: number]: string } = {
        '-2': 'muito contido',
        '-1': 'contido',
        '0': 'normal',
        '1': 'expressivo',
        '2': 'muito expressivo',
    };

    const intensityDescription = intensityMap[voiceConfig.toneIntensity ?? 0] || 'normal';
    const rhythmInstruction = STYLE_RHYTHM_MAP[voiceConfig.style] || "natural e claro";
    
    const instruction = `Aja como um locutor profissional em um estúdio. Entregue uma narração com qualidade de áudio de estúdio, pronta para mixagem. A locução deve ser fluida, com o mesmo timbre e volume consistentes do início ao fim. Tom: ${voiceConfig.tone}. Expressividade: ${intensityDescription}. Ritmo: ${rhythmInstruction}.`;
    
    const textPrompt = `${instruction}: ${scriptChunk}`;

    const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: textPrompt }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: {
                        voiceName: voice.apiName,
                    },
                },
            }
        }
    });

    if (response.promptFeedback?.blockReason) {
        throw new Error(`O trecho "${scriptChunk.substring(0, 20)}..." foi bloqueado por razões de segurança: ${response.promptFeedback.blockReason}`);
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        console.error("API Response without audio data:", JSON.stringify(response, null, 2));
        throw new Error("A API não retornou dados de áudio para o trecho.");
    }
    return base64Audio;
}


export async function generatePreviewAudio(
  voiceConfig: VoiceConfig,
  voice: VoiceItem,
): Promise<string> {
    if (!voice) throw new Error("Voz não fornecida para a prévia.");

    const model = "gemini-2.5-flash-preview-tts";
    
    const previewScript = `Esta é uma prévia da minha voz no estilo ${voiceConfig.style}.`;
    const instruction = `Narração com qualidade de estúdio, tom claro e amigável.`;
    
    const textPrompt = `${instruction}: ${previewScript}`;

    const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: textPrompt }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: {
                    prebuiltVoiceConfig: {
                        voiceName: voice.apiName,
                    },
                },
            }
        }
    });

    if (response.promptFeedback?.blockReason) {
        throw new Error(`A prévia de áudio foi bloqueada por razões de segurança: ${response.promptFeedback.blockReason}`);
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        console.error("API Response without preview audio data:", JSON.stringify(response, null, 2));
        throw new Error("A API não retornou dados de áudio para a prévia. Se o erro persistir, tente alterar o estilo de voz.");
    }
    return base64Audio;
}

export async function generateSampleAudio(voice: VoiceItem): Promise<string> {
    const model = "gemini-2.5-flash-preview-tts";
    const script = "No Spot Studio ouça uma amostra da minha voz";
    const instruction = `Narração com qualidade de estúdio, tom amigável e claro.`;
    
    const textPrompt = `${instruction}: ${script}`;
    
    const response = await ai.models.generateContent({
        model,
        contents: [{ parts: [{ text: textPrompt }] }],
        config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.apiName } }
            }
        }
    });

    if (response.promptFeedback?.blockReason) {
        throw new Error(`A amostra de áudio foi bloqueada por razões de segurança: ${response.promptFeedback.blockReason}`);
    }

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
        console.error("API Response without sample audio data:", JSON.stringify(response, null, 2));
        throw new Error("A API não retornou dados de áudio para a amostra.");
    }
    return base64Audio;
}

const WPM_MAPPING: Record<Rhythm, number> = {
  'lento': 120, // words per minute
  'normal': 150,
  'rápido': 180,
  'varejo_turbo': 210,
};

export async function ajustarDuracaoSpot(
  script: string,
  desiredDuration: number, // in seconds
  rhythm: Rhythm
): Promise<DurationAdjustmentResult> {
  const wordCount = script.trim().split(/\s+/).filter(Boolean).length;
  const wordsPerMinute = WPM_MAPPING[rhythm];
  const wordsPerSecond = wordsPerMinute / 60;
  const estimatedDuration = Math.round(wordCount / wordsPerSecond);

  const targetWordCount = Math.round(desiredDuration * wordsPerSecond);

  let status: 'ok' | 'longo' | 'curto';
  const tolerance = 0.10; // 10% tolerance
  if (estimatedDuration > desiredDuration * (1 + tolerance)) {
    status = 'longo';
  } else if (estimatedDuration < desiredDuration * (1 - tolerance)) {
    status = 'curto';
  } else {
    status = 'ok';
  }
  
  if (status === 'ok') {
      return {
          wordCount,
          estimatedDuration,
          status,
          suggestion: script,
      };
  }

  const action = status === 'longo' ? 'resumir' : 'expandir';
  
  const prompt = `
    Você é um redator publicitário experiente, especialista em ajustar roteiros para tempos de locução exatos.
    Sua tarefa é ajustar o seguinte roteiro de spot de rádio para que ele tenha **exatamente** ${desiredDuration} segundos de duração quando lido em um ritmo de locução '${rhythm}'.
    O roteiro ajustado deve ter aproximadamente ${targetWordCount} palavras.

    **REGRAS CRÍTICAS:**
    1.  **PRECISÃO É FUNDAMENTAL:** O objetivo principal é que o roteiro se encaixe perfeitamente no tempo solicitado. Faça os cortes ou adições necessários para atingir a meta de palavras.
    2.  **NÃO ALTERE A ESSÊNCIA:** Mantenha a mensagem central, o tom e as informações cruciais do roteiro original.
    3.  **PROTEJA INFORMAÇÕES-CHAVE:** **NÃO ALTERE** nomes de marcas, produtos, ofertas, preços, datas, endereços, telefones ou CTAs (chamadas para ação, ex: "compre agora", "visite nosso site").
    4.  **EDIÇÃO INTELIGENTE:** Se precisar ${action}, foque em adjetivos, frases de preenchimento ou descrições menos essenciais. Seja sutil.
    5.  **SAÍDA LIMPA:** Responda **APENAS** com o texto do roteiro ajustado, sem nenhuma outra formatação, comentário, ou introdução.

    **Roteiro Original:**
    ---
    ${script}
    ---
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-pro',
    contents: prompt,
  });

  const suggestion = response.text.trim();

  return {
    wordCount,
    estimatedDuration,
    status,
    suggestion,
  };
}


const creativeResultSchema = {
    type: Type.OBJECT,
    properties: {
        titulo: { type: Type.STRING, description: 'Um título criativo e curto para o spot.' },
        roteiro: { type: Type.STRING, description: `O roteiro completo do spot. Use "[Locutor 1]:" e "[Locutor 2]:" para diálogos, ou apenas o texto para monólogos.` },
        vozes: {
            type: Type.ARRAY,
            description: 'Uma lista de sugestões de voz. Use um item para monólogo e dois para diálogo.',
            items: {
                type: Type.OBJECT,
                properties: {
                    papel: { type: Type.STRING, enum: ['Locutor 1', 'Locutor 2', 'Locutor'], description: "O papel do locutor." },
                    genero: { type: Type.STRING, enum: ["Masculino", "Feminino", "Neutro"] },
                    estilo: { type: Type.STRING, enum: STYLES },
                    tom: { type: Type.STRING, description: "Um tom de voz conciso e descritivo (ex: 'animado e promocional')." },
                    intensidade: { type: Type.NUMBER, description: "A expressividade da voz em uma escala de 0 (normal) a 2 (muito expressivo)." },
                },
                required: ["papel", "genero", "estilo", "tom", "intensidade"],
            }
        },
        trilha: { type: Type.STRING, description: "Uma sugestão de estilo de trilha sonora (ex: 'Pop rock animado, com guitarra', 'Eletrônica calma e moderna')." }
    },
    required: ["titulo", "roteiro", "vozes", "trilha"]
};


export async function generateScriptFromBrief(brief: CreativeBrief): Promise<CreativeResult> {
    const prompt = `
      Você é um redator publicitário especialista em criar spots de rádio criativos e eficazes.
      Com base no briefing detalhado a seguir, gere um roteiro de rádio completo, sugestões de voz e uma sugestão de trilha sonora.

      **Briefing Detalhado:**
      - **Empresa/Marca:** ${brief.company}
      - **Produto/Serviço/Evento:** ${brief.product}
      - **Objetivo Principal:** ${brief.objective}
      - **Público-Alvo:** ${brief.audience}
      - **Diferencial/Mensagem Chave:** ${brief.differentiator}
      - **Chamada para Ação (CTA):** ${brief.cta}
      - **Informações Obrigatórias (endereço, telefone, site, regras):** ${brief.mandatoryInfo || 'Nenhuma.'}
      - **Tom Desejado:** ${brief.tone}
      - **Duração Desejada:** ${brief.duration} segundos.

      **REGRAS DE GERAÇÃO:**
      1.  **Roteiro:** Crie um roteiro que se encaixe na duração desejada. O roteiro DEVE incluir a "Chamada para Ação" e as "Informações Obrigatórias" de forma natural. Para diálogos, identifique as falas com "[Locutor 1]:" e "[Locutor 2]:". Para monólogos, apenas escreva o texto. Seja criativo e persuasivo, focando no "Objetivo Principal" e no "Diferencial".
      2.  **Vozes:** Sugira as configurações ideais para o(s) locutor(es). Escolha o gênero, o estilo (da lista: [${STYLES.join(', ')}]), um tom descritivo e uma intensidade (0=normal, 1=expressivo, 2=bem expressivo). Se for um diálogo, forneça duas configurações de voz. Se for monólogo, apenas uma.
      3.  **Trilha:** Descreva o tipo de música de fundo que complementaria o spot, alinhado ao "Tom Desejado".

      Responda **APENAS** com um objeto JSON que siga o schema definido.
    `;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-pro',
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: creativeResultSchema,
        },
    });

    const jsonText = response.text.trim();
    return JSON.parse(jsonText) as CreativeResult;
}