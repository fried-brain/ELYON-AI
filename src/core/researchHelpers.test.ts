import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchFallbackQueries,
  isValidResearchTopic,
  normalizeConceptKey,
  parseRetryAfterMs,
  pickNextAutonomousTopic,
  reconstructOpenAlexAbstract,
} from './researchHelpers';
import { generateCuriosityQuestions } from './developmental';
import { extractKeywords } from './nlp';

test('rejects stopword noise, generic words, and fabricated "X principles" topics', () => {
  assert.equal(isValidResearchTopic('Whether'), false);
  assert.equal(isValidResearchTopic('Across'), false);
  assert.equal(isValidResearchTopic('Abilities'), false);
  assert.equal(isValidResearchTopic('Ability'), false);
  assert.equal(isValidResearchTopic('Abstract'), false);
  assert.equal(isValidResearchTopic('Ability principles'), false);
  assert.equal(isValidResearchTopic('Awareness principles'), false);
  assert.equal(isValidResearchTopic('Computer principles'), false);

  assert.equal(isValidResearchTopic('Software engineering'), true);
  assert.equal(isValidResearchTopic('DNA'), true);
  assert.equal(isValidResearchTopic('Photosynthesis'), true);
  assert.equal(isValidResearchTopic('Thermodynamics'), true);
});

test('normalizes singular and plural concepts while preserving -ics/-sis scientific terms', () => {
  assert.equal(normalizeConceptKey('Computers'), normalizeConceptKey('Computer'));
  assert.equal(normalizeConceptKey('Abilities'), normalizeConceptKey('Ability'));
  assert.equal(normalizeConceptKey('Physics'), 'physics');
  assert.equal(normalizeConceptKey('Mathematics'), 'mathematics');
  assert.equal(normalizeConceptKey('Photosynthesis'), 'photosynthesis');
});

test('curiosity generator never produces stopwords, plural duplicates, or "<concept> principles"', () => {
  const qs = generateCuriosityQuestions(
    'Computer',
    'Computers process information whether across networks or local memory using algorithms and microprocessors.',
    new Set(['computer', 'information']),
    ['Algorithm', 'Microprocessor']
  );

  assert.ok(qs.length >= 1);
  for (const q of qs) {
    assert.ok(!/principles$/i.test(q.topic), `Unexpected fabricated suffix in "${q.topic}"`);
    assert.notEqual(q.topic.toLowerCase(), 'whether');
    assert.notEqual(q.topic.toLowerCase(), 'across');
    assert.notEqual(normalizeConceptKey(q.topic), 'computer');
  }
  const kw = extractKeywords('Whether across many systems, algorithms compute deterministic results.');
  assert.ok(!kw.includes('whether'));
  assert.ok(!kw.includes('across'));
});

test('reconstructs ordered plain-text abstract from OpenAlex abstract_inverted_index', () => {
  const inverted = {
    Software: [0],
    engineering: [1],
    applies: [2],
    systematic: [3],
    methods: [4],
    to: [5],
    build: [6],
    reliable: [7],
    systems: [8],
  };
  assert.equal(
    reconstructOpenAlexAbstract(inverted),
    'Software engineering applies systematic methods to build reliable systems'
  );
  assert.equal(reconstructOpenAlexAbstract(null), '');
});

test('builds canonical fallback queries for compound topics like Programming and Software Engineering', () => {
  const queries = buildSearchFallbackQueries('Programming and Software Engineering');
  assert.equal(queries[0], 'Software engineering');
  assert.ok(queries.includes('Programming and Software Engineering'));
  assert.ok(queries.some((q) => q.toLowerCase() === 'programming'));
});

test('pickNextAutonomousTopic rotates across canonical subject seeds and never loops on blocked topics', () => {
  const first = pickNextAutonomousTopic({
    coreSubjects: [
      { name: 'Programming and Software Engineering', recordsCount: 0, status: 'UNEXPLORED' },
      { name: 'Mathematics', recordsCount: 0, status: 'UNEXPLORED' },
    ],
    knownConceptKeys: new Set<string>(),
    attemptedQueueKeys: new Set<string>(),
    queuedCuriosityTopics: [],
  });
  assert.equal(first?.topic, 'Software engineering');
  assert.equal(first?.domainHint, 'Programming and Software Engineering');

  // Even if all seeds of first subject were attempted/blocked, it advances to Mathematics instead of looping
  const second = pickNextAutonomousTopic({
    coreSubjects: [
      { name: 'Programming and Software Engineering', recordsCount: 0, status: 'UNEXPLORED' },
      { name: 'Mathematics', recordsCount: 0, status: 'UNEXPLORED' },
    ],
    knownConceptKeys: new Set<string>(),
    attemptedQueueKeys: new Set([
      normalizeConceptKey('Software engineering'),
      normalizeConceptKey('Computer programming'),
      normalizeConceptKey('Source code'),
      normalizeConceptKey('Debugging'),
    ]),
    queuedCuriosityTopics: [],
  });
  assert.equal(second?.topic, 'Mathematics');
  assert.equal(second?.domainHint, 'Mathematics');
});

test('parseRetryAfterMs clamps numeric headers and applies bounded exponential backoff', () => {
  assert.equal(parseRetryAfterMs('30', 1), 30_000);
  assert.equal(parseRetryAfterMs('2', 1), 10_000); // clamped to safe minimum
  assert.equal(parseRetryAfterMs('999', 1), 120_000); // clamped to max
  assert.equal(parseRetryAfterMs(null, 1), 15_000);
  assert.equal(parseRetryAfterMs(null, 2), 30_000);
  assert.equal(parseRetryAfterMs(null, 3), 60_000);
});
