import { HistoryItem, HistoryVoiceConfig } from '../types';

const HISTORY_KEY = 'spot_history_v1';
export const MAX_HISTORY_ITEMS = 50;

export function getHistory(): HistoryItem[] {
  try {
    const stored = localStorage.getItem(HISTORY_KEY);
    if (!stored) return [];
    // Itens armazenados não contêm o blob.
    return JSON.parse(stored);
  } catch (error) {
    console.error("Failed to load history:", error);
    return [];
  }
}

export function addHistoryItem(itemData: { 
  script: string; 
  mode: 'single' | 'dialogue'; 
  voices: HistoryVoiceConfig[]; 
  blob: Blob;
  soundtrack?: { name: string; volume: number };
}): HistoryItem {
  // 1. Cria o novo item para o estado da aplicação (com o Blob ativo).
  const newItem: HistoryItem = {
    id: new Date().toISOString() + Math.random(),
    createdAt: new Date().toISOString(),
    isFavorite: false,
    ...itemData,
  };
  
  // 2. Cria uma versão do novo item sem o blob para ser salva no localStorage.
  const storableNewItem = {
    ...newItem,
    blob: undefined, // O objeto Blob não pode ser salvo diretamente.
  };
  
  // 3. Obtém o histórico atual (sem blobs) e adiciona o novo item (sem blob).
  const storedHistory = getHistory();
  const newHistoryForStorage = [storableNewItem, ...storedHistory].slice(0, MAX_HISTORY_ITEMS);
  
  // 4. Salva o histórico atualizado no localStorage.
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(newHistoryForStorage));
  } catch (error) {
    console.error("Failed to save history:", error);
    // Mesmo que o salvamento falhe, o app não irá travar.
  }

  // 5. Retorna o item com o Blob ativo para uso imediato na interface.
  return newItem;
}

export function toggleFavoriteStatus(id: string): HistoryItem[] {
  const history = getHistory();
  const itemIndex = history.findIndex(item => item.id === id);
  if (itemIndex > -1) {
    // Garante que a propriedade isFavorite exista antes de negá-la.
    history[itemIndex].isFavorite = !history[itemIndex].isFavorite;
  }
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (error) {
    console.error("Failed to save history after toggling favorite:", error);
  }
  return history;
}


export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch (error) {
    console.error("Failed to clear history:", error);
  }
}
