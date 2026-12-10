export function stripRuleNotificationRecipientsFromActionJson(actionJson: string): string {
  try {
    return JSON.stringify(stripRuleNotificationRecipients(JSON.parse(actionJson) as unknown), null, 2);
  } catch {
    return actionJson;
  }
}

export function withRuleNotificationRecipient(
  executionSpec: unknown,
  facebookUserId: string
): Record<string, unknown> {
  const spec = stripRuleNotificationRecipients(executionSpec);
  const recipientId = facebookUserId.trim();

  if (!recipientId) {
    return spec;
  }

  const executionOptions = Array.isArray(spec.execution_options) ? spec.execution_options : [];
  return {
    ...spec,
    execution_options: [
      ...executionOptions,
      {
        field: 'user_ids',
        value: [recipientId]
      }
    ]
  };
}

function stripRuleNotificationRecipients(executionSpec: unknown): Record<string, unknown> {
  if (!isRecord(executionSpec)) {
    return {};
  }

  const nextSpec: Record<string, unknown> = { ...executionSpec };
  if (!Array.isArray(nextSpec.execution_options)) {
    delete nextSpec.execution_options;
    return nextSpec;
  }

  const executionOptions = nextSpec.execution_options.filter((option) => !isUserIdsExecutionOption(option));
  if (executionOptions.length > 0) {
    nextSpec.execution_options = executionOptions;
  } else {
    delete nextSpec.execution_options;
  }
  return nextSpec;
}

function isUserIdsExecutionOption(value: unknown): boolean {
  return isRecord(value) && value.field === 'user_ids';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
