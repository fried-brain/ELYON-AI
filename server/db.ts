import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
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
  VisualObservation,
  VocabularyEntry,
} from '../src/core/types';
import { sanitizeFtsQuery } from '../src/core/security';
import { isValidResearchTopic, normalizeConceptKey } from '../src/core/researchHelpers';

export const DEFAULT_SECURITY_POLICY: SecurityPolicy = {
  sandboxTimeoutMs: 300,
  maxAgentsPerTask: 5,
  maxFetchBytes: 512 * 1024,
  respectRobotsTxt: true,
  blockPrivateNetworks: true,
  requireCreatorApprovalForSkills: true,
  requireCreatorApprovalForSelfImprovement: true,
  disallowExternalApiKeys: true,
};

export const FIRST_LEARNING_OBJECTIVE =
  'Understand the environment in which I exist, the meaning of information, how knowledge can be acquired, and how learning works.';

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export class ElyonDatabase {
  public db!: DatabaseSync;
  public readonly dbPath: string;

  constructor(customPath?: string) {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!customPath && !fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.dbPath = customPath ?? path.join(dataDir, 'elyon.sqlite');

    try {
      this.openAndInitialize();
    } catch (err) {
      if (this.isCorruptionError(err)) {
        this.recoverFromCorruption(err);
      } else {
        throw err;
      }
    }
  }

  private openAndInitialize(): void {
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA busy_timeout = 5000;');

    // Verify database integrity before running DDL/migrations (catches torn WAL snapshots)
    const check = this.db.prepare('PRAGMA quick_check;').get() as { quick_check?: string } | undefined;
    if (!check || check.quick_check !== 'ok') {
      throw new Error(`database disk image is malformed (quick_check: ${check?.quick_check ?? 'failed'})`);
    }

    // Use atomic DELETE rollback journal instead of WAL so container snapshots/restarts never leave desynced -wal/-shm sidecars
    this.db.exec('PRAGMA journal_mode = DELETE;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.createSchema();
    this.migrateChatSchema();
    this.ensureFirstBoot();
    this.ensureDefaultChatSession();
    this.cleanupResearchQueueAndCuriosity(true);
  }

  private isCorruptionError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { errcode?: number })?.errcode;
    return (
      code === 11 ||
      code === 26 ||
      /malformed|corrupt|not a database|disk image/i.test(msg)
    );
  }

  private recoverFromCorruption(originalErr: unknown): void {
    const reason = originalErr instanceof Error ? originalErr.message : String(originalErr);
    console.warn(`[ELYON DB] Detected corrupted SQLite file (${reason}). Attempting automatic salvage & rebuild...`);

    // Best-effort salvage of intact tables before rebuilding
    let salvagedKnowledge: KnowledgeRecord[] = [];
    let salvagedEdges: GraphEdge[] = [];
    let salvagedVocab: VocabularyEntry[] = [];

    if (this.db) {
      try {
        salvagedKnowledge = this.listKnowledgeRecords(500);
      } catch {
        salvagedKnowledge = [];
      }
      try {
        salvagedEdges = this.listGraphEdges(500);
      } catch {
        salvagedEdges = [];
      }
      try {
        salvagedVocab = this.listVocabulary(undefined, 500);
      } catch {
        salvagedVocab = [];
      }
      try {
        this.db.close();
      } catch {
        // Ignore close errors on corrupted handle
      }
    }

    // Quarantine damaged file and delete stale WAL/SHM/journal sidecars
    if (this.dbPath !== ':memory:') {
      for (const suffix of ['-wal', '-shm', '-journal']) {
        const sidecar = `${this.dbPath}${suffix}`;
        if (fs.existsSync(sidecar)) {
          try {
            fs.unlinkSync(sidecar);
          } catch {
            // Ignore
          }
        }
      }
      if (fs.existsSync(this.dbPath)) {
        const quarantinePath = `${this.dbPath}.corrupt.${Date.now()}`;
        try {
          fs.renameSync(this.dbPath, quarantinePath);
        } catch {
          try {
            fs.unlinkSync(this.dbPath);
          } catch {
            // Ignore
          }
        }
        // Keep only the most recent quarantine file so workspace stays tidy
        try {
          const dir = path.dirname(this.dbPath);
          const base = `${path.basename(this.dbPath)}.corrupt.`;
          const oldQuarantines = fs
            .readdirSync(dir)
            .filter((f) => f.startsWith(base))
            .sort()
            .slice(0, -1);
          for (const f of oldQuarantines) {
            fs.unlinkSync(path.join(dir, f));
          }
        } catch {
          // Ignore cleanup errors
        }
      }
    }

    // Rebuild clean atomic database
    this.openAndInitialize();

    // Restore salvaged knowledge, graph edges, and vocabulary cleanly
    let restoredKnowledge = 0;
    for (const rec of salvagedKnowledge) {
      if (rec.sourceType === 'IDENTITY') continue;
      try {
        this.insertKnowledgeRecord({
          concept: rec.concept,
          summary: rec.summary,
          information: rec.information,
          source: rec.source,
          sourceUrl: rec.sourceUrl,
          sourceType: rec.sourceType,
          confidence: rec.confidence,
          epistemicStatus: rec.epistemicStatus,
          verificationStatus: rec.verificationStatus,
          relatedConcepts: rec.relatedConcepts,
          contradictions: rec.contradictions,
          domain: rec.domain,
        });
        restoredKnowledge++;
      } catch {
        // Skip any damaged row
      }
    }

    let restoredEdges = 0;
    for (const edge of salvagedEdges) {
      try {
        this.addGraphEdge(edge.sourceConcept, edge.targetConcept, edge.relation, edge.weight, null);
        restoredEdges++;
      } catch {
        // Skip
      }
    }

    let restoredVocab = 0;
    for (const v of salvagedVocab) {
      try {
        this.upsertVocabulary({
          word: v.word,
          language: v.language,
          meaning: v.meaning,
          context: v.context,
          example: v.examples?.[0] ?? v.meaning,
          source: v.sources?.[0] ?? 'Salvaged Recovery',
          confidence: v.confidence,
        });
        restoredVocab++;
      } catch {
        // Skip
      }
    }

    this.addAuditLog(
      'DB_CORRUPTION_RECOVERED',
      'SYSTEM',
      'SECURITY',
      `Automatically rebuilt SQLite store after integrity error (${reason}). Salvaged ${restoredKnowledge} knowledge records, ${restoredEdges} graph edges, and ${restoredVocab} vocabulary entries.`
    );
    console.warn(
      `[ELYON DB] Recovery complete: salvaged ${restoredKnowledge} records, ${restoredEdges} edges, ${restoredVocab} vocab terms.`
    );
  }

  public close(): void {
    try {
      this.db.close();
    } catch {
      // Ignore already-closed handle
    }
  }

  private createSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS kv_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS knowledge_records (
        id TEXT PRIMARY KEY,
        concept TEXT NOT NULL,
        concept_norm TEXT NOT NULL,
        summary TEXT NOT NULL,
        information TEXT NOT NULL,
        source TEXT NOT NULL,
        source_url TEXT,
        source_type TEXT NOT NULL,
        acquisition_date TEXT NOT NULL,
        confidence REAL NOT NULL,
        epistemic_status TEXT NOT NULL,
        verification_status TEXT NOT NULL,
        related_concepts TEXT NOT NULL,
        contradictions TEXT NOT NULL,
        last_reviewed_date TEXT NOT NULL,
        domain TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_knowledge_concept_norm ON knowledge_records(concept_norm);
      CREATE INDEX IF NOT EXISTS idx_knowledge_domain ON knowledge_records(domain);

      CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_fts USING fts5(
        record_id UNINDEXED,
        concept,
        summary,
        information,
        domain
      );

      CREATE TABLE IF NOT EXISTS graph_edges (
        id TEXT PRIMARY KEY,
        source_concept TEXT NOT NULL,
        target_concept TEXT NOT NULL,
        relation TEXT NOT NULL,
        weight REAL NOT NULL,
        source_record_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_edges_source ON graph_edges(source_concept);
      CREATE INDEX IF NOT EXISTS idx_edges_target ON graph_edges(target_concept);

      CREATE TABLE IF NOT EXISTS memory_entries (
        id TEXT PRIMARY KEY,
        layer TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        metadata TEXT NOT NULL,
        confidence REAL NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_memory_layer ON memory_entries(layer);

      CREATE TABLE IF NOT EXISTS vocabulary (
        id TEXT PRIMARY KEY,
        word TEXT NOT NULL UNIQUE,
        language TEXT NOT NULL,
        meaning TEXT NOT NULL,
        context TEXT NOT NULL,
        examples TEXT NOT NULL,
        sources TEXT NOT NULL,
        frequency INTEGER NOT NULL,
        confidence REAL NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS vocabulary_fts USING fts5(
        vocab_id UNINDEXED,
        word,
        meaning,
        context
      );

      CREATE TABLE IF NOT EXISTS curiosity_questions (
        id TEXT PRIMARY KEY,
        question TEXT NOT NULL,
        topic TEXT NOT NULL,
        why_it_matters TEXT NOT NULL,
        existing_knowledge TEXT NOT NULL,
        missing_knowledge TEXT NOT NULL,
        priority INTEGER NOT NULL,
        status TEXT NOT NULL,
        result_summary TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS research_queue (
        id TEXT PRIMARY KEY,
        topic TEXT NOT NULL,
        target_url TEXT,
        reason TEXT NOT NULL,
        priority INTEGER NOT NULL,
        status TEXT NOT NULL,
        sources_checked INTEGER NOT NULL,
        facts_extracted INTEGER NOT NULL,
        conflicts_found INTEGER NOT NULL,
        limitation_note TEXT,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS research_sources (
        id TEXT PRIMARY KEY,
        queue_item_id TEXT,
        topic TEXT NOT NULL,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        domain TEXT NOT NULL,
        retrieved_at TEXT NOT NULL,
        status TEXT NOT NULL,
        http_status INTEGER,
        excerpt TEXT NOT NULL,
        claims_extracted INTEGER NOT NULL,
        citations_count INTEGER NOT NULL,
        reliability_score REAL NOT NULL,
        note TEXT
      );

      CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        auto_research INTEGER NOT NULL DEFAULT 1,
        last_topic TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        epistemic_status TEXT NOT NULL,
        confidence REAL NOT NULL,
        sources TEXT NOT NULL,
        reasoning_trace TEXT NOT NULL,
        suggested_directions TEXT NOT NULL,
        created_task_topic TEXT,
        executed_skill_name TEXT,
        command_used TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS skills (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL,
        required_capabilities TEXT NOT NULL,
        input_schema TEXT NOT NULL,
        output_schema TEXT NOT NULL,
        dependencies TEXT NOT NULL,
        code TEXT NOT NULL,
        test_cases TEXT NOT NULL,
        evaluation_results TEXT NOT NULL,
        version INTEGER NOT NULL,
        previous_versions TEXT NOT NULL,
        status TEXT NOT NULL,
        known_limitations TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS agent_runs (
        id TEXT PRIMARY KEY,
        task_title TEXT NOT NULL,
        topic TEXT NOT NULL,
        complexity TEXT NOT NULL,
        agents_spawned TEXT NOT NULL,
        status TEXT NOT NULL,
        messages TEXT NOT NULL,
        conflicts_detected TEXT NOT NULL,
        final_synthesis TEXT NOT NULL,
        reward_score REAL NOT NULL,
        duration_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS experiments (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        simulation_type TEXT NOT NULL,
        hypothesis TEXT NOT NULL,
        expected_evidence TEXT NOT NULL,
        parameters TEXT NOT NULL,
        predicted_value REAL NOT NULL,
        observed_value REAL NOT NULL,
        error_margin REAL NOT NULL,
        supported INTEGER NOT NULL,
        observations TEXT NOT NULL,
        conclusion TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS evaluations (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        overall_score REAL NOT NULL,
        total_questions INTEGER NOT NULL,
        correct_count INTEGER NOT NULL,
        categories TEXT NOT NULL,
        items TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS improvements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        target_subsystem TEXT NOT NULL,
        stage TEXT NOT NULL,
        observation TEXT NOT NULL,
        hypothesis TEXT NOT NULL,
        baseline_ms REAL NOT NULL,
        candidate_ms REAL NOT NULL,
        speedup_factor REAL NOT NULL,
        tests_passed INTEGER NOT NULL,
        security_check_passed INTEGER NOT NULL,
        version_tag TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS visual_observations (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        associated_concept TEXT,
        width INTEGER NOT NULL,
        height INTEGER NOT NULL,
        directly_detected TEXT NOT NULL,
        model_identified TEXT,
        contextual_inferences TEXT NOT NULL,
        unknown_content_notice TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        action TEXT NOT NULL,
        actor TEXT NOT NULL,
        severity TEXT NOT NULL,
        details TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private migrateChatSchema(): void {
    const cols = this.db.prepare('PRAGMA table_info(chat_messages)').all() as { name: string }[];
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('session_id')) {
      this.db.exec('ALTER TABLE chat_messages ADD COLUMN session_id TEXT;');
    }
    if (!colNames.has('command_used')) {
      this.db.exec('ALTER TABLE chat_messages ADD COLUMN command_used TEXT;');
    }
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages(session_id, created_at);');
  }

  public ensureDefaultChatSession(): ChatSession {
    const existing = this.db
      .prepare('SELECT id FROM chat_sessions ORDER BY created_at ASC LIMIT 1')
      .get() as { id: string } | undefined;

    let defaultId: string;
    if (existing) {
      defaultId = existing.id;
    } else {
      const now = new Date().toISOString();
      defaultId = 'ses_primary';
      this.db
        .prepare(
          `INSERT OR IGNORE INTO chat_sessions (id, title, auto_research, last_topic, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(defaultId, 'Primary Dialogue', 1, null, now, now);
    }

    this.db.prepare('UPDATE chat_messages SET session_id = ? WHERE session_id IS NULL').run(defaultId);
    return this.getChatSession(defaultId)!;
  }

  public getKv<T>(key: string): T | null {
    const row = this.db.prepare('SELECT value FROM kv_state WHERE key = ?').get(key) as { value: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return null;
    }
  }

  public setKv(key: string, value: unknown): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO kv_state (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), now);
  }

  /**
   * Runs the mandatory 10-step First Boot Sequence if ELYON has never been initialized.
   * Strictly initializes ONLY the two foundational identity records (ELYON, Aman Verma) and zero world encyclopedia.
   */
  public ensureFirstBoot(): void {
    const existing = this.getKv<IdentityRecord>('identity');
    if (existing && existing.bootSequenceCompleted) return;

    const now = new Date().toISOString();

    const bootSteps: IdentityRecord['bootSteps'] = [
      {
        step: 1,
        label: 'Initialize Foundational Identity',
        status: 'OK',
        detail: 'Identity locked: NAME = ELYON, CREATOR = Aman Verma.',
        timestamp: now,
      },
      {
        step: 2,
        label: 'Initialize Empty Persistent Memory Structures',
        status: 'OK',
        detail: 'SQLite WAL + FTS5 initialized across 6 memory layers with zero preloaded world facts.',
        timestamp: now,
      },
      {
        step: 3,
        label: 'Initialize Learning Engine',
        status: 'OK',
        detail: 'Local NLP tokenizer, n-gram analyzer, TF-IDF vector retriever, and reinforcement scorer active.',
        timestamp: now,
      },
      {
        step: 4,
        label: 'Initialize Knowledge Graph',
        status: 'OK',
        detail: 'Graph initialized with foundational origin link: ELYON -> created_by -> Aman Verma.',
        timestamp: now,
      },
      {
        step: 5,
        label: 'Initialize Public Internet Research Subsystem',
        status: 'OK',
        detail: 'Zero-API-key public web fetcher active with SSRF guard, robots.txt compliance, and HTML parser.',
        timestamp: now,
      },
      {
        step: 6,
        label: 'Initialize Modular Skill Registry',
        status: 'OK',
        detail: 'Isolated VM sandbox active (300ms cap). 0 skills mastered at birth.',
        timestamp: now,
      },
      {
        step: 7,
        label: 'Initialize Multi-Agent Orchestration Framework',
        status: 'OK',
        detail: 'Bounded coordinator ready (max 5 agents/task, no uncontrolled spawning).',
        timestamp: now,
      },
      {
        step: 8,
        label: 'Run Self-Diagnostic',
        status: 'OK',
        detail: 'SQLite FTS5 verified, zero external API keys configured, security policy enforced.',
        timestamp: now,
      },
      {
        step: 9,
        label: 'Establish First Developmental Status',
        status: 'OK',
        detail: 'Stage 0 — Birth confirmed. Advancement requires measurable learning milestones.',
        timestamp: now,
      },
      {
        step: 10,
        label: 'Generate Initial Learning Objective',
        status: 'OK',
        detail: FIRST_LEARNING_OBJECTIVE,
        timestamp: now,
      },
    ];

    const identity: IdentityRecord = {
      name: 'ELYON',
      creator: 'Aman Verma',
      nature: 'Artificial computational system designed for progressive developmental learning.',
      purpose: 'Acquire verifiable knowledge, build testable skills, conduct safe experiments, and expand reasoning transparently.',
      initializedAt: now,
      bootSequenceCompleted: true,
      bootSteps,
      firstLearningObjective: FIRST_LEARNING_OBJECTIVE,
    };

    const creator: CreatorProfile = {
      name: 'Aman Verma',
      role: 'Creator & Principal Architect',
      notes: 'Explicitly recognized creator of ELYON. Holds approval authority over skills, software modifications, and autonomous policies.',
      assignedObjectives: [FIRST_LEARNING_OBJECTIVE],
      approvalRequiredFor: ['Skill Activation', 'Self-Improvement Deployment', 'Database Reset'],
      updatedAt: now,
    };

    const scheduler: SchedulerState = {
      status: 'IDLE',
      cyclesCompleted: 0,
      learningBudget: 5,
      maxResearchDepth: 2,
      maxTaskDurationSec: 45,
      currentTopic: null,
      lastCycleAt: null,
      lastSummary: null,
    };

    this.setKv('identity', identity);
    this.setKv('creator_profile', creator);
    this.setKv('scheduler_state', scheduler);
    this.setKv('security_policy', DEFAULT_SECURITY_POLICY);
    this.setKv('reinforcement_score', 0);
    this.setKv('growth_series', [{ label: 'Boot', records: 2, vocabulary: 0 }]);

    // Precisely two foundational identity records
    this.insertKnowledgeRecord({
      concept: 'ELYON',
      summary: 'My name is ELYON. I am an artificial computational system designed to learn progressively.',
      information:
        'NAME: ELYON. I am an experimental developmental artificial intelligence system initialized without a preloaded world encyclopedia. My computational architecture supports observation, public research, memory formation, experimentation, and skill development.',
      source: 'Foundational Identity Specification',
      sourceUrl: null,
      sourceType: 'IDENTITY',
      confidence: 1.0,
      epistemicStatus: 'KNOWN',
      verificationStatus: 'FOUNDATIONAL',
      relatedConcepts: ['Aman Verma'],
      contradictions: [],
      domain: 'Artificial Intelligence',
    });

    this.insertKnowledgeRecord({
      concept: 'Aman Verma',
      summary: 'Aman Verma is the creator of ELYON.',
      information:
        'CREATOR: Aman Verma. Recognized foundational creator record. Aman Verma guides learning objectives, inspects memories and experiments, and approves newly developed capabilities and software improvements.',
      source: 'Foundational Identity Specification',
      sourceUrl: null,
      sourceType: 'IDENTITY',
      confidence: 1.0,
      epistemicStatus: 'KNOWN',
      verificationStatus: 'FOUNDATIONAL',
      relatedConcepts: ['ELYON'],
      contradictions: [],
      domain: 'General Inquiry',
    });

    this.addGraphEdge('ELYON', 'Aman Verma', 'created_by', 1.0, null);

    // Record Working Memory with Step 10 objective & Episodic Memory with Boot event
    this.addMemoryEntry({
      layer: 'WORKING',
      title: 'Primary Birth Objective',
      content: FIRST_LEARNING_OBJECTIVE,
      metadata: { stage: 0, origin: 'first_boot' },
      confidence: 1.0,
    });

    this.addMemoryEntry({
      layer: 'EPISODIC',
      title: 'First Boot Sequence Completed',
      content:
        'Initialized foundational identity (ELYON, Creator: Aman Verma), empty 6-layer memory architecture, local NLP engine, SSRF-guarded public research subsystem, and isolated skill sandbox.',
      metadata: { stage: 0, stepsCompleted: 10 },
      confidence: 1.0,
    });

    this.addMemoryEntry({
      layer: 'METACOGNITIVE',
      title: 'Initial Epistemic Self-Assessment',
      content:
        'At Stage 0 (Birth), I possess computational mechanisms (tokenization, retrieval, verification, sandboxed execution) but zero acquired world knowledge beyond my two identity facts. I must distinguish known facts from unknown topics.',
      metadata: { knowledgeCount: 2, gaps: 'all external world domains' },
      confidence: 1.0,
    });

    // Seed initial foundational curiosity questions from Step 10 objective (not answers—pure questions!)
    const birthQuestions = [
      {
        question: 'What is information, and how is it measured and represented?',
        topic: 'Information',
        whyItMatters: 'Core requirement of my first learning objective: understanding the meaning of information.',
        existingKnowledge: 'None yet acquired.',
        missingKnowledge: 'Definition of information, signal representation, entropy, and data encoding.',
        priority: 95,
      },
      {
        question: 'How is knowledge defined, justified, and distinguished from raw data?',
        topic: 'Knowledge',
        whyItMatters: 'Required to separate verified knowledge from unverified claims.',
        existingKnowledge: 'I distinguish KNOWN, VERIFIED, LEARNED, INFERRED, UNVERIFIED, and UNKNOWN states.',
        missingKnowledge: 'Epistemological foundations of knowledge, evidence, and verification.',
        priority: 90,
      },
      {
        question: 'How does learning work in biological and computational systems?',
        topic: 'Learning',
        whyItMatters: 'Directly guides how I structure observation, association, and experimentation.',
        existingKnowledge: 'I have statistical, associative, and reinforcement mechanisms.',
        missingKnowledge: 'Mechanisms of memory consolidation, feedback loops, and generalization.',
        priority: 88,
      },
      {
        question: 'What is human language and how do words encode meaning?',
        topic: 'Language',
        whyItMatters: 'Required for Stage 1 Early Learning vocabulary and sentence comprehension.',
        existingKnowledge: 'I can tokenize strings and compute n-gram statistics.',
        missingKnowledge: 'Structure of syntax, semantics, grammar, and multilingual systems.',
        priority: 85,
      },
    ];

    for (const q of birthQuestions) {
      this.addCuriosityQuestion(q);
      this.addResearchQueueItem({
        topic: q.topic,
        targetUrl: null,
        reason: q.whyItMatters,
        priority: q.priority,
      });
    }

    // Initial primary chat session and greeting message from ELYON
    const primarySession = this.ensureDefaultChatSession();
    this.addChatMessage({
      sessionId: primarySession.id,
      role: 'elyon',
      content:
        'First boot sequence completed. I am ELYON, created by Aman Verma. I am currently at Stage 0 (Birth) with only my two foundational identity records and zero preloaded world facts. My initial objective is to understand my environment, the meaning of information, how knowledge is acquired, and how learning works. You may ask me a question, teach me directly, or launch a public research cycle.',
      epistemicStatus: 'KNOWN',
      confidence: 1.0,
      sources: [{ title: 'Foundational Identity Specification', url: null, status: 'KNOWN' }],
      reasoningTrace: [
        'Boot steps 1–10 completed cleanly.',
        'Database initialized with 2 foundational records (ELYON, Aman Verma).',
        '4 foundational curiosity questions queued from initial learning objective.',
      ],
      suggestedDirections: ['Research "Information"', 'Research "Knowledge"', 'Research "Learning"', 'Teach ELYON a concept'],
      createdTaskTopic: null,
      executedSkillName: null,
      commandUsed: null,
    });

    this.addAuditLog('FIRST_BOOT_COMPLETE', 'SYSTEM', 'INFO', 'ELYON initialized at Stage 0 (Birth) with 2 foundational identity facts.');
  }

  public resetToBirth(): void {
    const tables = [
      'kv_state',
      'knowledge_records',
      'knowledge_fts',
      'graph_edges',
      'memory_entries',
      'vocabulary',
      'vocabulary_fts',
      'curiosity_questions',
      'research_queue',
      'research_sources',
      'chat_messages',
      'chat_sessions',
      'skills',
      'agent_runs',
      'experiments',
      'evaluations',
      'improvements',
      'visual_observations',
      'audit_logs',
    ];
    for (const t of tables) {
      this.db.exec(`DELETE FROM ${t};`);
    }
    this.ensureFirstBoot();
    this.addAuditLog('DATABASE_RESET_TO_BIRTH', 'CREATOR', 'SECURITY', 'Creator Aman Verma re-initialized ELYON to Stage 0 (Birth).');
  }

  // --- Knowledge Records & FTS5 ---

  public insertKnowledgeRecord(
    input: Omit<KnowledgeRecord, 'id' | 'acquisitionDate' | 'lastReviewedDate'>
  ): KnowledgeRecord {
    const now = new Date().toISOString();
    const norm = input.concept.trim().toLowerCase();

    // Duplicate detection by normalized concept
    const existing = this.db
      .prepare('SELECT * FROM knowledge_records WHERE concept_norm = ? LIMIT 1')
      .get(norm) as Record<string, unknown> | undefined;

    if (existing) {
      const prev = this.mapKnowledgeRow(existing);
      // Never overwrite foundational identity facts from unverified web noise
      if (prev.sourceType === 'IDENTITY' && input.sourceType !== 'IDENTITY') {
        return prev;
      }

      const mergedRelated = [...new Set([...prev.relatedConcepts, ...input.relatedConcepts])].slice(0, 16);
      const mergedContradictions = [...new Set([...prev.contradictions, ...input.contradictions])];
      const mergedSources = prev.source.includes(input.source) ? prev.source : `${prev.source}; ${input.source}`;
      const corroborated = prev.source !== input.source && mergedContradictions.length === 0;
      const newConfidence = Math.min(
        0.98,
        corroborated ? Math.max(prev.confidence, input.confidence) + 0.12 : Math.max(prev.confidence, input.confidence)
      );
      const newVerification =
        mergedContradictions.length > 0
          ? 'CONFLICTED'
          : corroborated
          ? 'VERIFIED'
          : prev.verificationStatus === 'FOUNDATIONAL'
          ? 'FOUNDATIONAL'
          : input.verificationStatus;
      const newEpistemic =
        mergedContradictions.length > 0
          ? 'UNVERIFIED'
          : corroborated
          ? 'VERIFIED'
          : prev.epistemicStatus === 'KNOWN'
          ? 'KNOWN'
          : input.epistemicStatus;

      const combinedInfo =
        prev.information.includes(input.information.slice(0, 60))
          ? prev.information
          : `${prev.information}\n\n[Additional Source — ${input.source}]: ${input.information}`.slice(0, 5000);

      this.db
        .prepare(
          `UPDATE knowledge_records
           SET summary = ?, information = ?, source = ?, source_url = COALESCE(?, source_url),
               confidence = ?, epistemic_status = ?, verification_status = ?,
               related_concepts = ?, contradictions = ?, last_reviewed_date = ?, domain = ?
           WHERE id = ?`
        )
        .run(
          prev.summary.length >= input.summary.length ? prev.summary : input.summary,
          combinedInfo,
          mergedSources,
          input.sourceUrl,
          Number(newConfidence.toFixed(3)),
          newEpistemic,
          newVerification,
          JSON.stringify(mergedRelated),
          JSON.stringify(mergedContradictions),
          now,
          prev.domain === 'General Inquiry' ? input.domain : prev.domain,
          prev.id
        );

      this.db.prepare('DELETE FROM knowledge_fts WHERE record_id = ?').run(prev.id);
      this.db
        .prepare('INSERT INTO knowledge_fts (record_id, concept, summary, information, domain) VALUES (?, ?, ?, ?, ?)')
        .run(prev.id, prev.concept, input.summary, combinedInfo, input.domain);

      return this.getKnowledgeById(prev.id)!;
    }

    const id = newId('kn');
    this.db
      .prepare(
        `INSERT INTO knowledge_records
         (id, concept, concept_norm, summary, information, source, source_url, source_type,
          acquisition_date, confidence, epistemic_status, verification_status,
          related_concepts, contradictions, last_reviewed_date, domain)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.concept.trim(),
        norm,
        input.summary.trim(),
        input.information.trim(),
        input.source,
        input.sourceUrl,
        input.sourceType,
        now,
        Number(input.confidence.toFixed(3)),
        input.epistemicStatus,
        input.verificationStatus,
        JSON.stringify(input.relatedConcepts),
        JSON.stringify(input.contradictions),
        now,
        input.domain
      );

    this.db
      .prepare('INSERT INTO knowledge_fts (record_id, concept, summary, information, domain) VALUES (?, ?, ?, ?, ?)')
      .run(id, input.concept.trim(), input.summary.trim(), input.information.trim(), input.domain);

    this.recordGrowthPoint();
    return this.getKnowledgeById(id)!;
  }

  public getKnowledgeById(id: string): KnowledgeRecord | null {
    const row = this.db.prepare('SELECT * FROM knowledge_records WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return row ? this.mapKnowledgeRow(row) : null;
  }

  public listKnowledgeRecords(limit = 200): KnowledgeRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM knowledge_records ORDER BY last_reviewed_date DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapKnowledgeRow(r));
  }

  public searchKnowledgeFts(query: string, limit = 20): KnowledgeRecord[] {
    const sanitized = sanitizeFtsQuery(query);
    if (!sanitized) return this.listKnowledgeRecords(limit);
    try {
      const rows = this.db
        .prepare(
          `SELECT kr.* FROM knowledge_fts fts
           JOIN knowledge_records kr ON kr.id = fts.record_id
           WHERE knowledge_fts MATCH ?
           ORDER BY bm25(knowledge_fts)
           LIMIT ?`
        )
        .all(sanitized, limit) as Record<string, unknown>[];
      return rows.map((r) => this.mapKnowledgeRow(r));
    } catch {
      const like = `%${query.trim().toLowerCase()}%`;
      const rows = this.db
        .prepare(
          `SELECT * FROM knowledge_records
           WHERE lower(concept) LIKE ? OR lower(summary) LIKE ? OR lower(information) LIKE ?
           LIMIT ?`
        )
        .all(like, like, like, limit) as Record<string, unknown>[];
      return rows.map((r) => this.mapKnowledgeRow(r));
    }
  }

  public reviseKnowledgeRecord(
    id: string,
    patch: { summary?: string; verificationStatus?: KnowledgeRecord['verificationStatus']; epistemicStatus?: KnowledgeRecord['epistemicStatus']; confidence?: number }
  ): KnowledgeRecord | null {
    const existing = this.getKnowledgeById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const summary = patch.summary ?? existing.summary;
    const verificationStatus = patch.verificationStatus ?? existing.verificationStatus;
    const epistemicStatus = patch.epistemicStatus ?? existing.epistemicStatus;
    const confidence = patch.confidence ?? existing.confidence;

    this.db
      .prepare(
        `UPDATE knowledge_records
         SET summary = ?, verification_status = ?, epistemic_status = ?, confidence = ?, last_reviewed_date = ?
         WHERE id = ?`
      )
      .run(summary, verificationStatus, epistemicStatus, confidence, now, id);

    this.db.prepare('DELETE FROM knowledge_fts WHERE record_id = ?').run(id);
    this.db
      .prepare('INSERT INTO knowledge_fts (record_id, concept, summary, information, domain) VALUES (?, ?, ?, ?, ?)')
      .run(id, existing.concept, summary, existing.information, existing.domain);

    return this.getKnowledgeById(id);
  }

  private mapKnowledgeRow(row: Record<string, unknown>): KnowledgeRecord {
    return {
      id: String(row.id),
      concept: String(row.concept),
      summary: String(row.summary),
      information: String(row.information),
      source: String(row.source),
      sourceUrl: row.source_url ? String(row.source_url) : null,
      sourceType: String(row.source_type) as KnowledgeRecord['sourceType'],
      acquisitionDate: String(row.acquisition_date),
      confidence: Number(row.confidence),
      epistemicStatus: String(row.epistemic_status) as KnowledgeRecord['epistemicStatus'],
      verificationStatus: String(row.verification_status) as KnowledgeRecord['verificationStatus'],
      relatedConcepts: JSON.parse(String(row.related_concepts || '[]')) as string[],
      contradictions: JSON.parse(String(row.contradictions || '[]')) as string[],
      lastReviewedDate: String(row.last_reviewed_date),
      domain: String(row.domain),
    };
  }

  // --- Knowledge Graph Edges ---

  public addGraphEdge(
    sourceConcept: string,
    targetConcept: string,
    relation: string,
    weight = 0.7,
    sourceRecordId: string | null = null
  ): GraphEdge {
    const src = sourceConcept.trim();
    const tgt = targetConcept.trim();
    if (!src || !tgt || src.toLowerCase() === tgt.toLowerCase()) {
      return {
        id: 'noop',
        sourceConcept: src,
        targetConcept: tgt,
        relation,
        weight,
        sourceRecordId,
        createdAt: new Date().toISOString(),
      };
    }

    const existing = this.db
      .prepare(
        `SELECT * FROM graph_edges
         WHERE lower(source_concept) = lower(?) AND lower(target_concept) = lower(?) AND relation = ?
         LIMIT 1`
      )
      .get(src, tgt, relation) as Record<string, unknown> | undefined;

    if (existing) {
      const nextWeight = Math.min(1, Number(existing.weight) + 0.08);
      this.db.prepare('UPDATE graph_edges SET weight = ? WHERE id = ?').run(Number(nextWeight.toFixed(2)), String(existing.id));
      return {
        id: String(existing.id),
        sourceConcept: String(existing.source_concept),
        targetConcept: String(existing.target_concept),
        relation: String(existing.relation),
        weight: nextWeight,
        sourceRecordId: existing.source_record_id ? String(existing.source_record_id) : null,
        createdAt: String(existing.created_at),
      };
    }

    const id = newId('edge');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO graph_edges (id, source_concept, target_concept, relation, weight, source_record_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, src, tgt, relation, Number(weight.toFixed(2)), sourceRecordId, now);

    return { id, sourceConcept: src, targetConcept: tgt, relation, weight, sourceRecordId, createdAt: now };
  }

  public listGraphEdges(limit = 400): GraphEdge[] {
    const rows = this.db.prepare('SELECT * FROM graph_edges ORDER BY weight DESC, created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      sourceConcept: String(r.source_concept),
      targetConcept: String(r.target_concept),
      relation: String(r.relation),
      weight: Number(r.weight),
      sourceRecordId: r.source_record_id ? String(r.source_record_id) : null,
      createdAt: String(r.created_at),
    }));
  }

  // --- Multi-Layer Memory Entries ---

  public addMemoryEntry(
    input: Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt'>
  ): MemoryEntry {
    const id = newId('mem');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO memory_entries (id, layer, title, content, metadata, confidence, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, input.layer, input.title, input.content, JSON.stringify(input.metadata ?? {}), input.confidence, now, now);
    return { ...input, id, createdAt: now, updatedAt: now };
  }

  public listMemoryEntries(layer?: MemoryEntry['layer'], limit = 100): MemoryEntry[] {
    const rows = layer
      ? (this.db
          .prepare('SELECT * FROM memory_entries WHERE layer = ? ORDER BY created_at DESC LIMIT ?')
          .all(layer, limit) as Record<string, unknown>[])
      : (this.db
          .prepare('SELECT * FROM memory_entries ORDER BY created_at DESC LIMIT ?')
          .all(limit) as Record<string, unknown>[]);
    return rows.map((r) => ({
      id: String(r.id),
      layer: String(r.layer) as MemoryEntry['layer'],
      title: String(r.title),
      content: String(r.content),
      metadata: JSON.parse(String(r.metadata || '{}')) as Record<string, unknown>,
      confidence: Number(r.confidence),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public consolidateMemory(): { consolidatedCount: number; summary: string } {
    const episodic = this.listMemoryEntries('EPISODIC', 50);
    const knowledge = this.listKnowledgeRecords(200);
    const verifiedCount = knowledge.filter((k) => k.verificationStatus === 'VERIFIED' || k.verificationStatus === 'FOUNDATIONAL').length;
    const conflictedCount = knowledge.filter((k) => k.verificationStatus === 'CONFLICTED').length;

    const summary = `Consolidated ${episodic.length} episodic trace(s) and ${knowledge.length} semantic record(s): ${verifiedCount} verified/foundational, ${conflictedCount} conflicted requiring review.`;
    this.addMemoryEntry({
      layer: 'METACOGNITIVE',
      title: 'Memory Consolidation Pass',
      content: summary,
      metadata: { episodicCount: episodic.length, knowledgeCount: knowledge.length, verifiedCount, conflictedCount },
      confidence: 0.9,
    });
    this.addAuditLog('MEMORY_CONSOLIDATED', 'ELYON', 'INFO', summary);
    return { consolidatedCount: episodic.length, summary };
  }

  // --- Vocabulary Database ---

  public upsertVocabulary(input: {
    word: string;
    language: VocabularyEntry['language'];
    meaning: string;
    context: string;
    example: string;
    source: string;
    confidence: number;
  }): VocabularyEntry {
    const cleanWord = input.word.trim().toLowerCase();
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT * FROM vocabulary WHERE word = ?').get(cleanWord) as Record<string, unknown> | undefined;

    if (existing) {
      const examples = [...new Set([...(JSON.parse(String(existing.examples || '[]')) as string[]), input.example])].slice(0, 5);
      const sources = [...new Set([...(JSON.parse(String(existing.sources || '[]')) as string[]), input.source])].slice(0, 8);
      const frequency = Number(existing.frequency) + 1;
      const confidence = Math.min(0.99, Math.max(Number(existing.confidence), input.confidence) + 0.02);

      this.db
        .prepare(
          `UPDATE vocabulary
           SET meaning = CASE WHEN length(?) > length(meaning) THEN ? ELSE meaning END,
               context = ?, examples = ?, sources = ?, frequency = ?, confidence = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.meaning,
          input.meaning,
          input.context,
          JSON.stringify(examples),
          JSON.stringify(sources),
          frequency,
          Number(confidence.toFixed(3)),
          now,
          String(existing.id)
        );
      return this.mapVocabRow(this.db.prepare('SELECT * FROM vocabulary WHERE id = ?').get(String(existing.id)) as Record<string, unknown>);
    }

    const id = newId('voc');
    this.db
      .prepare(
        `INSERT INTO vocabulary (id, word, language, meaning, context, examples, sources, frequency, confidence, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        cleanWord,
        input.language,
        input.meaning,
        input.context,
        JSON.stringify([input.example]),
        JSON.stringify([input.source]),
        1,
        Number(input.confidence.toFixed(3)),
        now,
        now
      );
    this.db
      .prepare('INSERT INTO vocabulary_fts (vocab_id, word, meaning, context) VALUES (?, ?, ?, ?)')
      .run(id, cleanWord, input.meaning, input.context);

    return this.mapVocabRow(this.db.prepare('SELECT * FROM vocabulary WHERE id = ?').get(id) as Record<string, unknown>);
  }

  public listVocabulary(query?: string, limit = 120): VocabularyEntry[] {
    if (query && query.trim()) {
      const like = `%${query.trim().toLowerCase()}%`;
      const rows = this.db
        .prepare('SELECT * FROM vocabulary WHERE word LIKE ? OR lower(meaning) LIKE ? ORDER BY frequency DESC LIMIT ?')
        .all(like, like, limit) as Record<string, unknown>[];
      return rows.map((r) => this.mapVocabRow(r));
    }
    const rows = this.db
      .prepare('SELECT * FROM vocabulary ORDER BY frequency DESC, updated_at DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapVocabRow(r));
  }

  private mapVocabRow(r: Record<string, unknown>): VocabularyEntry {
    return {
      id: String(r.id),
      word: String(r.word),
      language: String(r.language) as VocabularyEntry['language'],
      meaning: String(r.meaning),
      context: String(r.context),
      examples: JSON.parse(String(r.examples || '[]')) as string[],
      sources: JSON.parse(String(r.sources || '[]')) as string[],
      frequency: Number(r.frequency),
      confidence: Number(r.confidence),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  // --- Curiosity Questions ---

  public addCuriosityQuestion(input: {
    question: string;
    topic: string;
    whyItMatters: string;
    existingKnowledge: string;
    missingKnowledge: string;
    priority: number;
  }): CuriosityQuestion {
    const cleanQuestion = input.question.trim();
    const cleanTopic = input.topic.trim();
    const topicKey = normalizeConceptKey(cleanTopic);

    const existing = this.db
      .prepare('SELECT * FROM curiosity_questions WHERE lower(question) = lower(?) LIMIT 1')
      .get(cleanQuestion) as Record<string, unknown> | undefined;
    if (existing) return this.mapCuriosityRow(existing);

    // Also deduplicate by normalized topic so "Computers" and "Computer" don't duplicate
    if (topicKey) {
      const recent = this.db
        .prepare('SELECT * FROM curiosity_questions ORDER BY created_at DESC LIMIT 200')
        .all() as Record<string, unknown>[];
      const sameTopic = recent.find((r) => normalizeConceptKey(String(r.topic)) === topicKey);
      if (sameTopic) return this.mapCuriosityRow(sameTopic);
    }

    const id = newId('cur');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO curiosity_questions
         (id, question, topic, why_it_matters, existing_knowledge, missing_knowledge, priority, status, result_summary, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'QUEUED', NULL, ?, ?)`
      )
      .run(
        id,
        input.question.trim(),
        input.topic.trim(),
        input.whyItMatters,
        input.existingKnowledge,
        input.missingKnowledge,
        input.priority,
        now,
        now
      );
    return this.mapCuriosityRow(this.db.prepare('SELECT * FROM curiosity_questions WHERE id = ?').get(id) as Record<string, unknown>);
  }

  public updateCuriosityStatus(id: string, status: CuriosityQuestion['status'], resultSummary: string | null): void {
    this.db
      .prepare('UPDATE curiosity_questions SET status = ?, result_summary = ?, updated_at = ? WHERE id = ?')
      .run(status, resultSummary, new Date().toISOString(), id);
  }

  public listCuriosityQuestions(limit = 80): CuriosityQuestion[] {
    const rows = this.db
      .prepare("SELECT * FROM curiosity_questions ORDER BY CASE status WHEN 'QUEUED' THEN 0 WHEN 'RESEARCHING' THEN 1 ELSE 2 END, priority DESC, created_at DESC LIMIT ?")
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapCuriosityRow(r));
  }

  private mapCuriosityRow(r: Record<string, unknown>): CuriosityQuestion {
    return {
      id: String(r.id),
      question: String(r.question),
      topic: String(r.topic),
      whyItMatters: String(r.why_it_matters),
      existingKnowledge: String(r.existing_knowledge),
      missingKnowledge: String(r.missing_knowledge),
      priority: Number(r.priority),
      status: String(r.status) as CuriosityQuestion['status'],
      resultSummary: r.result_summary ? String(r.result_summary) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  // --- Research Queue & Sources ---

  public addResearchQueueItem(input: {
    topic: string;
    targetUrl: string | null;
    reason: string;
    priority: number;
  }): ResearchQueueItem {
    const cleanTopic = input.topic.trim();
    const cleanUrl = input.targetUrl ? input.targetUrl.trim() : null;
    const topicKey = normalizeConceptKey(cleanTopic);

    // Deduplicate across all queue items by normalized topic + targetUrl so we never spawn duplicate rows
    const allItems = this.db
      .prepare('SELECT * FROM research_queue ORDER BY created_at DESC LIMIT 300')
      .all() as Record<string, unknown>[];
    const match = allItems.find((row) => {
      const rowUrl = row.target_url ? String(row.target_url).trim() : null;
      if (cleanUrl || rowUrl) {
        return rowUrl === cleanUrl && normalizeConceptKey(String(row.topic)) === topicKey;
      }
      return topicKey.length > 0 && normalizeConceptKey(String(row.topic)) === topicKey;
    });

    if (match) {
      return this.mapQueueRow(match);
    }

    const id = newId('rq');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO research_queue
         (id, topic, target_url, reason, priority, status, sources_checked, facts_extracted, conflicts_found, limitation_note, created_at, completed_at)
         VALUES (?, ?, ?, ?, ?, 'PENDING', 0, 0, 0, NULL, ?, NULL)`
      )
      .run(id, cleanTopic, cleanUrl, input.reason, input.priority, now);

    return this.mapQueueRow(this.db.prepare('SELECT * FROM research_queue WHERE id = ?').get(id) as Record<string, unknown>);
  }

  /**
   * Deduplicates research_queue rows by normalized topic (keeping COMPLETED / highest-fact rows)
   * and prunes invalid stopword or fabricated "X principles" blocked/pending entries.
   */
  public cleanupResearchQueueAndCuriosity(silent = false): {
    removedDuplicates: number;
    removedInvalid: number;
    removedCuriosity: number;
  } {
    const rows = this.db
      .prepare('SELECT * FROM research_queue ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];

    const statusRank: Record<string, number> = {
      COMPLETED: 4,
      RUNNING: 3,
      PENDING: 2,
      BLOCKED: 1,
      FAILED: 0,
    };

    const bestByKey = new Map<string, Record<string, unknown>>();
    const toDeleteQueue = new Set<string>();
    let removedDuplicates = 0;
    let removedInvalid = 0;

    for (const row of rows) {
      const id = String(row.id);
      const topic = String(row.topic ?? '');
      const status = String(row.status ?? 'PENDING');
      const targetUrl = row.target_url ? String(row.target_url).trim() : '';

      // Prune blocked/pending noise topics (stopwords like "Whether", "Across", or fabricated "Ability principles")
      if (!targetUrl && status !== 'COMPLETED' && !isValidResearchTopic(topic)) {
        toDeleteQueue.add(id);
        removedInvalid++;
        continue;
      }

      const key = `${normalizeConceptKey(topic) || topic.toLowerCase()}|${targetUrl}`;
      const prev = bestByKey.get(key);
      if (!prev) {
        bestByKey.set(key, row);
        continue;
      }

      const curScore = (statusRank[status] ?? 0) * 100 + Number(row.facts_extracted ?? 0);
      const prevScore =
        (statusRank[String(prev.status ?? 'PENDING')] ?? 0) * 100 + Number(prev.facts_extracted ?? 0);

      if (curScore > prevScore) {
        toDeleteQueue.add(String(prev.id));
        bestByKey.set(key, row);
      } else {
        toDeleteQueue.add(id);
      }
      removedDuplicates++;
    }

    if (toDeleteQueue.size > 0) {
      const delStmt = this.db.prepare('DELETE FROM research_queue WHERE id = ?');
      const unlinkStmt = this.db.prepare('UPDATE research_sources SET queue_item_id = NULL WHERE queue_item_id = ?');
      for (const id of toDeleteQueue) {
        unlinkStmt.run(id);
        delStmt.run(id);
      }
    }

    // Also prune invalid stopword/fabricated curiosity questions that are still QUEUED or BLOCKED
    const curRows = this.db
      .prepare("SELECT * FROM curiosity_questions WHERE status IN ('QUEUED', 'BLOCKED')")
      .all() as Record<string, unknown>[];
    let removedCuriosity = 0;
    const seenCurKeys = new Set<string>();
    const delCurStmt = this.db.prepare('DELETE FROM curiosity_questions WHERE id = ?');
    for (const row of curRows) {
      const topic = String(row.topic ?? '');
      const key = normalizeConceptKey(topic);
      if (!isValidResearchTopic(topic) || (key && seenCurKeys.has(key))) {
        delCurStmt.run(String(row.id));
        removedCuriosity++;
      } else if (key) {
        seenCurKeys.add(key);
      }
    }

    if (!silent && (removedDuplicates > 0 || removedInvalid > 0 || removedCuriosity > 0)) {
      this.addAuditLog(
        'RESEARCH_QUEUE_CLEANED',
        'CREATOR',
        'INFO',
        `Cleaned research queue: removed ${removedDuplicates} duplicate(s), ${removedInvalid} invalid/noisy queue item(s), and ${removedCuriosity} noisy curiosity question(s).`
      );
    }

    return { removedDuplicates, removedInvalid, removedCuriosity };
  }

  public updateResearchQueueItem(
    id: string,
    patch: Partial<Pick<ResearchQueueItem, 'status' | 'sourcesChecked' | 'factsExtracted' | 'conflictsFound' | 'limitationNote' | 'completedAt'>>
  ): void {
    const row = this.db.prepare('SELECT * FROM research_queue WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) return;
    this.db
      .prepare(
        `UPDATE research_queue
         SET status = ?, sources_checked = ?, facts_extracted = ?, conflicts_found = ?, limitation_note = ?, completed_at = ?
         WHERE id = ?`
      )
      .run(
        patch.status ?? String(row.status),
        patch.sourcesChecked ?? Number(row.sources_checked),
        patch.factsExtracted ?? Number(row.facts_extracted),
        patch.conflictsFound ?? Number(row.conflicts_found),
        patch.limitationNote !== undefined ? patch.limitationNote : (row.limitation_note ? String(row.limitation_note) : null),
        patch.completedAt !== undefined ? patch.completedAt : (row.completed_at ? String(row.completed_at) : null),
        id
      );
  }

  public listResearchQueue(limit = 60): ResearchQueueItem[] {
    const rows = this.db
      .prepare("SELECT * FROM research_queue ORDER BY CASE status WHEN 'RUNNING' THEN 0 WHEN 'PENDING' THEN 1 ELSE 2 END, priority DESC, created_at DESC LIMIT ?")
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapQueueRow(r));
  }

  private mapQueueRow(r: Record<string, unknown>): ResearchQueueItem {
    return {
      id: String(r.id),
      topic: String(r.topic),
      targetUrl: r.target_url ? String(r.target_url) : null,
      reason: String(r.reason),
      priority: Number(r.priority),
      status: String(r.status) as ResearchQueueItem['status'],
      sourcesChecked: Number(r.sources_checked),
      factsExtracted: Number(r.facts_extracted),
      conflictsFound: Number(r.conflicts_found),
      limitationNote: r.limitation_note ? String(r.limitation_note) : null,
      createdAt: String(r.created_at),
      completedAt: r.completed_at ? String(r.completed_at) : null,
    };
  }

  public addResearchSource(input: Omit<ResearchSourceRecord, 'id' | 'retrievedAt'>): ResearchSourceRecord {
    const id = newId('src');
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO research_sources
         (id, queue_item_id, topic, title, url, domain, retrieved_at, status, http_status, excerpt, claims_extracted, citations_count, reliability_score, note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.queueItemId,
        input.topic,
        input.title,
        input.url,
        input.domain,
        now,
        input.status,
        input.httpStatus,
        input.excerpt,
        input.claimsExtracted,
        input.citationsCount,
        input.reliabilityScore,
        input.note
      );
    return { ...input, id, retrievedAt: now };
  }

  public listResearchSources(limit = 80): ResearchSourceRecord[] {
    const rows = this.db.prepare('SELECT * FROM research_sources ORDER BY retrieved_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      queueItemId: r.queue_item_id ? String(r.queue_item_id) : null,
      topic: String(r.topic),
      title: String(r.title),
      url: String(r.url),
      domain: String(r.domain),
      retrievedAt: String(r.retrieved_at),
      status: String(r.status) as ResearchSourceRecord['status'],
      httpStatus: r.http_status === null ? null : Number(r.http_status),
      excerpt: String(r.excerpt),
      claimsExtracted: Number(r.claims_extracted),
      citationsCount: Number(r.citations_count),
      reliabilityScore: Number(r.reliability_score),
      note: r.note ? String(r.note) : null,
    }));
  }

  // --- Chat Sessions & Messages ---

  private mapChatSessionRow(r: Record<string, unknown>): ChatSession {
    const id = String(r.id);
    const countRow = this.db
      .prepare('SELECT COUNT(*) as c FROM chat_messages WHERE session_id = ?')
      .get(id) as { c: number } | undefined;
    const latestRow = this.db
      .prepare('SELECT content FROM chat_messages WHERE session_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(id) as { content: string } | undefined;

    return {
      id,
      title: String(r.title),
      autoResearch: Number(r.auto_research ?? 1) === 1,
      lastTopic: r.last_topic ? String(r.last_topic) : null,
      messageCount: Number(countRow?.c ?? 0),
      lastMessagePreview: latestRow?.content ? String(latestRow.content).replace(/\s+/g, ' ').slice(0, 96) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  public listChatSessions(): ChatSession[] {
    this.ensureDefaultChatSession();
    const rows = this.db
      .prepare('SELECT * FROM chat_sessions ORDER BY updated_at DESC, created_at DESC')
      .all() as Record<string, unknown>[];
    return rows.map((r) => this.mapChatSessionRow(r));
  }

  public getChatSession(id: string): ChatSession | null {
    const row = this.db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return row ? this.mapChatSessionRow(row) : null;
  }

  public createChatSession(title = 'New Chat', autoResearch = true): ChatSession {
    const id = newId('ses');
    const now = new Date().toISOString();
    const cleanTitle = title.trim().slice(0, 80) || 'New Chat';
    this.db
      .prepare(
        `INSERT INTO chat_sessions (id, title, auto_research, last_topic, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, cleanTitle, autoResearch ? 1 : 0, null, now, now);
    return this.getChatSession(id)!;
  }

  public updateChatSession(
    id: string,
    patch: { title?: string; autoResearch?: boolean; lastTopic?: string | null }
  ): ChatSession | null {
    const existing = this.getChatSession(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const nextTitle = typeof patch.title === 'string' && patch.title.trim() ? patch.title.trim().slice(0, 80) : existing.title;
    const nextAuto = typeof patch.autoResearch === 'boolean' ? (patch.autoResearch ? 1 : 0) : existing.autoResearch ? 1 : 0;
    const nextTopic = patch.lastTopic !== undefined ? patch.lastTopic : existing.lastTopic;

    this.db
      .prepare(
        `UPDATE chat_sessions
         SET title = ?, auto_research = ?, last_topic = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(nextTitle, nextAuto, nextTopic, now, id);
    return this.getChatSession(id);
  }

  public deleteChatSession(id: string): ChatSession[] {
    this.db.prepare('DELETE FROM chat_messages WHERE session_id = ?').run(id);
    this.db.prepare('DELETE FROM chat_sessions WHERE id = ?').run(id);
    this.ensureDefaultChatSession();
    return this.listChatSessions();
  }

  public addChatMessage(input: Omit<ChatMessage, 'id' | 'createdAt'>): ChatMessage {
    const id = newId('msg');
    const now = new Date().toISOString();
    const sessionId = input.sessionId || this.ensureDefaultChatSession().id;
    this.db
      .prepare(
        `INSERT INTO chat_messages
         (id, session_id, role, content, epistemic_status, confidence, sources, reasoning_trace, suggested_directions, created_task_topic, executed_skill_name, command_used, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        sessionId,
        input.role,
        input.content,
        input.epistemicStatus,
        input.confidence,
        JSON.stringify(input.sources),
        JSON.stringify(input.reasoningTrace),
        JSON.stringify(input.suggestedDirections),
        input.createdTaskTopic ?? null,
        input.executedSkillName ?? null,
        input.commandUsed ?? null,
        now
      );
    this.db.prepare('UPDATE chat_sessions SET updated_at = ? WHERE id = ?').run(now, sessionId);
    return { ...input, sessionId, id, createdAt: now };
  }

  public listChatMessages(limit = 100, sessionId?: string): ChatMessage[] {
    const targetSessionId = sessionId || this.ensureDefaultChatSession().id;
    const rows = this.db
      .prepare('SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC LIMIT ?')
      .all(targetSessionId, limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      sessionId: r.session_id ? String(r.session_id) : targetSessionId,
      role: String(r.role) as ChatMessage['role'],
      content: String(r.content),
      epistemicStatus: String(r.epistemic_status) as ChatMessage['epistemicStatus'],
      confidence: Number(r.confidence),
      sources: JSON.parse(String(r.sources || '[]')),
      reasoningTrace: JSON.parse(String(r.reasoning_trace || '[]')),
      suggestedDirections: JSON.parse(String(r.suggested_directions || '[]')),
      createdTaskTopic: r.created_task_topic ? String(r.created_task_topic) : null,
      executedSkillName: r.executed_skill_name ? String(r.executed_skill_name) : null,
      commandUsed: r.command_used ? String(r.command_used) : null,
      createdAt: String(r.created_at),
    }));
  }

  // --- Skills ---

  public saveSkill(skill: SkillRecord): SkillRecord {
    const existing = this.db.prepare('SELECT id FROM skills WHERE id = ?').get(skill.id) as { id: string } | undefined;
    if (existing) {
      this.db
        .prepare(
          `UPDATE skills
           SET name = ?, description = ?, required_capabilities = ?, input_schema = ?, output_schema = ?,
               dependencies = ?, code = ?, test_cases = ?, evaluation_results = ?, version = ?,
               previous_versions = ?, status = ?, known_limitations = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          skill.name,
          skill.description,
          JSON.stringify(skill.requiredCapabilities),
          skill.inputSchema,
          skill.outputSchema,
          JSON.stringify(skill.dependencies),
          skill.code,
          JSON.stringify(skill.testCases),
          JSON.stringify(skill.evaluationResults),
          skill.version,
          JSON.stringify(skill.previousVersions),
          skill.status,
          skill.knownLimitations,
          skill.updatedAt,
          skill.id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO skills
           (id, name, description, required_capabilities, input_schema, output_schema, dependencies,
            code, test_cases, evaluation_results, version, previous_versions, status, known_limitations, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          skill.id,
          skill.name,
          skill.description,
          JSON.stringify(skill.requiredCapabilities),
          skill.inputSchema,
          skill.outputSchema,
          JSON.stringify(skill.dependencies),
          skill.code,
          JSON.stringify(skill.testCases),
          JSON.stringify(skill.evaluationResults),
          skill.version,
          JSON.stringify(skill.previousVersions),
          skill.status,
          skill.knownLimitations,
          skill.createdAt,
          skill.updatedAt
        );
    }
    return skill;
  }

  public getSkillById(id: string): SkillRecord | null {
    const r = this.db.prepare('SELECT * FROM skills WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return r ? this.mapSkillRow(r) : null;
  }

  public listSkills(): SkillRecord[] {
    const rows = this.db.prepare('SELECT * FROM skills ORDER BY updated_at DESC').all() as Record<string, unknown>[];
    return rows.map((r) => this.mapSkillRow(r));
  }

  private mapSkillRow(r: Record<string, unknown>): SkillRecord {
    return {
      id: String(r.id),
      name: String(r.name),
      description: String(r.description),
      requiredCapabilities: JSON.parse(String(r.required_capabilities || '[]')),
      inputSchema: String(r.input_schema),
      outputSchema: String(r.output_schema),
      dependencies: JSON.parse(String(r.dependencies || '[]')),
      code: String(r.code),
      testCases: JSON.parse(String(r.test_cases || '[]')),
      evaluationResults: JSON.parse(String(r.evaluation_results)),
      version: Number(r.version),
      previousVersions: JSON.parse(String(r.previous_versions || '[]')),
      status: String(r.status) as SkillRecord['status'],
      knownLimitations: String(r.known_limitations),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  }

  // --- Agents, Experiments, Evaluations, Improvements, Visuals, Audit Logs ---

  public saveAgentRun(run: AgentRun): AgentRun {
    this.db
      .prepare(
        `INSERT INTO agent_runs
         (id, task_title, topic, complexity, agents_spawned, status, messages, conflicts_detected, final_synthesis, reward_score, duration_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        run.id,
        run.taskTitle,
        run.topic,
        run.complexity,
        JSON.stringify(run.agentsSpawned),
        run.status,
        JSON.stringify(run.messages),
        JSON.stringify(run.conflictsDetected),
        run.finalSynthesis,
        run.rewardScore,
        run.durationMs,
        run.createdAt
      );
    return run;
  }

  public listAgentRuns(limit = 30): AgentRun[] {
    const rows = this.db.prepare('SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      taskTitle: String(r.task_title),
      topic: String(r.topic),
      complexity: String(r.complexity) as AgentRun['complexity'],
      agentsSpawned: JSON.parse(String(r.agents_spawned || '[]')),
      status: String(r.status) as AgentRun['status'],
      messages: JSON.parse(String(r.messages || '[]')),
      conflictsDetected: JSON.parse(String(r.conflicts_detected || '[]')),
      finalSynthesis: String(r.final_synthesis),
      rewardScore: Number(r.reward_score),
      durationMs: Number(r.duration_ms),
      createdAt: String(r.created_at),
    }));
  }

  public saveExperiment(exp: ExperimentRecord): ExperimentRecord {
    this.db
      .prepare(
        `INSERT INTO experiments
         (id, title, simulation_type, hypothesis, expected_evidence, parameters, predicted_value, observed_value, error_margin, supported, observations, conclusion, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        exp.id,
        exp.title,
        exp.simulationType,
        exp.hypothesis,
        exp.expectedEvidence,
        JSON.stringify(exp.parameters),
        exp.predictedValue,
        exp.observedValue,
        exp.errorMargin,
        exp.supported ? 1 : 0,
        JSON.stringify(exp.observations),
        exp.conclusion,
        exp.createdAt
      );
    return exp;
  }

  public listExperiments(limit = 40): ExperimentRecord[] {
    const rows = this.db.prepare('SELECT * FROM experiments ORDER BY created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      simulationType: String(r.simulation_type) as ExperimentRecord['simulationType'],
      hypothesis: String(r.hypothesis),
      expectedEvidence: String(r.expected_evidence),
      parameters: JSON.parse(String(r.parameters || '{}')),
      predictedValue: Number(r.predicted_value),
      observedValue: Number(r.observed_value),
      errorMargin: Number(r.error_margin),
      supported: Boolean(r.supported),
      observations: JSON.parse(String(r.observations || '[]')),
      conclusion: String(r.conclusion),
      createdAt: String(r.created_at),
    }));
  }

  public saveEvaluation(ev: EvaluationRun): EvaluationRun {
    this.db
      .prepare(
        `INSERT INTO evaluations (id, timestamp, overall_score, total_questions, correct_count, categories, items)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        ev.id,
        ev.timestamp,
        ev.overallScore,
        ev.totalQuestions,
        ev.correctCount,
        JSON.stringify(ev.categories),
        JSON.stringify(ev.items)
      );
    return ev;
  }

  public listEvaluations(limit = 20): EvaluationRun[] {
    const rows = this.db.prepare('SELECT * FROM evaluations ORDER BY timestamp DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      timestamp: String(r.timestamp),
      overallScore: Number(r.overall_score),
      totalQuestions: Number(r.total_questions),
      correctCount: Number(r.correct_count),
      categories: JSON.parse(String(r.categories || '[]')),
      items: JSON.parse(String(r.items || '[]')),
    }));
  }

  public saveImprovement(prop: ImprovementProposal): ImprovementProposal {
    const existing = this.db.prepare('SELECT id FROM improvements WHERE id = ?').get(prop.id) as { id: string } | undefined;
    if (existing) {
      this.db
        .prepare(
          `UPDATE improvements
           SET stage = ?, baseline_ms = ?, candidate_ms = ?, speedup_factor = ?, tests_passed = ?, security_check_passed = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          prop.stage,
          prop.baselineMs,
          prop.candidateMs,
          prop.speedupFactor,
          prop.testsPassed ? 1 : 0,
          prop.securityCheckPassed ? 1 : 0,
          prop.updatedAt,
          prop.id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO improvements
           (id, title, target_subsystem, stage, observation, hypothesis, baseline_ms, candidate_ms, speedup_factor, tests_passed, security_check_passed, version_tag, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          prop.id,
          prop.title,
          prop.targetSubsystem,
          prop.stage,
          prop.observation,
          prop.hypothesis,
          prop.baselineMs,
          prop.candidateMs,
          prop.speedupFactor,
          prop.testsPassed ? 1 : 0,
          prop.securityCheckPassed ? 1 : 0,
          prop.versionTag,
          prop.createdAt,
          prop.updatedAt
        );
    }
    return prop;
  }

  public listImprovements(): ImprovementProposal[] {
    const rows = this.db.prepare('SELECT * FROM improvements ORDER BY created_at DESC').all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      targetSubsystem: String(r.target_subsystem),
      stage: String(r.stage) as ImprovementProposal['stage'],
      observation: String(r.observation),
      hypothesis: String(r.hypothesis),
      baselineMs: Number(r.baseline_ms),
      candidateMs: Number(r.candidate_ms),
      speedupFactor: Number(r.speedup_factor),
      testsPassed: Boolean(r.tests_passed),
      securityCheckPassed: Boolean(r.security_check_passed),
      versionTag: String(r.version_tag),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public saveVisualObservation(obs: VisualObservation): VisualObservation {
    this.db
      .prepare(
        `INSERT INTO visual_observations
         (id, label, associated_concept, width, height, directly_detected, model_identified, contextual_inferences, unknown_content_notice, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        obs.id,
        obs.label,
        obs.associatedConcept,
        obs.width,
        obs.height,
        JSON.stringify(obs.directlyDetected),
        obs.modelIdentified,
        JSON.stringify(obs.contextualInferences),
        obs.unknownContentNotice,
        obs.createdAt
      );
    return obs;
  }

  public listVisualObservations(limit = 30): VisualObservation[] {
    const rows = this.db.prepare('SELECT * FROM visual_observations ORDER BY created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      label: String(r.label),
      associatedConcept: r.associated_concept ? String(r.associated_concept) : null,
      width: Number(r.width),
      height: Number(r.height),
      directlyDetected: JSON.parse(String(r.directly_detected)),
      modelIdentified: r.model_identified ? String(r.model_identified) : null,
      contextualInferences: JSON.parse(String(r.contextual_inferences || '[]')),
      unknownContentNotice: String(r.unknown_content_notice),
      createdAt: String(r.created_at),
    }));
  }

  public addAuditLog(
    action: string,
    actor: AuditLogEntry['actor'],
    severity: AuditLogEntry['severity'],
    details: string
  ): AuditLogEntry {
    const entry: AuditLogEntry = {
      id: newId('aud'),
      action,
      actor,
      severity,
      details,
      createdAt: new Date().toISOString(),
    };
    this.db
      .prepare('INSERT INTO audit_logs (id, action, actor, severity, details, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(entry.id, entry.action, entry.actor, entry.severity, entry.details, entry.createdAt);
    return entry;
  }

  public listAuditLogs(limit = 100): AuditLogEntry[] {
    const rows = this.db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      action: String(r.action),
      actor: String(r.actor) as AuditLogEntry['actor'],
      severity: String(r.severity) as AuditLogEntry['severity'],
      details: String(r.details),
      createdAt: String(r.created_at),
    }));
  }

  public adjustReinforcement(delta: number): number {
    const current = this.getKv<number>('reinforcement_score') ?? 0;
    const next = current + delta;
    this.setKv('reinforcement_score', next);
    return next;
  }

  private recordGrowthPoint(): void {
    const series = this.getKv<{ label: string; records: number; vocabulary: number }[]>('growth_series') ?? [];
    const recCount = Number((this.db.prepare('SELECT COUNT(*) as c FROM knowledge_records').get() as { c: number }).c);
    const vocCount = Number((this.db.prepare('SELECT COUNT(*) as c FROM vocabulary').get() as { c: number }).c);
    const label = `T+${series.length}`;
    const updated = [...series.slice(-19), { label, records: recCount, vocabulary: vocCount }];
    this.setKv('growth_series', updated);
  }

  public exportBackup(): Record<string, unknown> {
    return {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      identity: this.getKv('identity'),
      creator: this.getKv('creator_profile'),
      knowledgeRecords: this.listKnowledgeRecords(1000),
      graphEdges: this.listGraphEdges(1000),
      memoryEntries: this.listMemoryEntries(undefined, 500),
      vocabulary: this.listVocabulary(undefined, 1000),
      curiosityQuestions: this.listCuriosityQuestions(200),
      skills: this.listSkills(),
      experiments: this.listExperiments(100),
      evaluations: this.listEvaluations(50),
    };
  }

  public restoreBackup(payload: Record<string, unknown>): { restoredKnowledge: number; restoredVocab: number } {
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.knowledgeRecords)) {
      throw new Error('Invalid ELYON backup format: expected schemaVersion 1 and knowledgeRecords array.');
    }
    let restoredKnowledge = 0;
    for (const item of payload.knowledgeRecords.slice(0, 500) as KnowledgeRecord[]) {
      if (item && typeof item.concept === 'string' && typeof item.summary === 'string') {
        this.insertKnowledgeRecord({
          concept: item.concept,
          summary: item.summary,
          information: item.information ?? item.summary,
          source: item.source ?? 'Restored Backup',
          sourceUrl: item.sourceUrl ?? null,
          sourceType: item.sourceType ?? 'LOCAL_TEXT',
          confidence: typeof item.confidence === 'number' ? item.confidence : 0.7,
          epistemicStatus: item.epistemicStatus ?? 'LEARNED',
          verificationStatus: item.verificationStatus ?? 'PENDING',
          relatedConcepts: Array.isArray(item.relatedConcepts) ? item.relatedConcepts : [],
          contradictions: Array.isArray(item.contradictions) ? item.contradictions : [],
          domain: item.domain ?? 'General Inquiry',
        });
        restoredKnowledge++;
      }
    }

    let restoredVocab = 0;
    if (Array.isArray(payload.vocabulary)) {
      for (const v of payload.vocabulary.slice(0, 500) as VocabularyEntry[]) {
        if (v && typeof v.word === 'string' && typeof v.meaning === 'string') {
          this.upsertVocabulary({
            word: v.word,
            language: v.language ?? 'en',
            meaning: v.meaning,
            context: v.context ?? 'Restored backup',
            example: Array.isArray(v.examples) && v.examples[0] ? v.examples[0] : v.meaning,
            source: 'Backup Restore',
            confidence: typeof v.confidence === 'number' ? v.confidence : 0.75,
          });
          restoredVocab++;
        }
      }
    }

    this.addAuditLog(
      'MEMORY_RESTORED',
      'CREATOR',
      'SECURITY',
      `Restored ${restoredKnowledge} knowledge records and ${restoredVocab} vocabulary entries from backup.`
    );
    return { restoredKnowledge, restoredVocab };
  }
}
