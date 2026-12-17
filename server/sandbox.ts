import vm from 'node:vm';
import { validateSkillSourceCode } from '../src/core/security';
import type { SkillRecord, SkillTestCase } from '../src/core/types';

export interface SandboxExecutionResult {
  success: boolean;
  output: unknown;
  error?: string;
  durationMs: number;
}

/**
 * Executes a pure JS skill inside a strictly isolated Node.js vm context:
 * - No require, process, fs, fetch, globalThis, eval, or WebAssembly
 * - Static code validator gate before execution
 * - Hard CPU timeout (default 300ms)
 */
export function runSkillInSandbox(
  code: string,
  input: Record<string, unknown>,
  timeoutMs = 300
): SandboxExecutionResult {
  const start = performance.now();
  const staticCheck = validateSkillSourceCode(code);
  if (!staticCheck.safe) {
    return {
      success: false,
      output: null,
      error: `Security validation blocked execution: ${staticCheck.violations.join(' ')}`,
      durationMs: Number((performance.now() - start).toFixed(2)),
    };
  }

  try {
    const safeInput = JSON.parse(JSON.stringify(input ?? {}));
    const sandbox = Object.create(null);
    sandbox.Math = Math;
    sandbox.JSON = JSON;
    sandbox.Number = Number;
    sandbox.String = String;
    sandbox.Boolean = Boolean;
    sandbox.Array = Array;
    sandbox.Object = Object;
    sandbox.RegExp = RegExp;
    sandbox.Date = Date;
    sandbox.__INPUT__ = safeInput;

    const context = vm.createContext(sandbox, {
      name: 'ELYON_SKILL_SANDBOX',
      codeGeneration: {
        strings: false,
        wasm: false,
      },
    });

    const wrapped = `"use strict";\n${code}\nexecute(__INPUT__);`;
    const script = new vm.Script(wrapped, { filename: 'elyon-skill.js' });
    const rawResult = script.runInContext(context, { timeout: Math.min(1000, Math.max(50, timeoutMs)) });
    const serialized = rawResult === undefined ? null : JSON.parse(JSON.stringify(rawResult));

    return {
      success: true,
      output: serialized,
      durationMs: Number((performance.now() - start).toFixed(2)),
    };
  } catch (err) {
    return {
      success: false,
      output: null,
      error: (err as Error).message,
      durationMs: Number((performance.now() - start).toFixed(2)),
    };
  }
}

export function evaluateSkillTestSuite(
  code: string,
  testCases: SkillTestCase[],
  timeoutMs = 300
): SkillRecord['evaluationResults'] {
  let passed = 0;
  const details: SkillRecord['evaluationResults']['details'] = [];

  for (const tc of testCases) {
    const res = runSkillInSandbox(code, tc.input, timeoutMs);
    const isMatch = res.success && JSON.stringify(res.output) === JSON.stringify(tc.expectedOutput);
    if (isMatch) passed++;
    details.push({
      name: tc.name,
      passed: isMatch,
      output: res.output,
      error: res.error ?? (isMatch ? undefined : `Expected ${JSON.stringify(tc.expectedOutput)}, received ${JSON.stringify(res.output)}`),
      durationMs: res.durationMs,
    });
  }

  const total = testCases.length;
  const accuracy = total === 0 ? 0 : Number(((passed / total) * 100).toFixed(1));
  return {
    passed,
    total,
    accuracy,
    lastRunAt: new Date().toISOString(),
    details,
  };
}

export const SKILL_BLUEPRINTS: Record<
  string,
  {
    name: string;
    description: string;
    requiredCapabilities: string[];
    inputSchema: string;
    outputSchema: string;
    code: string;
    testCases: SkillTestCase[];
    knownLimitations: string;
  }
