// Ads Manager 复制弹窗中的“原帖/已有互动数据”checkbox 定位 helper。
// 优先按 checkbox 的可访问名称、aria-labelledby、label 和邻近文本识别。
// 如果账号语言未覆盖，且弹窗里只有一个已勾选 checkbox，则把它作为兜底候选；
// 其他模糊情况返回 null，让调用方停止而不是猜。

const ORIGINAL_POST_REUSE =
  /(existing.*(reactions|comments|shares)|istniejące.*(reakcje|komentarze|udostępnienia)|istniejace.*(reakcje|komentarze|udostepnienia)|现有.*(互动|回应|评论|分享)|心情|评论|分享|原帖|original post|social proof)/i;

async function findOriginalPostReuseCheckbox(dialog) {
  const checkboxes = dialog.locator('[role="checkbox"], input[type="checkbox"]');
  const candidates = [];
  const count = await checkboxes.count().catch(() => 0);

  for (let index = 0; index < count; index += 1) {
    const checkbox = checkboxes.nth(index);
    if (!await checkbox.isVisible().catch(() => false)) {
      continue;
    }
    const disabled = await checkbox.evaluate((element) =>
      element instanceof HTMLInputElement
        ? element.disabled
        : element.getAttribute('aria-disabled') === 'true'
    ).catch(() => false);
    if (disabled) {
      continue;
    }
    const candidateText = await readCheckboxCandidateText(checkbox);
    candidates.push({
      checkbox,
      checked: await isChecked(checkbox),
      candidateText
    });
  }

  const namedCandidate = candidates.find((candidate) => isOriginalPostReuseText(candidate.candidateText));
  if (namedCandidate) {
    return namedCandidate.checkbox;
  }

  const checkedCandidates = candidates.filter((candidate) => candidate.checked);
  return checkedCandidates.length === 1 ? checkedCandidates[0].checkbox : null;
}

async function readCheckboxCandidateText(checkbox) {
  return checkbox.evaluate((element) => {
    const directText = [
      element.getAttribute('aria-label') || '',
      element.getAttribute('title') || ''
    ];
    const labelledByText = (element.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.innerText || document.getElementById(id)?.textContent || '')
      .join(' ');
    const labelText = element instanceof HTMLInputElement && element.labels
      ? Array.from(element.labels).map((label) => label.innerText || label.textContent || '').join(' ')
      : '';
    const rowText = element.closest('label, div[role="checkbox"], div, li')?.textContent || '';
    const parentText = element.parentElement?.textContent || '';
    return [...directText, labelledByText, labelText, rowText, parentText].join(' ');
  }).catch(() => '');
}

function isOriginalPostReuseText(text) {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return ORIGINAL_POST_REUSE.test(text) ||
    /(existing.*(reactions|comments|shares)|istniejace.*(reakcje|komentarze|udostepnienia)|现有.*(互动|回应|评论|分享)|心情|评论|分享|原帖|original post|social proof)/i.test(normalized);
}

async function isChecked(locator) {
  const checked = await locator.isChecked().catch(() => null);
  if (checked !== null) {
    return checked;
  }
  return locator.evaluate((element) =>
    element.getAttribute('aria-checked') === 'true' ||
    (element instanceof HTMLInputElement && element.checked)
  ).catch(() => false);
}

module.exports = {
  findOriginalPostReuseCheckbox,
  isOriginalPostReuseText
};
