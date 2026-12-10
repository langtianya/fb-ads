/// <reference types="vite/client" />

import type { FbAdsAutomationApi } from '../preload/preload.js';

declare global {
  const __APP_VERSION__: string;

  interface Window {
    fbAdsAutomation: FbAdsAutomationApi;
  }
}
