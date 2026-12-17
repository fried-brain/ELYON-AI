/**
 * Security utilities for ELYON:
 * - SSRF-resistant public URL validation (blocks loopback, private RFC1918, link-local, metadata, non-HTTP schemes)
 * - robots.txt parser for respectful public crawling
 * - Deterministic HTML-to-plain-text extractor (strips scripts/styles/tags safely)
 * - Static code analyzer for sandboxed self-created skills
 */

export interface UrlValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
  hostname?: string;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  // IPv6 checks
  if (trimmed.includes(':')) {
    if (
      trimmed === '::1' ||
      trimmed === '::' ||
      trimmed.startsWith('fc') ||
      trimmed.startsWith('fd') ||
      trimmed.startsWith('fe80') ||
      trimmed.startsWith('::ffff:127.') ||
      trimmed.startsWith('::ffff:10.') ||
      trimmed.startsWith('::ffff:192.168.') ||
      trimmed.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
    return false;
  }

  const parts = trimmed.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }

  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function validatePublicUrl(rawUrl: string): UrlValidationResult {
  const input = rawUrl.trim();
  if (!input) {
    return { allowed: false, reason: 'URL cannot be empty.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { allowed: false, reason: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { allowed: false, reason: `Blocked scheme "${parsed.protocol}". Only http: and https: are permitted.` };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: 'Authenticated URLs containing embedded credentials are prohibited.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal' ||
    isPrivateOrReservedIp(hostname)
  ) {
    return { allowed: false, reason: `Blocked restricted or private host "${hostname}".` };
  }

  return {
    allowed: true,
    normalizedUrl: parsed.toString(),
    hostname,
  };
}

/**
 * Evaluates whether a URL path is permitted by a site's robots.txt rules for User-Agent "*" or "ELYON".
 */
export function isPathAllowedByRobotsTxt(robotsContent: string, pathname: string): boolean {
  const lines = robotsContent.split(/\r?\n/);
  let applies = false;
  const disallows: string[] = [];
  const allows: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      const ua = value.toLowerCase();
      applies = ua === '*' || ua.includes('elyon');
    } else if (applies && directive === 'disallow') {
      if (value) disallows.push(value);
    } else if (applies && directive === 'allow') {
      if (value) allows.push(value);
    }
  }

  let longestDisallow = -1;
  for (const rule of disallows) {
    if (pathname.startsWith(rule) && rule.length > longestDisallow) {
      longestDisallow = rule.length;
    }
  }
  let longestAllow = -1;
  for (const rule of allows) {
    if (pathname.startsWith(rule) && rule.length > longestAllow) {
      longestAllow = rule.length;
    }
  }

  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}

/**
 * Extracts title, clean prose, and reference links from raw HTML without executing scripts or using DOM sinks.
 */
export function parseHtmlDocument(html: string, baseUrl: string): {
  title: string;
  text: string;
  citations: string[];
} {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : 'Untitled Public Page';

  // Extract http/https citation links
  const citations: string[] = [];
  const seenLinks = new Set<string>();
  const hrefRegex = /href=["'](https?:\/\/[^"'#\s]+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRegex.exec(html)) !== null && citations.length < 25) {
    const href = m[1];
    if (!seenLinks.has(href) && href !== baseUrl) {
      seenLinks.add(href);
      citations.push(href);
    }
  }

  // Strip script, style, noscript, svg, nav, footer blocks
  const stripped = html
    .replace(/<(script|style|noscript|svg|iframe|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/?(p|div|li|h[1-6]|br|tr|section|article)[^>]*>/gi, '. ')
    .replace(/<[^>]+>/g, ' ');

  const text = decodeHtmlEntities(stripped)
    .replace(/\s+/g, ' ')
    .replace(/(\.\s*){2,}/g, '. ')
    .trim();

  return { title, text: text.slice(0, 12000), citations };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

const FORBIDDEN_SKILL_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /\bprocess\b/, label: 'process access' },
  { pattern: /\brequire\s*\(/, label: 'require()' },
  { pattern: /\bimport\s*\(/, label: 'dynamic import()' },
  { pattern: /\bimport\s+/, label: 'ES module import' },
  { pattern: /\bglobalThis\b|\bglobal\b|\bwindow\b/, label: 'global object escape' },
  { pattern: /\bFunction\b|\beval\s*\(/, label: 'dynamic code evaluation' },
  { pattern: /\b__proto__\b|\bconstructor\b|\bprototype\b/, label: 'prototype chain manipulation' },
  { pattern: /\bfetch\b|\bXMLHttpRequest\b|\bWebSocket\b/, label: 'unauthorized network access' },
  { pattern: /\bchild_process\b|\bfs\b|\bnode:/, label: 'filesystem or OS module access' },
  { pattern: /\bwhile\s*\(\s*true\s*\)/, label: 'unbounded infinite loop' },
];

export function validateSkillSourceCode(code: string): { safe: boolean; violations: string[] } {
  const violations: string[] = [];
  if (!code.trim()) {
    return { safe: false, violations: ['Skill implementation code is empty.'] };
  }
  if (code.length > 8000) {
    violations.push('Skill code exceeds maximum safe size limit (8,000 characters).');
  }
  for (const { pattern, label } of FORBIDDEN_SKILL_PATTERNS) {
    if (pattern.test(code)) {
      violations.push(`Prohibited construct detected: ${label}.`);
    }
  }
  if (!/function\s+execute\s*\(/.test(code)) {
    violations.push('Skill code must declare a pure `function execute(input) { ... }` entry point.');
  }
  return { safe: violations.length === 0, violations };
}

/**
 * Sanitizes free-text user input for safe SQLite FTS5 MATCH queries.
 */
export function sanitizeFtsQuery(raw: string): string {
  const terms = raw
    .trim()
    .replace(/["'*^():-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 8);
  if (terms.length === 0) return '';
  return terms.map((t) => `"${t.replace(/"/g, '')}"`).join(' OR ');
}
