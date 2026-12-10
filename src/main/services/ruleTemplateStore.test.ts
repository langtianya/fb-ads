import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultAutomationConfig } from '../../shared/defaultConfig.js';
import { loadSavedRuleTemplates, RULE_TEMPLATES_FILE, saveRuleTemplate } from './ruleTemplateStore.js';

let tempDirs: string[] = [];

afterEach(async () => {
  for (const dir of tempDirs) {
    await rm(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'fb-ads-rule-templates-'));
  tempDirs.push(dir);
  return dir;
}

describe('ruleTemplateStore', () => {
  it('saves and loads rule templates by rule name', async () => {
    const dir = await makeTempDir();
    const template = {
      ...defaultAutomationConfig().ruleTemplate,
      name: '花费过高自动关闭',
      applyLevel: 'adset' as const,
      actionJson: JSON.stringify({ execution_type: 'PAUSE' }, null, 2)
    };

    const saved = await saveRuleTemplate(dir, template);
    const templates = await loadSavedRuleTemplates(dir);

    expect(saved.name).toBe('花费过高自动关闭');
    expect(saved.template.id).toBe(saved.id);
    expect(templates).toHaveLength(1);
    expect(templates[0]).toMatchObject({
      id: saved.id,
      name: '花费过高自动关闭',
      template: {
        ...template,
        id: saved.id
      }
    });
  });

  it('updates an existing saved rule instead of adding a duplicate', async () => {
    const dir = await makeTempDir();
    const first = await saveRuleTemplate(dir, {
      ...defaultAutomationConfig().ruleTemplate,
      name: '花费过高自动关闭',
      conditionsJson: JSON.stringify({ filters: [{ field: 'spent', operator: 'GREATER_THAN', value: 200 }] })
    });

    const second = await saveRuleTemplate(dir, {
      ...defaultAutomationConfig().ruleTemplate,
      name: '花费过高自动关闭',
      conditionsJson: JSON.stringify({ filters: [{ field: 'spent', operator: 'GREATER_THAN', value: 300 }] })
    });
    const templates = await loadSavedRuleTemplates(dir);

    expect(second.id).toBe(first.id);
    expect(templates).toHaveLength(1);
    expect(templates[0]?.template.conditionsJson).toContain('300');
  });

  it('does not persist fixed Facebook notification recipients', async () => {
    const dir = await makeTempDir();
    const saved = await saveRuleTemplate(dir, {
      ...defaultAutomationConfig().ruleTemplate,
      name: '通知规则',
      actionJson: JSON.stringify(
        {
          execution_type: 'PAUSE',
          execution_options: [
            { field: 'user_ids', value: ['old-facebook-user'] },
            { field: 'other_option', value: 'kept' }
          ]
        },
        null,
        2
      )
    });
    const stored = JSON.parse(await readFile(join(dir, RULE_TEMPLATES_FILE), 'utf8')) as {
      templates: Array<{ template: { actionJson: string } }>;
    };

    expect(JSON.parse(saved.template.actionJson)).toEqual({
      execution_type: 'PAUSE',
      execution_options: [
        { field: 'other_option', value: 'kept' }
      ]
    });
    expect(JSON.parse(stored.templates[0]?.template.actionJson ?? '')).toEqual({
      execution_type: 'PAUSE',
      execution_options: [
        { field: 'other_option', value: 'kept' }
      ]
    });
  });
});
