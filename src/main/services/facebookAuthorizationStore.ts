import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  FacebookAuthorizationState,
  FacebookOAuthResult
} from '../../shared/types.js';

export const FACEBOOK_AUTHORIZATION_FILE = 'facebook-authorization.json';

export async function loadFacebookAuthorization(
  userDataDir: string
): Promise<FacebookAuthorizationState | null> {
  let raw: string;
  try {
    raw = await readFile(getAuthorizationFilePath(userDataDir), 'utf8');
  } catch (error) {
    if (!isMissingFileError(error)) {
      throw error;
    }
    return null;
  }

  try {
    return validateFacebookAuthorizationState(JSON.parse(raw));
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }
    throw error;
  }
}

export async function saveFacebookAuthorization(
  userDataDir: string,
  state: FacebookAuthorizationState
): Promise<void> {
  const storedState: FacebookAuthorizationState = {
    accessToken: state.accessToken,
    accessTokenExpiresAt: state.accessTokenExpiresAt,
    facebookUserId: state.facebookUserId,
    facebookUserName: state.facebookUserName
  };
  const authorizationFilePath = getAuthorizationFilePath(userDataDir);
  const temporaryFilePath = join(
    userDataDir,
    `.${FACEBOOK_AUTHORIZATION_FILE}.${randomUUID()}.tmp`
  );

  await mkdir(userDataDir, { recursive: true });
  try {
    await writeFile(
      temporaryFilePath,
      `${JSON.stringify(storedState, null, 2)}\n`,
      { encoding: 'utf8', mode: 0o600 }
    );
    await rename(temporaryFilePath, authorizationFilePath);
  } catch (error) {
    try {
      await removeFileIfPresent(temporaryFilePath);
    } catch {
      // 尽力清理后，继续保留原始保存失败原因。
    }
    throw error;
  }
}

export async function clearFacebookAuthorization(userDataDir: string): Promise<void> {
  try {
    await unlink(getAuthorizationFilePath(userDataDir));
  } catch (error) {
    if (!isMissingFileError(error)) {
      throw error;
    }
  }
}

export function toFacebookAuthorizationState(
  result: FacebookOAuthResult
): FacebookAuthorizationState | null {
  if (!result.success) {
    return null;
  }

  return validateFacebookAuthorizationState({
    accessToken: result.accessToken,
    accessTokenExpiresAt: result.expiresAt ?? '',
    facebookUserId: result.facebookUserId,
    facebookUserName: result.facebookUserName
  });
}

function getAuthorizationFilePath(userDataDir: string): string {
  return join(userDataDir, FACEBOOK_AUTHORIZATION_FILE);
}

function validateFacebookAuthorizationState(
  value: unknown
): FacebookAuthorizationState | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const {
    accessToken,
    accessTokenExpiresAt,
    facebookUserId,
    facebookUserName
  } = value as Record<string, unknown>;
  if (
    !isNonEmptyString(accessToken) ||
    !(accessTokenExpiresAt === '' || isValidDateString(accessTokenExpiresAt)) ||
    !isNonEmptyString(facebookUserId) ||
    !isNonEmptyString(facebookUserName)
  ) {
    return null;
  }

  return {
    accessToken,
    accessTokenExpiresAt,
    facebookUserId,
    facebookUserName
  };
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim());
}

function isValidDateString(value: unknown): value is string {
  return isNonEmptyString(value) && !Number.isNaN(Date.parse(value));
}

function isMissingFileError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

async function removeFileIfPresent(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (error) {
    if (!isMissingFileError(error)) {
      throw error;
    }
  }
}
