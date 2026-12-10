import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RuleTemplate, SavedRuleTemplate } from '../../shared/types.js';
import { stripRuleNotificationRecipientsFromActionJson } from '../../shared/ruleActionSpec.js';

export const RULE_TEMPLATES_FILE = 'rule-templates.json';

interface RuleTemplateStore {
  templates: SavedRuleTemplate[];
}

export async function loadSavedRuleTemplates(dir: string): Promise<SavedRuleTemplate[]> {
  try {
    const raw = await readFile(getRuleTemplatesFilePath(dir), 'utf8');
    const parsed = JSON.parse(stripJsonBom(raw)) as Partial<RuleTemplateStore>;
    return Array.isArray(parsed.templates)
      ? parsed.templates.map((item) => sanitizeSavedRuleTemplate(item)).filter(isSavedRuleTemplate)
      : [];
  } catch (error) {
    if (isMissingFileError(error)) {
      return [];
    }
    return [];
  }
}

export async function saveRuleTemplate(dir: string, template: RuleTemplate): Promise<SavedRuleTemplate> {
  const templates = await loadSavedRuleTemplates(dir);
  const name = template.name.trim();
  const existing = templates.find((item) => item.name === name);
  const id = existing?.id ?? buildRuleTemplateId(name);
  const saved: SavedRuleTemplate = {
    id,
    name,
    updatedAt: new Date().toISOString(),
    template: sanitizeRuleTemplate({ ...template, id, name })
  };
  const nextTemplates = existing
    ? templates.map((item) => item.id === existing.id ? saved : item)
    : [saved, ...templates];

  await writeRuleTemplateStore(dir, { templates: nextTemplates });
  return saved;
}

function sanitizeSavedRuleTemplate(value: SavedRuleTemplate): SavedRuleTemplate {
  return {
    ...value,
    name: String(value.name ?? '').trim(),
    template: sanitizeRuleTemplate(value.template)
  };
}

function sanitizeRuleTemplate(template: RuleTemplate): RuleTemplate {
  return {
    ...template,
    name: String(template.name ?? '').trim(),
    actionJson: stripRuleNotificationRecipientsFromActionJson(String(template.actionJson ?? '{}'))
  };
}

function isSavedRuleTemplate(value: SavedRuleTemplate): boolean {
  return Boolean(value.id && value.name && value.template);
}

function getRuleTemplatesFilePath(dir: string): string {
  return join(dir, RULE_TEMPLATES_FILE);
}

function buildRuleTemplateId(name: string): string {
  return `${Date.now()}-${hashRuleTemplateName(name)}`;
}

function hashRuleTemplateName(value: string): string {
  let hash = 0;
  for (const char of value) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return hash.toString(36);
}

async function writeRuleTemplateStore(dir: string, store: RuleTemplateStore): Promise<void> {
  await mkdir(dir, { recursive: true });
  await writeFile(getRuleTemplatesFilePath(dir), `${JSON.stringify(store, null, 2)}\n`, 'utf8');
}

function stripJsonBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}
