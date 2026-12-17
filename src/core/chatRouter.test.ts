import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SLASH_COMMANDS,
  cleanReplyProse,
  deriveSessionTitle,
  detectConversationalIntent,
  extractFactualQueryTopic,
  filterSlashCommands,
  parseSlashCommand,
} from './chatRouter';

test('parseSlashCommand handles all supported commands and malformed arguments', () => {
  assert.deepEqual(parseSlashCommand('/research Photosynthesis'), {
    name: 'research',
    topic: 'Photosynthesis',
  });
  assert.deepEqual(parseSlashCommand('/teach Entropy = Measure of disorder in a system.'), {
    name: 'teach',
    concept: 'Entropy',
    explanation: 'Measure of disorder in a system.',
  });
  const badTeach = parseSlashCommand('/teach Entropy without separator');
  assert.equal(badTeach?.name, 'teach');
  assert.equal('invalid' in (badTeach ?? {}) && (badTeach as { invalid?: boolean }).invalid, true);

  assert.deepEqual(parseSlashCommand('/memory black holes'), {
    name: 'memory',
    query: 'black holes',
  });
  assert.deepEqual(parseSlashCommand('/skill statistics {"values":[1,2,3]}'), {
    name: 'skill',
    skillName: 'statistics',
    jsonArgs: '{"values":[1,2,3]}',
  });
  assert.deepEqual(parseSlashCommand('/stage'), { name: 'stage' });
  assert.deepEqual(parseSlashCommand('/help'), { name: 'help' });
  assert.deepEqual(parseSlashCommand('/unknowncmd foo'), {
    name: 'unknown',
    rawCommand: '/unknowncmd',
  });
  assert.equal(parseSlashCommand('Hello ELYON!'), null);
});

test('filterSlashCommands filters live palette entries and closes after arguments begin', () => {
  assert.equal(filterSlashCommands('/').length, SLASH_COMMANDS.length);
  assert.deepEqual(
    filterSlashCommands('/re').map((c) => c.command),
    ['/research']
  );
  assert.deepEqual(
    filterSlashCommands('/s').map((c) => c.command),
    ['/skill', '/stage']
  );
  assert.equal(filterSlashCommands('/research gravity').length, 0);
  assert.equal(filterSlashCommands('hello').length, 0);
});

test('detectConversationalIntent distinguishes greetings, thanks, farewells, capabilities, follow-ups, and factual queries', () => {
  assert.equal(detectConversationalIntent('Hello ELYON!'), 'GREETING');
  assert.equal(detectConversationalIntent('Good morning'), 'GREETING');
  assert.equal(detectConversationalIntent('How are you?'), 'GREETING');
  assert.equal(detectConversationalIntent('Thanks ELYON!'), 'THANKS');
  assert.equal(detectConversationalIntent('Goodbye'), 'FAREWELL');
  assert.equal(detectConversationalIntent('What can you do?'), 'CAPABILITIES');
  assert.equal(detectConversationalIntent('What have you learned recently?'), 'RECENT_LEARNING');

  assert.equal(detectConversationalIntent('Tell me more about it', true), 'FOLLOW_UP');
  assert.equal(detectConversationalIntent('Go deeper', true), 'FOLLOW_UP');
  assert.equal(detectConversationalIntent('What is it connected to?', true), 'FOLLOW_UP');
  assert.equal(detectConversationalIntent('Tell me more about it', false), 'FACTUAL_QUERY');
  assert.equal(detectConversationalIntent('What is photosynthesis?', true), 'FACTUAL_QUERY');
});

test('extractFactualQueryTopic cleanly extracts multi-word topics and resolves follow-up pronouns', () => {
  assert.equal(extractFactualQueryTopic('What is photosynthesis?'), 'Photosynthesis');
  assert.equal(extractFactualQueryTopic('Tell me about black holes'), 'Black Holes');
  assert.equal(extractFactualQueryTopic('Explain quantum mechanics please'), 'Quantum Mechanics');
  assert.equal(extractFactualQueryTopic('How does DNA replication work?'), 'DNA Replication');
  assert.equal(extractFactualQueryTopic('Tell me more about it', 'Photosynthesis'), 'Photosynthesis');
});

test('deriveSessionTitle produces concise human-readable titles from messages and slash commands', () => {
  assert.equal(deriveSessionTitle('/research Quantum Entanglement'), 'Research: Quantum Entanglement');
  assert.equal(deriveSessionTitle('/teach Osmosis = Movement of water'), 'Teach: Osmosis');
  assert.equal(deriveSessionTitle('/stage'), 'Developmental Stage Check');
  assert.equal(deriveSessionTitle('What is photosynthesis?'), 'What is photosynthesis');
  assert.equal(deriveSessionTitle('Hello ELYON!'), 'Conversation with ELYON');
});

test('cleanReplyProse removes bracketed Wikipedia/Wikidata/OpenAlex tags and legacy auto-research preambles', () => {
  const raw =
    '[Wikipedia (India)]: India, officially the Republic of India, is a country in South Asia.\n\n[Wikidata (India)]: Sovereign state in South Asia.';
  assert.equal(
    cleanReplyProse(raw),
    'India, officially the Republic of India, is a country in South Asia.\n\nSovereign state in South Asia.'
  );
  assert.equal(
    cleanReplyProse('Gravity is a force [Wikipedia (Gravity)] that attracts mass.'),
    'Gravity is a force that attracts mass.'
  );
  const legacy =
    'I did not have "India" in my local memory yet, so I automatically researched public sources (2 sources checked):\n\n[Wikipedia (India)]: India is a country in South Asia.\n\nStored in SQLite as VERIFIED (+3 knowledge graph edges, +12 vocabulary terms).';
  assert.equal(cleanReplyProse(legacy), 'India is a country in South Asia.');
});
