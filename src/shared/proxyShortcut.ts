export interface ParsedProxyShortcut {
  host: string;
  port: number;
  username: string;
  password: string;
}

export function parseProxyShortcut(value: string): ParsedProxyShortcut | null {
  const input = value.trim();
  if (!input) {
    return null;
  }

  const atStyle = parseHostPortAtCredential(input);
  if (atStyle) {
    return atStyle;
  }

  return parseColonShortcut(input);
}

function parseHostPortAtCredential(input: string): ParsedProxyShortcut | null {
  const atIndex = input.indexOf('@');
  if (atIndex <= 0 || atIndex === input.length - 1) {
    return null;
  }

  const endpoint = input.slice(0, atIndex);
  const credential = input.slice(atIndex + 1);
  const endpointParts = splitLast(endpoint, ':');
  const credentialParts = splitFirst(credential, ':');
  if (!endpointParts || !credentialParts) {
    return null;
  }

  return buildResult(endpointParts[0], endpointParts[1], credentialParts[0], credentialParts[1]);
}

function parseColonShortcut(input: string): ParsedProxyShortcut | null {
  const parts = input.split(':');
  const host = parts[0];
  const port = parts[1];
  if (!host || !port) {
    return null;
  }

  return buildResult(host, port, parts[2] ?? '', parts.slice(3).join(':'));
}

function buildResult(host: string, portValue: string, username: string, password: string): ParsedProxyShortcut | null {
  const port = Number(portValue);
  const cleanHost = host.trim();
  if (!cleanHost || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }

  return {
    host: cleanHost,
    port,
    username: username.trim(),
    password
  };
}

function splitFirst(value: string, separator: string): [string, string] | null {
  const index = value.indexOf(separator);
  if (index < 0) {
    return null;
  }
  return [value.slice(0, index), value.slice(index + separator.length)];
}

function splitLast(value: string, separator: string): [string, string] | null {
  const index = value.lastIndexOf(separator);
  if (index < 0) {
    return null;
  }
  return [value.slice(0, index), value.slice(index + separator.length)];
}
