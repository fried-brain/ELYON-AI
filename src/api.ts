import type {
  ActiveLearningGap,
  ActiveLearningState,
  AgentRun,
  AuditLogEntry,
  ChatMessage,
  ChatSession,
  CreatorProfile,
  CuriosityQuestion,
  EvaluationRun,
  ExperimentRecord,
  GraphEdge,
  IdentityRecord,
  ImprovementProposal,
  KnowledgeRecord,
  MemoryEntry,
  ResearchQueueItem,
  ResearchSourceRecord,
  SchedulerState,
  SecurityPolicy,
  SkillRecord,
  SystemSnapshot,
  VisualObservation,
  VocabularyEntry,
} from './core/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSnapshot: () => request<SystemSnapshot>('/api/snapshot'),

  // Chat Sessions & Consciousness Interface
  listChatSessions: () => request<{ sessions: ChatSession[] }>('/api/chat/sessions'),
  createChatSession: (payload?: { title?: string; autoResearch?: boolean }) =>
    request<{ session: ChatSession }>('/api/chat/sessions', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
  updateChatSession: (id: string, patch: { title?: string; autoResearch?: boolean }) =>
    request<{ session: ChatSession }>(`/api/chat/sessions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteChatSession: (id: string) =>
    request<{ ok: boolean; sessions: ChatSession[] }>(`/api/chat/sessions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getChatSessionMessages: (id: string) =>
    request<{ session: ChatSession; messages: ChatMessage[] }>(`/api/chat/sessions/${encodeURIComponent(id)}/messages`),
  sendChatSessionMessage: (id: string, message: string, autoResearch?: boolean) =>
    request<{ session: ChatSession; userMessage: ChatMessage; reply: ChatMessage }>(
      `/api/chat/sessions/${encodeURIComponent(id)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ message, autoResearch }),
      }
    ),
  getChat: (sessionId?: string) =>
    request<{ messages: ChatMessage[] }>(`/api/chat${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`),
  sendChat: (message: string, options?: { sessionId?: string; autoResearch?: boolean }) =>
    request<{ session: ChatSession; userMessage: ChatMessage; reply: ChatMessage }>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ message, ...options }),
    }),

  // Knowledge, Graph, Memory
  getKnowledge: (q = '') =>
    request<{ records: KnowledgeRecord[] }>(`/api/knowledge${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  ingestKnowledge: (payload: { concept: string; information: string; sourceLabel?: string; fromCreator?: boolean }) =>
    request<{ record: KnowledgeRecord; edgesAdded: number }>('/api/knowledge/ingest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reviseKnowledge: (
    id: string,
    patch: { summary?: string; verificationStatus?: KnowledgeRecord['verificationStatus']; epistemicStatus?: KnowledgeRecord['epistemicStatus']; confidence?: number }
  ) =>
    request<{ record: KnowledgeRecord }>(`/api/knowledge/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  getGraph: () => request<{ records: KnowledgeRecord[]; edges: GraphEdge[] }>('/api/graph'),
  addGraphEdge: (payload: { sourceConcept: string; targetConcept: string; relation: string; weight?: number }) =>
    request<{ edge: GraphEdge }>('/api/graph/edge', { method: 'POST', body: JSON.stringify(payload) }),
  getMemory: (layer?: string) =>
    request<{ entries: MemoryEntry[]; knowledgeCount: number; edgeCount: number }>(
      `/api/memory${layer ? `?layer=${encodeURIComponent(layer)}` : ''}`
    ),
  consolidateMemory: () => request<{ consolidatedCount: number; summary: string }>('/api/memory/consolidate', { method: 'POST' }),

  // Vocabulary & Curiosity
  getVocabulary: (q = '') =>
    request<{ vocabulary: VocabularyEntry[] }>(`/api/vocabulary${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  addVocabulary: (payload: { word: string; language: 'en' | 'hi' | 'other'; meaning: string; context?: string; example?: string }) =>
    request<{ entry: VocabularyEntry }>('/api/vocabulary', { method: 'POST', body: JSON.stringify(payload) }),
  getCuriosity: () => request<{ questions: CuriosityQuestion[] }>('/api/curiosity'),
  addCuriosity: (payload: { question: string; topic: string; whyItMatters?: string; priority?: number }) =>
    request<{ question: CuriosityQuestion }>('/api/curiosity', { method: 'POST', body: JSON.stringify(payload) }),

  // Internet Research
  getResearch: () =>
    request<{
      queue: ResearchQueueItem[];
      sources: ResearchSourceRecord[];
      rateLimits?: { host: string; retryInSec: number; consecutive429s: number }[];
    }>('/api/research'),
  cleanupResearchQueue: () =>
    request<{ removedDuplicates: number; removedInvalid: number; removedCuriosity: number }>('/api/research/cleanup', {
      method: 'POST',
    }),
  queueResearch: (payload: { topic: string; targetUrl?: string | null; reason?: string; priority?: number }) =>
    request<{ item: ResearchQueueItem }>('/api/research/queue', { method: 'POST', body: JSON.stringify(payload) }),
  runResearch: (payload: { topic: string; targetUrl?: string | null; queueItemId?: string | null }) =>
    request<{
      topic: string;
      sourcesChecked: ResearchSourceRecord[];
      recordsCreated: KnowledgeRecord[];
      edgesAdded: number;
      vocabularyLearned: number;
      questionsGenerated: number;
      conflictsDetected: string[];
      limitationNote: string | null;
    }>('/api/research/run', { method: 'POST', body: JSON.stringify(payload) }),

  // Active Learning Prioritization Queue
  getActiveLearningQueue: () =>
    request<{ gaps: ActiveLearningGap[]; state: ActiveLearningState }>('/api/learning/active-queue'),
  scanActiveLearningQueue: (options?: { triggerBackground?: boolean; forceBackground?: boolean }) =>
    request<{
      gaps: ActiveLearningGap[];
      queuedCount: number;
      scheduledTopic: string | null;
      state: ActiveLearningState;
    }>('/api/learning/active-queue/scan', {
      method: 'POST',
      body: JSON.stringify(options ?? { triggerBackground: true, forceBackground: true }),
    }),
  updateActiveLearningConfig: (payload: { autoBackgroundEnabled: boolean }) =>
    request<{ state: ActiveLearningState }>('/api/learning/active-queue/config', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  researchActiveLearningGap: (payload: { topic: string; domain?: string | null }) =>
    request<{
      result: {
        topic: string;
        recordsCreated: KnowledgeRecord[];
        edgesAdded: number;
        vocabularyLearned: number;
        limitationNote: string | null;
      };
      gaps: ActiveLearningGap[];
      state: ActiveLearningState;
    }>('/api/learning/active-queue/research', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Autonomous Learning Scheduler
  runLearningCycle: () =>
    request<{ topic: string; summary: string; recordsCreated: number; edgesAdded: number; vocabularyLearned: number }>(
      '/api/learning/cycle',
      { method: 'POST' }
    ),
  controlScheduler: (
    action: 'START' | 'PAUSE' | 'RESUME' | 'STOP',
    config?: Partial<Pick<SchedulerState, 'learningBudget' | 'maxResearchDepth' | 'maxTaskDurationSec'>>
  ) =>
    request<{ scheduler: SchedulerState }>('/api/learning/scheduler', {
      method: 'POST',
      body: JSON.stringify({ action, config }),
    }),

  // Visual Learning
  getVisuals: () => request<{ observations: VisualObservation[] }>('/api/visual'),
  saveVisual: (payload: Omit<VisualObservation, 'id' | 'createdAt'>) =>
    request<{ observation: VisualObservation }>('/api/visual', { method: 'POST', body: JSON.stringify(payload) }),

  // Skill Laboratory
  getSkills: () =>
    request<{
      skills: SkillRecord[];
      blueprints: {
        key: string;
        name: string;
        description: string;
        requiredCapabilities: string[];
        inputSchema: string;
        outputSchema: string;
        code: string;
        knownLimitations: string;
      }[];
    }>('/api/skills'),
  createSkill: (payload: Record<string, unknown>) =>
    request<{ skill: SkillRecord }>('/api/skills', { method: 'POST', body: JSON.stringify(payload) }),
  testSkill: (id: string, code?: string) =>
    request<{ skill: SkillRecord }>(`/api/skills/${encodeURIComponent(id)}/test`, {
      method: 'POST',
      body: JSON.stringify(code ? { code } : {}),
    }),
  approveSkill: (id: string) =>
    request<{ skill: SkillRecord }>(`/api/skills/${encodeURIComponent(id)}/approve`, { method: 'POST' }),
  rollbackSkill: (id: string) =>
    request<{ skill: SkillRecord }>(`/api/skills/${encodeURIComponent(id)}/rollback`, { method: 'POST' }),
  executeSkill: (id: string, input: Record<string, unknown>) =>
    request<{ result: { success: boolean; output: unknown; error?: string; durationMs: number } }>(
      `/api/skills/${encodeURIComponent(id)}/execute`,
      { method: 'POST', body: JSON.stringify({ input }) }
    ),

  // Multi-Agent Lab
  getAgents: () => request<{ runs: AgentRun[] }>('/api/agents'),
  runAgents: (taskTitle: string, topic: string) =>
    request<{ run: AgentRun }>('/api/agents/run', { method: 'POST', body: JSON.stringify({ taskTitle, topic }) }),

  // Experiments
  getExperiments: () => request<{ experiments: ExperimentRecord[] }>('/api/experiments'),
  runExperiment: (payload: {
    simulationType: ExperimentRecord['simulationType'];
    hypothesis: string;
    expectedEvidence: string;
    parameters: Record<string, number>;
  }) => request<{ experiment: ExperimentRecord }>('/api/experiments/run', { method: 'POST', body: JSON.stringify(payload) }),

  // Evaluations
  getEvaluations: () => request<{ evaluations: EvaluationRun[] }>('/api/evaluations'),
  runEvaluation: () => request<{ evaluation: EvaluationRun }>('/api/evaluations/run', { method: 'POST' }),

  // Self-Improvement
  getImprovements: () => request<{ proposals: ImprovementProposal[] }>('/api/improvements'),
  runBenchmark: (targetSubsystem: string) =>
    request<{ proposal: ImprovementProposal }>('/api/improvements/benchmark', {
      method: 'POST',
      body: JSON.stringify({ targetSubsystem }),
    }),
  actOnImprovement: (id: string, action: 'APPROVE_DEPLOY' | 'ROLLBACK') =>
    request<{ proposal: ImprovementProposal }>(`/api/improvements/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),

  // History & Settings
  getHistory: () =>
    request<{ identity: IdentityRecord; auditLogs: AuditLogEntry[]; episodic: MemoryEntry[] }>('/api/history'),
  updateCreator: (payload: Partial<Pick<CreatorProfile, 'notes' | 'assignedObjectives'>>) =>
    request<{ creator: CreatorProfile }>('/api/settings/creator', { method: 'PUT', body: JSON.stringify(payload) }),
  updateSecurity: (payload: Partial<SecurityPolicy>) =>
    request<{ securityPolicy: SecurityPolicy }>('/api/settings/security', { method: 'PUT', body: JSON.stringify(payload) }),
  exportBackup: () => request<Record<string, unknown>>('/api/backup'),
  restoreBackup: (payload: Record<string, unknown>) =>
    request<{ restoredKnowledge: number; restoredVocab: number }>('/api/restore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  resetToBirth: () =>
    request<{ ok: boolean; snapshot: SystemSnapshot }>('/api/reset', {
      method: 'POST',
      body: JSON.stringify({ confirm: 'RESET_ELYON_TO_STAGE_0' }),
    }),
};
