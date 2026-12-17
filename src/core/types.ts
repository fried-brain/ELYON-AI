export type EpistemicStatus =
  | 'KNOWN'
  | 'VERIFIED'
  | 'LEARNED'
  | 'INFERRED'
  | 'UNVERIFIED'
  | 'UNKNOWN';

export type VerificationStatus =
  | 'FOUNDATIONAL'
  | 'VERIFIED'
  | 'CORROBORATED'
  | 'PENDING'
  | 'CONFLICTED'
  | 'UNVERIFIED';

export type MemoryLayer =
  | 'WORKING'
  | 'EPISODIC'
  | 'SEMANTIC'
  | 'PROCEDURAL'
  | 'METACOGNITIVE'
  | 'KNOWLEDGE_GRAPH';

export type DevelopmentalStageId = 0 | 1 | 2 | 3 | 4 | 5;

export interface DevelopmentalStage {
  id: DevelopmentalStageId;
  code: string;
  name: string;
  objective: string;
  criteria: {
    id: string;
    label: string;
    current: number;
    target: number;
    met: boolean;
  }[];
  unlocked: boolean;
}

export interface IdentityRecord {
  name: string;
  creator: string;
  nature: string;
  purpose: string;
  initializedAt: string;
  bootSequenceCompleted: boolean;
  bootSteps: {
    step: number;
    label: string;
    status: 'OK' | 'WARN';
    detail: string;
    timestamp: string;
  }[];
  firstLearningObjective: string;
}

export interface CreatorProfile {
  name: string;
  role: string;
  notes: string;
  assignedObjectives: string[];
  approvalRequiredFor: string[];
  updatedAt: string;
}

export interface KnowledgeRecord {
  id: string;
  concept: string;
  summary: string;
  information: string;
  source: string;
  sourceUrl: string | null;
  sourceType: 'IDENTITY' | 'CREATOR' | 'PUBLIC_WEB' | 'LOCAL_TEXT' | 'EXPERIMENT' | 'VISUAL' | 'INFERENCE';
  acquisitionDate: string;
  confidence: number; // 0..1
  epistemicStatus: EpistemicStatus;
  verificationStatus: VerificationStatus;
  relatedConcepts: string[];
  contradictions: string[];
  lastReviewedDate: string;
  domain: string;
}

