import { Style } from './types';

export const STYLES: Style[] = [
  "Conversacional", "Sério", "Emocional", "Noticioso",
  "Anunciante Clássico", "Jovem Dinâmico", "Institucional",
  "Storytelling", "Promoção/Retail", "Sussurrado", "Alto Impacto",
  "Caricato", "Documentário", "Infantil", "Varejo Animado",
  "Sarcástico", "Dramático", "Informativo Técnico",
  "Urgente", "Poético", "Épico", "Robótico", "Relaxante", "Educacional"
];

// FIX: Add STYLE_DESCRIPTIONS for tooltips in the UI.
export const STYLE_DESCRIPTIONS: Record<Style, string> = {
  "Conversacional": "Um tom natural e amigável, como em uma conversa do dia a dia.",
  "Sério": "Uma locução formal e sóbria, ideal para comunicados importantes ou institucionais.",
  "Emocional": "Transmite sentimentos como alegria, nostalgia ou empatia, conectando-se com o ouvinte.",
  "Noticioso": "Estilo de âncora de jornal, com clareza, objetividade e um ritmo informativo.",
  "Anunciante Clássico": "A voz tradicional da publicidade, com entonação marcante e persuasiva.",
  "Jovem Dinâmico": "Uma locução energética e moderna, voltada para o público jovem.",
  "Institucional": "Tom corporativo, transmitindo confiança, credibilidade e solidez.",
  "Storytelling": "Narração envolvente de histórias, com pausas e entonações que capturam a atenção.",
  "Promoção/Retail": "Voz de varejo, animada e focada em ofertas, preços e chamadas para ação.",
  "Sussurrado": "Locução suave e próxima, criando uma sensação de intimidade e segredo.",
  "Alto Impacto": "Uma voz forte e enérgica, ideal para anúncios que precisam chamar a atenção rapidamente.",
  "Caricato": "Interpretação exagerada ou cômica, imitando personagens ou criando um tom humorístico.",
  "Documentário": "Narração séria e informativa, no estilo de documentários para TV.",
  "Infantil": "Voz doce, lúdica e animada, voltada para o público infantil.",
  "Varejo Animado": "Uma versão mais energética do estilo de promoção, com ritmo acelerado.",
  "Sarcástico": "Tom irônico e com um toque de humor ácido.",
  "Dramático": "Interpretação intensa e emotiva, como em peças de teatro ou trailers de filmes.",
  "Informativo Técnico": "Locução clara e precisa, ideal para tutoriais, vídeos explicativos ou termos técnicos.",
  "Urgente": "Um tom rápido e enfático, ideal para notícias de última hora ou promoções com tempo limitado.",
  "Poético": "Narração com ritmo e entonação líricos, adequada para poesias ou textos mais artísticos.",
  "Épico": "Voz grandiosa e imponente, como em trailers de filmes ou anúncios de grande escala.",
  "Robótico": "Locução mecanizada e sem emoção, para simular inteligência artificial ou um efeito futurista.",
  "Relaxante": "Tom suave, calmo e pausado, perfeito para meditações guiadas, ASMR ou mensagens de bem-estar.",
  "Educacional": "Voz clara e didática, como a de um professor, ideal para e-learning e tutoriais."
};


export const STYLE_INTENSITY_MAP: Record<Style, number> = {
  "Conversacional": 0,
  "Sério": -1,
  "Emocional": 1,
  "Noticioso": 0,
  "Anunciante Clássico": 1,
  "Jovem Dinâmico": 1,
  "Institucional": -1,
  "Storytelling": 0,
  "Promoção/Retail": 2,
  "Sussurrado": -2,
  "Alto Impacto": 2,
  "Caricato": 2,
  "Documentário": -1,
  "Infantil": 1,
  "Varejo Animado": 2,
  "Sarcástico": 1,
  "Dramático": 2,
  "Informativo Técnico": -1,
  "Urgente": 2,
  "Poético": 0,
  "Épico": 2,
  "Robótico": -2,
  "Relaxante": -2,
  "Educacional": -1
};

export const COMPATIBLE_STYLES: Partial<Record<Style, Style[]>> = {
  // Grupo Varejo/Energético
  "Promoção/Retail": ["Varejo Animado", "Jovem Dinâmico", "Alto Impacto", "Anunciante Clássico", "Urgente"],
  "Varejo Animado": ["Promoção/Retail", "Jovem Dinâmico", "Alto Impacto", "Urgente"],
  "Jovem Dinâmico": ["Promoção/Retail", "Varejo Animado", "Conversacional", "Sarcástico"],
  "Alto Impacto": ["Promoção/Retail", "Varejo Animado", "Dramático", "Anunciante Clássico", "Urgente", "Épico"],
  "Urgente": ["Noticioso", "Alto Impacto", "Promoção/Retail", "Varejo Animado"],

  // Grupo Corporativo/Informativo
  "Institucional": ["Sério", "Noticioso", "Documentário", "Anunciante Clássico", "Informativo Técnico", "Educacional"],
  "Sério": ["Institucional", "Noticioso", "Documentário", "Informativo Técnico", "Educacional"],
  "Noticioso": ["Institucional", "Sério", "Documentário", "Informativo Técnico", "Urgente", "Educacional"],
  "Documentário": ["Institucional", "Sério", "Noticioso", "Storytelling", "Educacional", "Épico"],
  "Informativo Técnico": ["Sério", "Noticioso", "Institucional", "Educacional", "Robótico"],
  "Educacional": ["Informativo Técnico", "Sério", "Noticioso", "Institucional", "Documentário", "Conversacional"],

  // Grupo Narrativo/Artístico
  "Storytelling": ["Conversacional", "Emocional", "Documentário", "Sussurrado", "Dramático", "Poético", "Relaxante", "Épico", "Infantil"],
  "Emocional": ["Storytelling", "Dramático", "Sussurrado", "Conversacional", "Poético", "Relaxante"],
  "Conversacional": ["Storytelling", "Jovem Dinâmico", "Infantil", "Educacional"],
  "Dramático": ["Emocional", "Alto Impacto", "Storytelling", "Sério", "Épico", "Poético"],
  "Poético": ["Storytelling", "Emocional", "Sussurrado", "Dramático", "Relaxante"],
  "Relaxante": ["Sussurrado", "Emocional", "Storytelling", "Poético"],
  "Épico": ["Dramático", "Alto Impacto", "Anunciante Clássico", "Storytelling", "Documentário"],
  
  // Grupo Característico/Único
  "Anunciante Clássico": ["Institucional", "Alto Impacto", "Sério", "Épico"],
  "Caricato": ["Sarcástico", "Infantil", "Varejo Animado"],
  "Sarcástico": ["Caricato", "Jovem Dinâmico"],
  "Sussurrado": ["Emocional", "Storytelling", "Poético", "Relaxante"],
  "Infantil": ["Caricato", "Conversacional", "Storytelling"],
  "Robótico": ["Informativo Técnico"],
};