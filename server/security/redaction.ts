import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Allowlisted read-only system commands (never invoked with shell: true).
const ALLOWED_COMMANDS = new Set(['ip', 'systemctl', 'uname']);

const SENSITIVE_FLAG_PATTERN =
  /^(--?(?:pass(?:word|wd)?|token|auth(?:[-_]?token)?|secret|api[-_]?key|apikey|access[-_]?key|private[-_]?key|client[-_]?secret|credential(?:s)?|bearer|cookie|session(?:[-_]?id)?|jwt|dsn|connection[-_]?string|db[-_]?url|database[-_]?url|webhook|signing[-_]?key|encryption[-_]?key|master[-_]?key|license[-_]?key|pat|ssh[-_]?key|cert[-_]?key|env))(?:=(.*))?$/i;

const SENSITIVE_KEY_VALUE_INLINE =
  /\b(password|passwd|secret|token|api[-_]?key|access[-_]?key|client[-_]?secret|private[-_]?key|bearer|authorization|cookie|dsn|database[-_]?url)\s*([:=])\s*("[^"]*"|'[^']*'|\S+)/gi;

const URL_CREDENTIALS_PATTERN = /([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)([^@\s]+)(@)/gi;

const KNOWN_TOKEN_PATTERNS: RegExp[] = [
  /\bAIza[0-9A-Za-z\-_]{20,}\b/g,
  /\bsk-[0-9A-Za-z\-_]{16,}\b/g,
  /\bgh[pousr]_[0-9A-Za-z]{20,}\b/g,
  /\bgithub_pat_[0-9A-Za-z_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g,
];

const REDACTED = '[REDACTED]';

export interface RedactionResult {
  commandLine: string;
  redactedCount: number;
}

/**
 * Redacts sensitive command-line arguments, inline credentials, URL passwords,
 * and common API token formats before storing or exposing process metadata.
 */
export function redactCommandLine(args: string[]): RedactionResult {
  let redactedCount = 0;
  const output: string[] = [];
  let redactNext = false;

  for (const rawArg of args) {
    if (!rawArg) continue;

    if (redactNext) {
      output.push(REDACTED);
      redactedCount += 1;
      redactNext = false;
      continue;
    }

    const flagMatch = rawArg.match(SENSITIVE_FLAG_PATTERN);
    if (flagMatch) {
      const flagName = flagMatch[1];
      const flagValue = flagMatch[2];
      if (flagValue !== undefined) {
        output.push(`${flagName}=${REDACTED}`);
        redactedCount += 1;
      } else {
        output.push(flagName);
        redactNext = true;
      }
      continue;
    }

    // Handle short -p<secret> or -p <secret> style flags cautiously only when exact -p
    if (rawArg === '-p' || rawArg === '-P') {
      output.push(rawArg);
      redactNext = true;
      continue;
    }

    // Handle split "Authorization: Bearer <token>" across argv elements
    if (/^(?:bearer|basic)$/i.test(rawArg)) {
      output.push(rawArg);
      redactNext = true;
      continue;
    }

    let cleaned = rawArg;

    // Redact URL embedded passwords (scheme://user:password@host)
    cleaned = cleaned.replace(URL_CREDENTIALS_PATTERN, (_m, prefix, _secret, at) => {
      redactedCount += 1;
      return `${prefix}${REDACTED}${at}`;
    });

    // Redact known token formats first (e.g., "Bearer <token>", JWTs, API keys)
    for (const pattern of KNOWN_TOKEN_PATTERNS) {
      pattern.lastIndex = 0;
      if (pattern.test(cleaned)) {
        pattern.lastIndex = 0;
        cleaned = cleaned.replace(pattern, () => {
          redactedCount += 1;
          return REDACTED;
        });
      }
    }

    // Redact inline key=value or key:value secrets
    cleaned = cleaned.replace(SENSITIVE_KEY_VALUE_INLINE, (_m, key, sep) => {
      redactedCount += 1;
      return `${key}${sep}${REDACTED}`;
    });

    output.push(cleaned);
  }

  return {
    commandLine: output.join(' ').trim(),
    redactedCount,
  };
}

/**
 * Convenience helper when command line arrives as a single raw string.
 */
export function redactCommandLineString(raw: string): RedactionResult {
  const parts = raw.split(/\s+/).filter(Boolean);
  return redactCommandLine(parts);
}

/**
 * Sanitizes text fields returned by OS commands (stripping control characters).
 */
export function sanitizeDisplayText(value: string, maxLength = 300): string {
  // Strip ASCII control characters except standard space
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength)}…` : cleaned;
}

/**
 * Executes an allowlisted read-only system binary without invoking a shell.
 */
export async function runReadOnlyCommand(
  binary: string,
  args: readonly string[],
  timeoutMs = 3000
): Promise<{ stdout: string; stderr: string }> {
  if (!ALLOWED_COMMANDS.has(binary)) {
    throw new Error(`Command not permitted by read-only allowlist: ${binary}`);
  }
  const safeArgs = args.map((a) => String(a));
  const result = await execFileAsync(binary, safeArgs, {
    shell: false,
    timeout: timeoutMs,
    maxBuffer: 2 * 1024 * 1024,
    windowsHide: true,
  });
  return {
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

/**
 * Checks whether an address string represents a loopback address.
 */
export function isLoopbackAddress(addr: string): boolean {
  const normalized = addr.toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized.startsWith('127.') ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1'
  );
}

/**
 * Checks whether an address string represents a wildcard (unspecified) bind address.
 */
export function isWildcardAddress(addr: string): boolean {
  const normalized = addr.toLowerCase();
  return normalized === '0.0.0.0' || normalized === '::';
}
