import type { AutomationConfig, ProxyLatencyReport } from '../../../shared/types.js';
import { NumberInput, SelectInput, TextInput } from '../../components/FormControls.js';
import { Section } from '../../components/Section.js';
import type { ProxySelectValue } from '../../hooks/useProxySettings.js';
import { ProxyLatencyIndicator } from './ProxyLatencyIndicator.js';
import { useTranslation } from 'react-i18next';

export function ProxySettingsSection({
  config,
  proxyLatency,
  proxyTesting,
  proxyTypeValue,
  onProxyChange,
  onProxyHostBlur,
  onProxyTypeChange,
  onTestProxy
}: {
  config: AutomationConfig;
  proxyLatency: ProxyLatencyReport | null;
  proxyTesting: boolean;
  proxyTypeValue: ProxySelectValue;
  onProxyChange(patch: Partial<AutomationConfig['proxy']>): void;
  onProxyHostBlur(value: string): void;
  onProxyTypeChange(value: string): void;
  onTestProxy(): void;
}) {
  const { t } = useTranslation();
  return (
    <Section title={t('settings.proxy')}>
      <div className="proxy-panel">
        <div className="proxy-top-row">
          <SelectInput
            label={t('settings.proxyType')}
            value={proxyTypeValue}
            options={[
              { label: t('settings.noProxy'), value: 'none' },
              { label: 'HTTP', value: 'http' },
              { label: 'HTTPS', value: 'https' },
              { label: 'SOCKS5', value: 'socks5' }
            ]}
            onChange={onProxyTypeChange}
          />
          <button type="button" className="proxy-test-button" onClick={onTestProxy} disabled={proxyTesting}>
            {proxyTesting ? t('settings.testing') : t('settings.test')}
          </button>
          <ProxyLatencyIndicator report={proxyLatency} testing={proxyTesting} />
        </div>
        <div className="proxy-grid">
          <TextInput
            label={t('settings.host')}
            value={config.proxy.host}
            onChange={(host) => onProxyChange({ host })}
            onBlur={onProxyHostBlur}
          />
          <NumberInput
            label={t('settings.port')}
            value={config.proxy.port}
            onChange={(port) => onProxyChange({ port })}
            emptyWhenZero
          />
          <TextInput
            label={t('settings.username')}
            value={config.proxy.username}
            onChange={(username) => onProxyChange({ username })}
          />
          <TextInput
            label={t('settings.password')}
            value={config.proxy.password}
            onChange={(password) => onProxyChange({ password })}
          />
        </div>
      </div>
    </Section>
  );
}
