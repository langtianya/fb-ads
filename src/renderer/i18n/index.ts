import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { enUS, zhCN } from './resources.js';

export type UiLanguage = 'zh-CN' | 'en-US';
export const UI_LANGUAGE_STORAGE_KEY = 'fb-ads-ui-language';

export function readSavedUiLanguage(): UiLanguage {
  try {
    return window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY) === 'en-US' ? 'en-US' : 'zh-CN';
  } catch {
    return 'zh-CN';
  }
}

export async function changeUiLanguage(language: UiLanguage): Promise<void> {
  try {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Language switching still works when storage is unavailable.
  }
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
}

const initialLanguage: UiLanguage = typeof window === 'undefined' ? 'zh-CN' : readSavedUiLanguage();

void i18n.use(initReactI18next).init({
  resources: {
    'zh-CN': { translation: zhCN },
    'en-US': { translation: enUS }
  },
  lng: initialLanguage,
  fallbackLng: 'zh-CN',
  interpolation: { escapeValue: false },
  returnNull: false
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLanguage;
}

export default i18n;
