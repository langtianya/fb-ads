import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function rendererPath(relativePath: string): string {
  return fileURLToPath(new URL(relativePath, import.meta.url));
}

function readRendererSource(relativePath: string): string {
  return readFileSync(rendererPath(relativePath), 'utf8');
}

describe('renderer App component extraction', () => {
  it('keeps phase 1 display components outside App.tsx', () => {
    const extractedModules = [
      {
        path: './components/FormControls.tsx',
        exports: ['TextInput', 'NumberInput', 'SelectInput', 'TextArea', 'CheckRow']
      },
      {
        path: './components/Metrics.tsx',
        exports: ['MetricStrip', 'Metric']
      },
      {
        path: './components/WorkspacePanelFrame.tsx',
        exports: ['WorkspacePanelFrame']
      },
      {
        path: './features/preview/PreviewPanel.tsx',
        exports: ['PreviewPanel', 'TaskTable']
      },
      {
        path: './features/preview/PreflightPanel.tsx',
        exports: ['PreflightPanel']
      },
      {
        path: './features/logs/LogPanel.tsx',
        exports: ['LogPanel']
      },
      {
        path: './features/results/ResultsPanel.tsx',
        exports: ['ResultsPanel']
      },
      {
        path: './features/account/AccountPicker.tsx',
        exports: ['MetaApiAccountPicker']
      },
      {
        path: './features/account/SourceMappingEditor.tsx',
        exports: ['SourceMappingEditor']
      },
      {
        path: './features/copy/CopyObjectControls.tsx',
        exports: ['CopyObjectControls']
      },
      {
        path: './features/proxy/ProxyLatencyIndicator.tsx',
        exports: ['ProxyLatencyIndicator']
      },
      {
        path: './features/rules/RuleTemplateFrame.tsx',
        exports: ['RuleTemplateFrame']
      },
      {
        path: './hooks/useAutomationExecution.ts',
        exports: ['useAutomationExecution']
      },
      {
        path: './hooks/useAdAccounts.ts',
        exports: ['useAdAccounts']
      },
      {
        path: './hooks/useSourceObjects.ts',
        exports: ['useSourceObjects']
      },
      {
        path: './hooks/useFacebookAuthorization.ts',
        exports: ['useFacebookAuthorization']
      },
      {
        path: './hooks/useConfigProfiles.ts',
        exports: ['useConfigProfiles']
      },
      {
        path: './hooks/useProxySettings.ts',
        exports: ['useProxySettings', 'formatProxyQueryLogMessage']
      },
      {
        path: './components/Section.tsx',
        exports: ['Section']
      },
      {
        path: './features/account/adAccountFormatting.ts',
        exports: ['formatAdAccountLabel']
      },
      {
        path: './features/settings/MetaMarketingApiSection.tsx',
        exports: ['MetaMarketingApiSection']
      },
      {
        path: './features/settings/ExecutionModeSection.tsx',
        exports: ['ExecutionModeSection']
      },
      {
        path: './features/settings/BudgetScheduleSection.tsx',
        exports: ['BudgetScheduleSection']
      },
      {
        path: './features/proxy/ProxySettingsSection.tsx',
        exports: ['ProxySettingsSection']
      },
      {
        path: './features/cockpit/CockpitPanel.tsx',
        exports: ['CockpitPanel']
      },
      {
        path: './features/workspace/WorkspaceContentPanel.tsx',
        exports: ['WorkspaceContentPanel']
      },
      {
        path: './features/workspace/WorkspaceArea.tsx',
        exports: ['WorkspaceArea']
      }
    ];

    const appSource = readRendererSource('./App.tsx');
    for (const module of extractedModules) {
      expect(existsSync(rendererPath(module.path)), `${module.path} should exist`).toBe(true);
      const moduleSource = readRendererSource(module.path);
      for (const exportedName of module.exports) {
        expect(moduleSource).toMatch(new RegExp(`export function ${exportedName}[(<]`));
        expect(appSource).not.toMatch(new RegExp(`(?:export\\s+)?function ${exportedName}[(<]`));
      }
    }
  });

  it('keeps App.tsx as a small composition shell', () => {
    const appSource = readRendererSource('./App.tsx');

    expect(appSource.split(/\r?\n/).length).toBeLessThanOrEqual(300);
    expect(appSource).not.toContain('<Section title=');
    expect(appSource).not.toContain('className="toolbar"');
    expect(appSource).not.toContain('className="proxy-panel"');
  });
});
