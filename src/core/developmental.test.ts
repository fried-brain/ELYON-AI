import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReinforcementDelta,
  evaluateDevelopmentalStages,
  generateCuriosityQuestions,
} from './developmental';
import { runSafeExperiment } from './experiments';

test('starts strictly at Stage 0 Birth with zero acquired capabilities', () => {
  const { currentStage, stages } = evaluateDevelopmentalStages({
    totalKnowledgeRecords: 2,
    verifiedKnowledgeRecords: 2,
    graphEdges: 1,
    vocabularySize: 0,
    distinctDomains: 0,
    questionsAnswered: 0,
    experimentsConducted: 0,
    skillsMastered: 0,
    agentRunsCompleted: 0,
    latestEvaluationScore: null,
    improvementsDeployed: 0,
    visualObservations: 0,
  });
  assert.equal(currentStage.id, 0);
  assert.equal(currentStage.name, 'Birth');
  assert.equal(stages[1].unlocked, false);
});

test('advances stages strictly when measurable capability thresholds are met', () => {
  const stage1Eval = evaluateDevelopmentalStages({
    totalKnowledgeRecords: 6,
    verifiedKnowledgeRecords: 3,
    graphEdges: 6,
    vocabularySize: 20,
    distinctDomains: 1,
    questionsAnswered: 1,
    experimentsConducted: 0,
    skillsMastered: 0,
    agentRunsCompleted: 0,
    latestEvaluationScore: null,
    improvementsDeployed: 0,
    visualObservations: 0,
  });
  assert.equal(stage1Eval.currentStage.id, 1);

  const stage5Eval = evaluateDevelopmentalStages({
    totalKnowledgeRecords: 20,
    verifiedKnowledgeRecords: 10,
    graphEdges: 25,
    vocabularySize: 50,
    distinctDomains: 5,
    questionsAnswered: 6,
    experimentsConducted: 3,
    skillsMastered: 3,
    agentRunsCompleted: 2,
    latestEvaluationScore: 85,
    improvementsDeployed: 1,
    visualObservations: 2,
  });
  assert.equal(stage5Eval.currentStage.id, 5);
});

test('computes reinforcement deltas and generates grounded curiosity questions', () => {
  assert.ok(computeReinforcementDelta('VERIFIED_KNOWLEDGE') > 0);
  assert.ok(computeReinforcementDelta('INCORRECT_PREDICTION') < 0);

  const questions = generateCuriosityQuestions(
    'DNA',
    'DNA encodes genetic instructions for cellular replication and biological inheritance.',
    new Set(['dna'])
  );
  assert.ok(questions.length >= 2);
  assert.ok(questions.every((q) => q.question.endsWith('?')));
});

test('safe computational experiments produce verifiable predictions and observations', () => {
  const orbit = runSafeExperiment({
    simulationType: 'ORBITAL_INVERSE_SQUARE',
    hypothesis: 'Orbital velocity decreases with square root of radius.',
    expectedEvidence: 'Numerical centripetal balance matches sqrt(M/r).',
    parameters: { centralMass: 4, radius: 2 },
  });
  assert.equal(orbit.supported, true);
  assert.equal(orbit.observations.length, 8);

  const logic = runSafeExperiment({
    simulationType: 'LOGIC_TRUTH_TABLE',
    hypothesis: 'De Morgan identity holds across all boolean pairs.',
    expectedEvidence: '4/4 truth table rows match.',
    parameters: {},
  });
  assert.equal(logic.supported, true);
  assert.equal(logic.observedValue, 4);
});
