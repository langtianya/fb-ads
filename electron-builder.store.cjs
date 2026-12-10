const { build: baseBuild } = require('./package.json');

function readEnv(name, aliases = []) {
  for (const key of [name, ...aliases]) {
    const value = process.env[key];
    if (value && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function readRequiredEnv(name, aliases = []) {
  const value = readEnv(name, aliases);
  if (value) {
    return value;
  }

  throw new Error(
    `Missing ${name}. Copy the MSIX package identity values from Partner Center, then run build-win-store.bat.`
  );
}

const output = readEnv('MSIX_OUTPUT_DIR') || 'release-store';

module.exports = {
  ...baseBuild,
  artifactName: '${name}-${version}-store-${arch}.${ext}',
  directories: {
    ...baseBuild.directories,
    output
  },
  win: {
    ...baseBuild.win,
    target: [
      {
        target: 'appx',
        arch: ['x64']
      }
    ]
  },
  appx: {
    applicationId: readEnv('MSIX_APPLICATION_ID') || 'FbAdsAutomation',
    identityName: readRequiredEnv('MSIX_IDENTITY_NAME', ['MICROSOFT_STORE_IDENTITY_NAME']),
    publisher: readRequiredEnv('MSIX_PUBLISHER', ['MICROSOFT_STORE_PUBLISHER']),
    publisherDisplayName:
      readEnv('MSIX_PUBLISHER_DISPLAY_NAME', ['MICROSOFT_STORE_PUBLISHER_DISPLAY_NAME']) || '李孝智',
    displayName: readEnv('MSIX_DISPLAY_NAME', ['MICROSOFT_STORE_DISPLAY_NAME']) || baseBuild.productName,
    languages: ['zh-CN'],
    minVersion: '10.0.17763.0',
    maxVersionTested: '10.0.22621.0'
  }
};
