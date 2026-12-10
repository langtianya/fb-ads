import { beforeEach } from 'vitest';
import i18n from '../src/renderer/i18n/index.js';

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});
