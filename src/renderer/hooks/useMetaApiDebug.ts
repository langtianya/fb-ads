import { useEffect, useState } from 'react';
import type { ExternalGraphApiStatus, MetaApiDebugEntry } from '../../shared/types.js';

export function useMetaApiDebug() {
  const [metaApiDebugEntries, setMetaApiDebugEntries] = useState<MetaApiDebugEntry[]>([]);
  const [externalGraphApiStatus, setExternalGraphApiStatus] = useState<ExternalGraphApiStatus>({
    kind: 'disabled',
    port: null,
    error: ''
  });
  useEffect(() => {
    const removeDebugListener = window.fbAdsAutomation.onMetaApiDebugEntry((entry) => {
      setMetaApiDebugEntries((current) => [...current, entry]);
    });
    const removeStatusListener = window.fbAdsAutomation.onExternalGraphApiStatus(setExternalGraphApiStatus);
    void window.fbAdsAutomation.getExternalGraphApiStatus().then(setExternalGraphApiStatus);
    return () => {
      removeDebugListener();
      removeStatusListener();
    };
  }, []);
  return {
    metaApiDebugEntries,
    externalGraphApiStatus,
    clearMetaApiDebugEntries: () => setMetaApiDebugEntries([])
  };
}
