// Shared filter for files whose contents must never leave the machine —
// neither persisted into session.json nor sent to an AI provider as context.
// Single source of truth so the session-save path and the AI-context path
// can't drift apart.

const SENSITIVE_PATTERNS = [
  /\.env(\.|$)/i,
  /\.(pem|key|p12|pfx|cert|crt)$/i,
  /id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i,
  /ai-config\.json$/i,
  /ssh-connections\.json$/i,
  /known_hosts\.json$/i,
];

export function isSensitivePath(path: string): boolean {
  return SENSITIVE_PATTERNS.some(re => re.test(path));
}

// Placeholder substituted for sensitive file contents before they reach an
// AI provider, so the model still sees that a file was referenced.
export const SENSITIVE_PLACEHOLDER = '[민감 파일 — 내용 제외됨]';

// ---------------------------------------------------------------------------
// #105: content-based secret detection for the AI send path.
// Filename filtering above catches known credential FILES; these rules catch
// credentials pasted or embedded inside otherwise-normal files/messages.
// Prefix + length guards keep false positives low; the chat UI still lets the
// user send as-is when a match is a harmless example string.
// ---------------------------------------------------------------------------

interface SecretRule {
  /** Short label shown in the warning banner. */
  name: string;
  re: RegExp;
}

// NOTE: every regex needs the `g` flag — detect/redact use matchAll/replace.
const SECRET_RULES: SecretRule[] = [
  { name: 'Anthropic API Key', re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { name: 'OpenAI API Key', re: /sk-(?!ant-)(?:proj-)?[A-Za-z0-9_-]{20,}/g },
  { name: 'GitHub Token', re: /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,}/g },
  { name: 'AWS Access Key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { name: 'Google API Key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'Slack Token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { name: 'Private Key Block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  // Assignment-style: password/api_key/secret/token = "actual-value"
  // (quoted or bare, ≥8 chars, not a placeholder like ${VAR} or <value>)
  {
    name: '자격증명 대입식',
    re: /\b(?:password|passwd|pwd|api[_-]?key|secret|token|auth[_-]?token|access[_-]?key)\b\s*[:=]\s*["']?(?!\$\{|<|\*{3})[^\s"']{8,}["']?/gi,
  },
];

export interface SecretHit {
  /** Rule label, e.g. "OpenAI API Key". */
  name: string;
  /** Masked preview: first 4 chars + ellipsis. */
  preview: string;
  count: number;
}

/** Scan text for embedded credentials. Returns one hit per rule (with count). */
export function detectSecrets(text: string): SecretHit[] {
  const hits: SecretHit[] = [];
  for (const rule of SECRET_RULES) {
    rule.re.lastIndex = 0;
    const matches = [...text.matchAll(rule.re)];
    if (matches.length === 0) continue;
    const first = matches[0][0];
    hits.push({
      name: rule.name,
      preview: `${first.slice(0, 4)}…(${first.length}자)`,
      count: matches.length,
    });
  }
  return hits;
}

/** Replace every detected credential with a [REDACTED:*] marker. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const rule of SECRET_RULES) {
    rule.re.lastIndex = 0;
    out = out.replace(rule.re, `[REDACTED:${rule.name}]`);
  }
  return out;
}