> = {
  statistical_summary: {
    name: 'Statistical Distribution Analyzer',
    description: 'Computes mean, median, variance, standard deviation, min, and max for numeric arrays.',
    requiredCapabilities: ['Mathematics', 'Data Analysis'],
    inputSchema: '{ "values": number[] }',
    outputSchema: '{ "count": number, "mean": number, "median": number, "stdDev": number, "min": number, "max": number }',
    code: `function execute(input) {
  const vals = Array.isArray(input.values) ? input.values.filter((n) => typeof n === 'number' && !Number.isNaN(n)) : [];
  if (vals.length === 0) return { error: 'No numeric values provided' };
  const sorted = [...vals].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const mean = sum / sorted.length;
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / sorted.length;
  return {
    count: sorted.length,
    mean: Number(mean.toFixed(4)),
    median: Number(median.toFixed(4)),
    stdDev: Number(Math.sqrt(variance).toFixed(4)),
    min: sorted[0],
    max: sorted[sorted.length - 1]
  };
}`,
    testCases: [
      {
        name: 'Uniform sequence [2, 4, 4, 4, 5, 5, 7, 9]',
        input: { values: [2, 4, 4, 4, 5, 5, 7, 9] },
        expectedOutput: { count: 8, mean: 5, median: 4.5, stdDev: 2, min: 2, max: 9 },
      },
      {
        name: 'Single value [42]',
        input: { values: [42] },
        expectedOutput: { count: 1, mean: 42, median: 42, stdDev: 0, min: 42, max: 42 },
      },
    ],
    knownLimitations: 'Population standard deviation only (divides by N, not N-1). Does not handle streaming datasets.',
  },
  prime_factorizer: {
    name: 'Prime Factorization Engine',
    description: 'Decomposes any positive integer up to 10^9 into its prime factors and verifies primality.',
    requiredCapabilities: ['Mathematics', 'Number Theory'],
    inputSchema: '{ "n": number }',
    outputSchema: '{ "n": number, "isPrime": boolean, "factors": number[] }',
    code: `function execute(input) {
  let n = Math.floor(Number(input.n));
  if (!Number.isFinite(n) || n < 2 || n > 1000000000) return { error: 'Input must be integer in [2, 10^9]' };
  const original = n;
  const factors = [];
  for (let d = 2; d * d <= n; d++) {
    while (n % d === 0) {
      factors.push(d);
      n = Math.floor(n / d);
    }
  }
  if (n > 1) factors.push(n);
  return { n: original, isPrime: factors.length === 1, factors };
}`,
    testCases: [
      { name: 'Composite 84', input: { n: 84 }, expectedOutput: { n: 84, isPrime: false, factors: [2, 2, 3, 7] } },
      { name: 'Prime 97', input: { n: 97 }, expectedOutput: { n: 97, isPrime: true, factors: [97] } },
    ],
    knownLimitations: 'Trial division capped at 10^9 to stay well inside the 300ms sandbox CPU budget.',
  },
  text_readability: {
    name: 'Lexical Density & Text Analyzer',
    description: 'Measures word count, unique vocabulary ratio, average word length, and sentence count.',
    requiredCapabilities: ['Language Processing', 'HTML Analysis'],
    inputSchema: '{ "text": string }',
    outputSchema: '{ "words": number, "uniqueWords": number, "lexicalDiversity": number, "sentences": number }',
    code: `function execute(input) {
  const text = String(input.text || '').trim();
  if (!text) return { words: 0, uniqueWords: 0, lexicalDiversity: 0, sentences: 0 };
  const words = text.toLowerCase().match(/[a-z0-9]+/g) || [];
  const unique = new Set(words);
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  return {
    words: words.length,
    uniqueWords: unique.size,
    lexicalDiversity: words.length ? Number((unique.size / words.length).toFixed(3)) : 0,
    sentences
  };
}`,
    testCases: [
      {
        name: 'Two-sentence sample',
        input: { text: 'Knowledge grows through observation. Observation guides knowledge.' },
        expectedOutput: { words: 7, uniqueWords: 5, lexicalDiversity: 0.714, sentences: 2 },
      },
    ],
    knownLimitations: 'Regex tokenizer tailored to Latin/alphanumeric words; does not segment Devanagari.',
  },
};
