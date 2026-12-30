// Salva recordes e preferências no navegador (sem banco de dados).
const PREFIX = 'ggames:';
export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* armazenamento bloqueado: o jogo segue sem salvar */
    }
  },
};
