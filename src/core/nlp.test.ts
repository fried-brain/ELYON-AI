import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyEpistemicStatus,
  detectContradiction,
  detectLanguage,
  extractKeywords,
  extractNGrams,
  extractSemanticTriples,
  rankByTfIdf,
  tokenize,
} from './nlp';

test('tokenizes English and Hindi (Devanagari) text accurately', () => {
  const enTokens = tokenize('ELYON learns about Earth and Information.');
  assert.deepEqual(enTokens, ['elyon', 'learns', 'about', 'earth', 'and', 'information']);
  assert.equal(detectLanguage('ELYON learns about Earth'), 'en');

  const hiText = 'ज्ञान और सूचना विज्ञान महत्वपूर्ण हैं';
  assert.equal(detectLanguage(hiText), 'hi');
  const hiTokens = tokenize(hiText);
  assert.ok(hiTokens.includes('ज्ञान'));
  assert.ok(hiTokens.includes('सूचना'));
});

test('extracts n-grams and ranks relevant documents via TF-IDF cosine similarity', () => {
  const grams = extractNGrams('orbital motion gravity orbital motion force solar system', 2, 5);
  assert.equal(grams[0].ngram, 'orbital motion');
  assert.equal(grams[0].count, 2);

  const docs = [
    { id: '1', text: 'Photosynthesis converts sunlight into chemical energy in green plants.' },
    { id: '2', text: 'Gravity governs orbital motion of planets around a star.' },
    { id: '3', text: 'SQLite stores structured relational records on local disk.' },
  ];
  const ranked = rankByTfIdf('What causes orbital motion of planets?', docs, 2);
  assert.equal(ranked[0].doc.id, '2');
  assert.ok(ranked[0].score > 0.2);
});

test('extracts semantic triples and detects polarity/date contradictions', () => {
  const triples = extractSemanticTriples(
    'Apple is a fruit that grows on trees. Information is an abstract concept that informs. Earth revolves around the Sun.'
  );
  assert.ok(triples.some((t) => t.subject === 'Apple' && t.predicate === 'is_a'));
  assert.ok(triples.some((t) => t.subject === 'Information' && t.object.startsWith('abstract concept')));
  assert.ok(triples.some((t) => t.subject === 'Earth' && t.predicate === 'depends_on'));

  const conflict = detectContradiction(
    'Earth orbits the Sun in the solar system.',
    'Earth does not orbit the Sun in the solar system.'
  );
  assert.equal(conflict.hasContradiction, true);

  const dateConflict = detectContradiction(
    'The telegraph protocol patent was filed in 1837 for long-distance communication.',
    'The telegraph protocol patent was filed in 1912 for long-distance communication.'
  );
  assert.equal(dateConflict.hasContradiction, true);
});

test('classifies epistemic status conservatively without inflating uncertain claims', () => {
  assert.equal(classifyEpistemicStatus({ isIdentity: true, sourceCount: 1, confidence: 1 }), 'KNOWN');
  assert.equal(classifyEpistemicStatus({ sourceCount: 2, confidence: 0.85 }), 'VERIFIED');
  assert.equal(classifyEpistemicStatus({ sourceCount: 1, confidence: 0.7 }), 'LEARNED');
  assert.equal(classifyEpistemicStatus({ sourceCount: 2, confidence: 0.85, hasConflict: true }), 'UNVERIFIED');
  assert.equal(classifyEpistemicStatus({ sourceCount: 0, confidence: 0 }), 'UNKNOWN');
  assert.ok(extractKeywords('Information theory studies encoding and transmission of information.').includes('information'));
});
