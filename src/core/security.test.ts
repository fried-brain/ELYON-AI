import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isPathAllowedByRobotsTxt,
  parseHtmlDocument,
  sanitizeFtsQuery,
  validatePublicUrl,
  validateSkillSourceCode,
} from './security';
import { runSkillInSandbox } from '../../server/sandbox';

test('blocks SSRF targets (localhost, metadata, private RFC1918, non-http) and permits public URLs', () => {
  assert.equal(validatePublicUrl('http://localhost:3000/api').allowed, false);
  assert.equal(validatePublicUrl('http://127.0.0.1/secret').allowed, false);
  assert.equal(validatePublicUrl('http://169.254.169.254/latest/meta-data/').allowed, false);
  assert.equal(validatePublicUrl('http://10.0.0.5/internal').allowed, false);
  assert.equal(validatePublicUrl('http://192.168.1.1/admin').allowed, false);
  assert.equal(validatePublicUrl('file:///etc/passwd').allowed, false);
  assert.equal(validatePublicUrl('javascript:alert(1)').allowed, false);

  const ok = validatePublicUrl('https://en.wikipedia.org/wiki/Information');
  assert.equal(ok.allowed, true);
  assert.equal(ok.hostname, 'en.wikipedia.org');
});

test('respects robots.txt Disallow and Allow rules', () => {
  const robots = `
User-agent: *
Disallow: /private/
Allow: /private/public-doc
`;
  assert.equal(isPathAllowedByRobotsTxt(robots, '/wiki/Science'), true);
  assert.equal(isPathAllowedByRobotsTxt(robots, '/private/secret'), false);
  assert.equal(isPathAllowedByRobotsTxt(robots, '/private/public-doc'), true);
});

test('parses HTML safely by stripping script/style tags and extracting citations', () => {
  const html = `
    <html>
      <head><title>Test &amp; Science</title><script>alert("xss")</script></head>
      <body><p>Gravity attracts mass. See <a href="https://example.org/paper">paper</a>.</p></body>
    </html>
  `;
  const parsed = parseHtmlDocument(html, 'https://example.com');
  assert.equal(parsed.title, 'Test & Science');
  assert.ok(!parsed.text.includes('alert'));
  assert.ok(parsed.text.includes('Gravity attracts mass'));
  assert.deepEqual(parsed.citations, ['https://example.org/paper']);
  assert.equal(sanitizeFtsQuery('earth "sun" (orbit)'), '"earth" OR "sun" OR "orbit"');
});

test('skill sandbox blocks dangerous code and executes pure functions safely with timeout', () => {
  assert.equal(validateSkillSourceCode('function execute(i){ return process.env; }').safe, false);
  assert.equal(validateSkillSourceCode('function execute(i){ return fetch("https://x.com"); }').safe, false);

  const blocked = runSkillInSandbox('function execute(i){ return require("fs"); }', {});
  assert.equal(blocked.success, false);

  const ok = runSkillInSandbox('function execute(i){ return { doubled: i.x * 2 }; }', { x: 21 });
  assert.equal(ok.success, true);
  assert.deepEqual(ok.output, { doubled: 42 });

  const timeoutRes = runSkillInSandbox('function execute(i){ for(let k=0; k < 1e12; k++) {} return 1; }', {}, 60);
  assert.equal(timeoutRes.success, false);
});
