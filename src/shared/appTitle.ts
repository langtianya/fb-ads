export const APP_NAME = 'Facebook广告自动化';

export function formatVersionLabel(version: string): string {
  const clean = version.trim();
  return clean ? `v${clean}` : '';
}

export function formatAppTitle(version: string): string {
  const label = formatVersionLabel(version);
  return label ? `${APP_NAME} ${label}` : APP_NAME;
}
