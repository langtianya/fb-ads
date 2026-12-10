import {
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  FacebookAuthorizationState,
  FacebookOAuthResult
} from '../../shared/types.js';
import {
  FACEBOOK_AUTHORIZATION_FILE,
  clearFacebookAuthorization,
  loadFacebookAuthorization,
  saveFacebookAuthorization,
  toFacebookAuthorizationState
} from './facebookAuthorizationStore.js';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    readFile: vi.fn(actual.readFile),
    rename: vi.fn(actual.rename),
    writeFile: vi.fn(actual.writeFile)
  };
});

const validState: FacebookAuthorizationState = {
  accessToken: 'long-token',
  accessTokenExpiresAt: '2026-08-11T06:48:49.349Z',
  facebookUserId: 'user-1',
  facebookUserName: 'Ada Account'
};

const successfulResult: FacebookOAuthResult = {
  success: true,
  status: 'connected',
  accessToken: validState.accessToken,
  expiresAt: validState.accessTokenExpiresAt,
  facebookUserId: validState.facebookUserId,
  facebookUserName: validState.facebookUserName,
  grantedScopes: ['ads_read', 'ads_management']
};

let tempDirs: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(async () => {
  for (const dir of tempDirs) {
    await rm(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'fb-ads-authorization-'));
  tempDirs.push(dir);
  return dir;
}

describe('Facebook authorization storage', () => {
  it('creates the user data directory and saves only authorization state fields', async () => {
    const rootDirectory = await makeTempDir();
    const userDataDirectory = join(rootDirectory, 'user-data');
    const stateWithExtraData = {
      ...validState,
      appSecret: 'must-not-be-saved',
      grantedScopes: ['ads_read']
    };

    await saveFacebookAuthorization(userDataDirectory, stateWithExtraData);

    const raw = await readFile(
      join(userDataDirectory, FACEBOOK_AUTHORIZATION_FILE),
      'utf8'
    );
    expect(JSON.parse(raw)).toEqual(validState);
  });

  it('loads a saved Facebook authorization state', async () => {
    const directory = await makeTempDir();

    await saveFacebookAuthorization(directory, validState);

    await expect(loadFacebookAuthorization(directory)).resolves.toEqual(validState);
  });

  it('writes a same-directory temporary file with mode 0o600 before replacing the target', async () => {
    const directory = await makeTempDir();
    const targetPath = join(directory, FACEBOOK_AUTHORIZATION_FILE);

    await saveFacebookAuthorization(directory, validState);

    expect(writeFile).toHaveBeenCalledOnce();
    const [temporaryPath, , options] = vi.mocked(writeFile).mock.calls[0];
    expect(dirname(temporaryPath.toString())).toBe(directory);
    expect(temporaryPath).not.toBe(targetPath);
    expect(options).toEqual({ encoding: 'utf8', mode: 0o600 });
    expect(rename).toHaveBeenCalledOnce();
    expect(rename).toHaveBeenCalledWith(temporaryPath, targetPath);

    if (process.platform !== 'win32') {
      expect((await stat(targetPath)).mode & 0o777).toBe(0o600);
    }
  });

  it('preserves the previous authorization and cleans up the temporary file when replacement fails', async () => {
    const directory = await makeTempDir();
    const targetPath = join(directory, FACEBOOK_AUTHORIZATION_FILE);
    await saveFacebookAuthorization(directory, validState);
    vi.clearAllMocks();
    const replacementError = Object.assign(new Error('replacement failed'), {
      code: 'EIO'
    });
    vi.mocked(rename).mockRejectedValueOnce(replacementError);

    await expect(
      saveFacebookAuthorization(directory, {
        ...validState,
        accessToken: 'replacement-token'
      })
    ).rejects.toBe(replacementError);

    expect(JSON.parse(await readFile(targetPath, 'utf8'))).toEqual(validState);
    await expect(readdir(directory)).resolves.toEqual([FACEBOOK_AUTHORIZATION_FILE]);
  });

  it('returns null when the authorization file does not exist', async () => {
    const directory = await makeTempDir();

    await expect(loadFacebookAuthorization(directory)).resolves.toBeNull();
  });

  it.each(['EACCES', 'EIO'])('propagates %s errors while loading', async (code) => {
    const directory = await makeTempDir();
    const fileSystemError = Object.assign(new Error(`read failed with ${code}`), {
      code
    });
    vi.mocked(readFile).mockRejectedValueOnce(fileSystemError);

    await expect(loadFacebookAuthorization(directory)).rejects.toBe(fileSystemError);
  });

  it.each([
    ['damaged JSON', '{"accessToken":'],
    [
      'partial authorization data',
      JSON.stringify({
        accessToken: validState.accessToken,
        accessTokenExpiresAt: validState.accessTokenExpiresAt,
        facebookUserId: validState.facebookUserId
      })
    ],
    [
      'authorization data with a non-string field',
      JSON.stringify({ ...validState, facebookUserName: 42 })
    ],
    [
      'authorization data with an invalid expiration date',
      JSON.stringify({ ...validState, accessTokenExpiresAt: 'not-a-date' })
    ]
  ])('does not load %s', async (_label, contents) => {
    const directory = await makeTempDir();
    await writeFile(
      join(directory, FACEBOOK_AUTHORIZATION_FILE),
      contents,
      'utf8'
    );

    await expect(loadFacebookAuthorization(directory)).resolves.toBeNull();
  });

  it('clears the saved authorization', async () => {
    const directory = await makeTempDir();
    await saveFacebookAuthorization(directory, validState);

    await clearFacebookAuthorization(directory);

    await expect(loadFacebookAuthorization(directory)).resolves.toBeNull();
  });

  it('does not fail when clearing an authorization that does not exist', async () => {
    const directory = await makeTempDir();

    await expect(clearFacebookAuthorization(directory)).resolves.toBeUndefined();
  });
});

describe('toFacebookAuthorizationState', () => {
  it('converts a complete successful OAuth result', () => {
    expect(toFacebookAuthorizationState(successfulResult)).toEqual(validState);
  });

  it('does not convert an unsuccessful OAuth result', () => {
    expect(
      toFacebookAuthorizationState({
        ...successfulResult,
        success: false,
        error: 'Authorization failed'
      })
    ).toBeNull();
  });

  it('preserves successful authorization when expiry is not provided', () => {
    const result = { ...successfulResult };
    delete result.expiresAt;
    expect(toFacebookAuthorizationState(result)).toEqual({ ...validState, accessTokenExpiresAt: '' });
  });

  it.each(['accessToken', 'facebookUserId', 'facebookUserName'] as const)(
    'does not convert a successful OAuth result missing %s',
    (field) => {
      const incompleteResult = { ...successfulResult };
      delete incompleteResult[field];

      expect(toFacebookAuthorizationState(incompleteResult)).toBeNull();
    }
  );

  it('does not convert a successful OAuth result with an invalid expiration date', () => {
    expect(
      toFacebookAuthorizationState({
        ...successfulResult,
        expiresAt: 'not-a-date'
      })
    ).toBeNull();
  });
});
