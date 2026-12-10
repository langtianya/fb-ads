// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import i18n, { changeUiLanguage, readSavedUiLanguage, UI_LANGUAGE_STORAGE_KEY } from './index.js';
import { enUS, zhCN } from './resources.js';

describe('renderer i18n', () => {
  beforeEach(async () => {
    localStorage.clear();
    await i18n.changeLanguage('zh-CN');
  });

  it('defaults to Chinese when no valid preference exists', () => {
    expect(readSavedUiLanguage()).toBe('zh-CN');
    localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, 'fr-FR');
    expect(readSavedUiLanguage()).toBe('zh-CN');
  });

  it('switches to English, persists the choice, and can switch back', async () => {
    await changeUiLanguage('en-US');
    expect(i18n.t('results.empty')).toBe('No execution results');
    expect(localStorage.getItem(UI_LANGUAGE_STORAGE_KEY)).toBe('en-US');
    expect(document.documentElement.lang).toBe('en-US');

    await changeUiLanguage('zh-CN');
    expect(i18n.t('results.empty')).toBe('尚无执行结果');
    expect(localStorage.getItem(UI_LANGUAGE_STORAGE_KEY)).toBe('zh-CN');
  });

  it('keeps Chinese and English resource keys in sync', () => {
    expect(flattenKeys(enUS)).toEqual(flattenKeys(zhCN));
  });
});

function flattenKeys(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === 'object' && child !== null ? flattenKeys(child, path) : [path];
  }).sort();
}