export interface GraphEdge {
  id: string;
  sourceConcept: string;
  targetConcept: string;
  relation: string;
  weight: number;
  sourceRecordId: string | null;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  layer: Exclude<MemoryLayer, 'KNOWLEDGE_GRAPH'>;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface VocabularyEntry {
  id: string;
  word: string;
  language: 'en' | 'hi' | 'other';
  meaning: string;
  context: string;
  examples: string[];
  sources: string[];
  frequency: number;
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface CuriosityQuestion {
  id: string;
  question: string;
  topic: string;
  whyItMatters: string;
  existingKnowledge: string;
  missingKnowledge: string;
  priority: number; // 1..100
  status: 'QUEUED' | 'RESEARCHING' | 'ANSWERED' | 'BLOCKED';
  resultSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchQueueItem {
  id: string;
  topic: string;
  targetUrl: string | null;
  reason: string;
  priority: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'BLOCKED' | 'FAILED';
  sourcesChecked: number;
  factsExtracted: number;
  conflictsFound: number;
  limitationNote: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface ResearchSourceRecord {
  id: string;
  queueItemId: string | null;
  topic: string;
  title: string;
  url: string;
  domain: string;
  retrievedAt: string;
  status: 'SUCCESS' | 'BLOCKED_ROBOTS' | 'BLOCKED_POLICY' | 'HTTP_ERROR' | 'NETWORK_ERROR';
  httpStatus: number | null;
  excerpt: string;
  claimsExtracted: number;
  citationsCount: number;
  reliabilityScore: number;
  note: string | null;
}

export type ActiveLearningGapType =
  | 'CONTRADICTION'
  | 'LOW_CONFIDENCE'
  | 'UNCORROBORATED'
  | 'SPARSE_GRAPH'
  | 'OPEN_CURIOSITY'
  | 'UNEXPLORED_DOMAIN';

export interface ActiveLearningGap {
  id: string;
  topic: string;
  domain: string;
  gapType: ActiveLearningGapType;
  uncertaintyScore: number; // 0..100
  confidence: number; // 0..1
  graphDegree: number;
  reason: string;
  queuedStatus: ResearchQueueItem['status'] | 'UNQUEUED';
  targetRecordId: string | null;
}

export interface ActiveLearningState {
  autoBackgroundEnabled: boolean;
  running: boolean;
  activeTopic: string | null;
  lastScanAt: string | null;
  lastCompletedTopic: string | null;
  lastCompletedSummary: string | null;
  totalAutoResolved: number;
}

export interface ChatSession {
  id: string;
  title: string;
  autoResearch: boolean;
  lastTopic: string | null;
  messageCount: number;
  lastMessagePreview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SlashCommandDef {
  command: string;
  syntax: string;
  description: string;
  example: string;
  insertText: string;
}

export interface ChatMessage {
  id: string;
  sessionId?: string;
  role: 'creator' | 'elyon';
  content: string;
  epistemicStatus: EpistemicStatus;
  confidence: number;
  sources: { title: string; url: string | null; status: EpistemicStatus }[];
  reasoningTrace: string[];
  suggestedDirections: string[];
  createdTaskTopic?: string | null;
  executedSkillName?: string | null;
  commandUsed?: string | null;
  createdAt: string;
}

export interface SkillTestCase {
  name: string;
  input: Record<string, unknown>;
  expectedOutput: unknown;
}

export interface SkillRecord {
  id: string;
  name: string;
  description: string;
  requiredCapabilities: string[];
  inputSchema: string;
  outputSchema: string;
  dependencies: string[];
  code: string;
  testCases: SkillTestCase[];
  evaluationResults: {
    passed: number;
    total: number;
    accuracy: number;
    lastRunAt: string | null;
    details: { name: string; passed: boolean; output: unknown; error?: string; durationMs: number }[];
  };
  version: number;
  previousVersions: { version: number; code: string; savedAt: string }[];
  status: 'DRAFT' | 'TESTED' | 'APPROVED' | 'MASTERED' | 'REJECTED';
  knownLimitations: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMessage {
  id: string;
  agentRole: 'COORDINATOR' | 'RESEARCHER' | 'SCIENCE_ANALYST' | 'VERIFICATION_AGENT' | 'SYNTHESIS_AGENT' | 'CRITIC';
  objective: string;
  content: string;
  confidence: number;
  timestamp: string;
}

export interface AgentRun {
  id: string;
  taskTitle: string;
  topic: string;
  complexity: 'SIMPLE' | 'COMPLEX';
  agentsSpawned: string[];
  status: 'COMPLETED' | 'TERMINATED' | 'FAILED';
  messages: AgentMessage[];
  conflictsDetected: string[];
  finalSynthesis: string;
  rewardScore: number;
  durationMs: number;
  createdAt: string;
}

export interface ExperimentRecord {
  id: string;
  title: string;
  simulationType:
    | 'ORBITAL_INVERSE_SQUARE'
    | 'LOGISTIC_GROWTH'
    | 'MONTE_CARLO_PI'
    | 'LOGIC_TRUTH_TABLE'
    | 'SIEVE_COMPLEXITY';
  hypothesis: string;
  expectedEvidence: string;
  parameters: Record<string, number>;
  predictedValue: number;
  observedValue: number;
  errorMargin: number;
  supported: boolean;
  observations: { x: number; predicted: number; observed: number }[];
  conclusion: string;
  createdAt: string;
}

export interface EvaluationRun {
  id: string;
  timestamp: string;
  overallScore: number;
  totalQuestions: number;
  correctCount: number;
  categories: {
    category: string;
    score: number;
    correct: number;
    total: number;
  }[];
  items: {
    id: string;
    category: string;
    prompt: string;
    elyonAnswer: string;
    expected: string;
    passed: boolean;
    note: string;
  }[];
}

export interface ImprovementProposal {
  id: string;
  title: string;
  targetSubsystem: string;
  stage: 'PROPOSED' | 'BENCHMARKED' | 'APPROVED' | 'DEPLOYED' | 'ROLLED_BACK';
  observation: string;
  hypothesis: string;
  baselineMs: number;
  candidateMs: number;
  speedupFactor: number;
  testsPassed: boolean;
  securityCheckPassed: boolean;
  versionTag: string;
  createdAt: string;
  updatedAt: string;
}

export interface VisualObservation {
  id: string;
  label: string;
  associatedConcept: string | null;
  width: number;
  height: number;
  directlyDetected: {
    dominantColors: { name: string; hex: string; percentage: number }[];
    meanBrightness: number;
    contrastRatio: number;
    edgeDensity: number;
    entropy: number;
    regionsDetected: number;
    geometricEstimate: string;
  };
  modelIdentified: string | null;
  contextualInferences: string[];
  unknownContentNotice: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor: 'CREATOR' | 'ELYON' | 'SCHEDULER' | 'SANDBOX' | 'SYSTEM';
  severity: 'INFO' | 'WARNING' | 'SECURITY';
  details: string;
  createdAt: string;
}

export interface SchedulerState {
  status: 'IDLE' | 'RUNNING' | 'PAUSED' | 'STOPPED';
  cyclesCompleted: number;
  learningBudget: number;
  maxResearchDepth: number;
  maxTaskDurationSec: number;
  currentTopic: string | null;
  lastCycleAt: string | null;
  lastSummary: string | null;
}

export interface SecurityPolicy {
  sandboxTimeoutMs: number;
  maxAgentsPerTask: number;
  maxFetchBytes: number;
  respectRobotsTxt: boolean;
  blockPrivateNetworks: boolean;
  requireCreatorApprovalForSkills: boolean;
  requireCreatorApprovalForSelfImprovement: boolean;
  disallowExternalApiKeys: boolean;
}

export interface SystemSnapshot {
  identity: IdentityRecord;
  creator: CreatorProfile;
  currentStage: DevelopmentalStage;
  stages: DevelopmentalStage[];
  scheduler: SchedulerState;
  securityPolicy: SecurityPolicy;
  metrics: {
    conceptsDiscovered: number;
    verifiedKnowledgeRecords: number;
    totalKnowledgeRecords: number;
    graphEdges: number;
    vocabularySize: number;
    questionsAnswered: number;
    questionsQueued: number;
    skillsCreated: number;
    skillsMastered: number;
    experimentsConducted: number;
    agentRunsCompleted: number;
    learningAccuracy: number | null;
    reinforcementScore: number;
    knowledgeGaps: number;
    researchSourcesChecked: number;
  };
  coreSubjects: {
    name: string;
    recordsCount: number;
    status: 'UNEXPLORED' | 'BEGINNING' | 'DEVELOPING' | 'ESTABLISHED';
  }[];
  recentDiscoveries: KnowledgeRecord[];
  growthSeries: { label: string; records: number; vocabulary: number }[];
}

export const CORE_SUBJECT_INTERESTS: string[] = [
  'Computer Science',
  'Programming and Software Engineering',
  'Artificial Intelligence',
  'Machine Learning',
  'Mathematics',
  'Physics',
  'The Universe and Cosmology',
  'World Geography',
  'World History',
  'Philosophy',
  'Politics and Political Systems',
  'Economics',
  'Biology',
  'Evolution',
  'Human Civilization',
];
