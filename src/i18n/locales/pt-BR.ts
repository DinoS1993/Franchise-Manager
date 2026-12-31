import type { LocaleBundle } from '../types';
import pt from './pt';

/**
 * Brazilian Portuguese (`pt-BR`) locale pack.
 * Inherits 100% key/pattern parity from `pt` and localizes terminology for Brazil
 * (Elenco, Técnico, Gol, Configurações, Carregando, Vibração, Compartilhar).
 */
const ptBR: LocaleBundle = {
  code: 'pt-BR',
  ui: {
    ...pt.ui,
    'app.title': 'Franchise Manager — Clube Multiesportivo PWA',
    'app.entering': 'Entrando na Arena Franchise…',
    'app.defaultEnglishNote': 'Padrão: inglês · Aplicado na hora em todas as telas',
    'nav.roster': 'Elenco',
    'header.syncing': 'Sincronizando…',
    'header.nextEnergy': '+1 Energia em {time} · Toque para recarregar com anúncio',
    'header.settingsAria': 'Configurações do clube e sincronização',
    'header.settingsTitle': 'Configurações do Clube & Sync',
    'header.languageDesc': 'Tradução completa imediata para Europa, Brasil, chinês e japonês.',
    'header.on': 'ATIVADO',
    'header.off': 'DESATIVADO',
    'header.linkGoogle': 'Vincular conta Google',
    'header.resetDesc': 'Apaga o progresso atual e abre o Estúdio de Escudo.',
    'onboarding.eyebrow': 'Estúdio Multiesportivo · 8 Modalidades Desbloqueáveis',
  },
  phrases: {
    ...pt.phrases,
    'Squad': 'Elenco',
    'Haptics': 'Vibração',
    'Camera Shake': 'Tremer Câmera',
    'Cam Shake': 'Tremer Câmera',
    'Smart Reminders': 'Lembretes',
    'Offline · Syncs Automatically': 'Offline · Sincroniza Automaticamente',
    'Share': 'Compartilhar',
    'Share Card': 'Compartilhar Card',
    'Play Games': 'Play Games',
    'Sync Achievements': 'Sincronizar Conquistas',
    'Sign In': 'Entrar',
    'Signed In': 'Conectado',
    '3D Model': 'Modelo 3D',
    'Artwork': 'Arte',
  },
  patterns: {
    ...pt.patterns,
  },
};

export default ptBR;
