import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { ElyonDatabase, newId } from './server/db';
import { ElyonEngine } from './server/engine';
import { executePublicResearch, getHostRateLimitStatus } from './server/research';
import { runSkillInSandbox, SKILL_BLUEPRINTS } from './server/sandbox';
import type { CreatorProfile, SecurityPolicy, VisualObservation } from './src/core/types';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const db = new ElyonDatabase();
  const engine = new ElyonEngine(db);

  // --- Health & System Snapshot ---
  app.get('/api/snapshot', (_req, res) => {
    try {
      res.json(engine.getSystemSnapshot());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // --- Chat Sessions & Consciousness Interface (Conversation) ---
  app.get('/api/chat/sessions', (_req, res) => {
    res.json({ sessions: db.listChatSessions() });
  });

  app.post('/api/chat/sessions', (req, res) => {
    const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : 'New Chat';
    const autoResearch = typeof req.body?.autoResearch === 'boolean' ? req.body.autoResearch : true;
    const session = db.createChatSession(title, autoResearch);
    res.json({ session });
  });

  app.patch('/api/chat/sessions/:id', (req, res) => {
    const updated = db.updateChatSession(req.params.id, {
      title: typeof req.body?.title === 'string' ? req.body.title : undefined,
      autoResearch: typeof req.body?.autoResearch === 'boolean' ? req.body.autoResearch : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Chat thread not found.' });
      return;
    }
    res.json({ session: updated });
  });

  app.delete('/api/chat/sessions/:id', (req, res) => {
    const sessions = db.deleteChatSession(req.params.id);
    res.json({ ok: true, sessions });
  });

  app.get('/api/chat/sessions/:id/messages', (req, res) => {
    const session = db.getChatSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Chat thread not found.' });
      return;
    }
    res.json({ session, messages: db.listChatMessages(160, session.id) });
  });

  app.post('/api/chat/sessions/:id/messages', async (req, res) => {
    try {
      const session = db.getChatSession(req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Chat thread not found.' });
        return;
      }
      const message = typeof req.body?.message === 'string' ? req.body.message : '';
      if (!message.trim()) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }
      const autoResearch =
        typeof req.body?.autoResearch === 'boolean' ? req.body.autoResearch : session.autoResearch;
      const result = await engine.handleConversation(message, {
        sessionId: session.id,
        autoResearch,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/chat', (req, res) => {
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined;
    res.json({ messages: db.listChatMessages(120, sessionId) });
  });

  app.post('/api/chat', async (req, res) => {
    try {
      const message = typeof req.body?.message === 'string' ? req.body.message : '';
      if (!message.trim()) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : undefined;
      const autoResearch = typeof req.body?.autoResearch === 'boolean' ? req.body.autoResearch : undefined;
      const result = await engine.handleConversation(message, { sessionId, autoResearch });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Knowledge, Memory & FTS5 Search ---
  app.get('/api/knowledge', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const records = q.trim() ? db.searchKnowledgeFts(q, 50) : db.listKnowledgeRecords(200);
    res.json({ records });
  });

  app.post('/api/knowledge/ingest', (req, res) => {
    try {
      const { concept, information, sourceLabel, fromCreator } = req.body ?? {};
      const result = engine.ingestLocalKnowledge({
        concept: String(concept ?? ''),
        information: String(information ?? ''),
        sourceLabel: sourceLabel ? String(sourceLabel) : undefined,
        fromCreator: Boolean(fromCreator),
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/knowledge/:id', (req, res) => {
    const updated = db.reviseKnowledgeRecord(req.params.id, {
      summary: typeof req.body?.summary === 'string' ? req.body.summary : undefined,
      verificationStatus: req.body?.verificationStatus,
      epistemicStatus: req.body?.epistemicStatus,
      confidence: typeof req.body?.confidence === 'number' ? req.body.confidence : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Knowledge record not found.' });
      return;
    }
    db.addAuditLog('KNOWLEDGE_REVISED', 'CREATOR', 'INFO', `Revised record "${updated.concept}" (${updated.verificationStatus}).`);
    res.json({ record: updated });
  });

  app.get('/api/graph', (_req, res) => {
    res.json({
      records: db.listKnowledgeRecords(300),
      edges: db.listGraphEdges(500),
    });
  });

  app.post('/api/graph/edge', (req, res) => {
    const { sourceConcept, targetConcept, relation, weight } = req.body ?? {};
    if (!sourceConcept || !targetConcept || !relation) {
      res.status(400).json({ error: 'sourceConcept, targetConcept, and relation are required.' });
      return;
    }
    const edge = db.addGraphEdge(
      String(sourceConcept),
      String(targetConcept),
      String(relation).trim().replace(/\s+/g, '_').toLowerCase(),
      typeof weight === 'number' ? Math.max(0.1, Math.min(1, weight)) : 0.85,
      null
    );
    db.addAuditLog('GRAPH_EDGE_ADDED', 'CREATOR', 'INFO', `Linked "${edge.sourceConcept}" —[${edge.relation}]→ "${edge.targetConcept}".`);
    res.json({ edge });
  });

  app.get('/api/memory', (req, res) => {
    const layer = typeof req.query.layer === 'string' ? req.query.layer : undefined;
    const validLayers = ['WORKING', 'EPISODIC', 'SEMANTIC', 'PROCEDURAL', 'METACOGNITIVE'];
    const filteredLayer = layer && validLayers.includes(layer) ? (layer as 'WORKING') : undefined;
    res.json({
      entries: db.listMemoryEntries(filteredLayer, 150),
      knowledgeCount: db.listKnowledgeRecords(500).length,
      edgeCount: db.listGraphEdges(500).length,
    });
  });

  app.post('/api/memory/consolidate', (_req, res) => {
    res.json(db.consolidateMemory());
  });

  // --- Vocabulary & Curiosity ---
  app.get('/api/vocabulary', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ vocabulary: db.listVocabulary(q, 200) });
  });

  app.post('/api/vocabulary', (req, res) => {
    try {
      const { word, language, meaning, context, example } = req.body ?? {};
      if (!word || !meaning) {
        res.status(400).json({ error: 'Word and meaning are required.' });
        return;
      }
      const entry = db.upsertVocabulary({
        word: String(word),
        language: language === 'hi' || language === 'other' ? language : 'en',
        meaning: String(meaning),
        context: String(context ?? 'Creator vocabulary entry'),
        example: String(example ?? meaning),
        source: 'Creator Aman Verma',
        confidence: 0.88,
      });
      res.json({ entry });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/curiosity', (_req, res) => {
    res.json({ questions: db.listCuriosityQuestions(100) });
  });

  app.post('/api/curiosity', (req, res) => {
    const { question, topic, whyItMatters, priority } = req.body ?? {};
    if (!question || !topic) {
      res.status(400).json({ error: 'Question and topic are required.' });
      return;
    }
    const created = db.addCuriosityQuestion({
      question: String(question),
      topic: String(topic),
      whyItMatters: String(whyItMatters ?? 'Assigned for active exploration.'),
      existingKnowledge: 'Pending investigation.',
      missingKnowledge: `Verified facts about ${topic}.`,
      priority: Number(priority) || 80,
    });
    db.addResearchQueueItem({
      topic: String(topic),
      targetUrl: null,
      reason: String(question),
      priority: Number(priority) || 80,
    });
    res.json({ question: created });
  });

  // --- Internet Research Subsystem (Phase 2) ---
  app.get('/api/research', (_req, res) => {
    res.json({
      queue: db.listResearchQueue(100),
      sources: db.listResearchSources(100),
      rateLimits: getHostRateLimitStatus(),
    });
  });

  app.post('/api/research/cleanup', (_req, res) => {
    const result = db.cleanupResearchQueueAndCuriosity(false);
    res.json(result);
  });

  app.post('/api/research/queue', (req, res) => {
    const { topic, targetUrl, reason, priority } = req.body ?? {};
    if (!topic && !targetUrl) {
      res.status(400).json({ error: 'Topic or public URL is required.' });
      return;
    }
    const item = db.addResearchQueueItem({
      topic: String(topic || targetUrl),
      targetUrl: targetUrl ? String(targetUrl) : null,
      reason: String(reason || 'Added to public research queue.'),
      priority: Number(priority) || 85,
    });
    res.json({ item });
  });

  app.post('/api/research/run', async (req, res) => {
    try {
      const { topic, targetUrl, queueItemId } = req.body ?? {};
      if (!topic && !targetUrl) {
        res.status(400).json({ error: 'Topic or public URL is required.' });
        return;
      }
      const qId =
        queueItemId ??
        db.addResearchQueueItem({
          topic: String(topic || targetUrl),
          targetUrl: targetUrl ? String(targetUrl) : null,
          reason: 'Direct public research invocation.',
          priority: 90,
        }).id;
      const result = await executePublicResearch(db, {
        topic: String(topic || targetUrl),
        targetUrl: targetUrl ? String(targetUrl) : null,
        queueItemId: qId,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Active Learning Prioritization Queue ---
  app.get('/api/learning/active-queue', (_req, res) => {
    res.json(engine.getActiveLearningQueue());
  });

  app.post('/api/learning/active-queue/scan', (req, res) => {
    const triggerBackground = req.body?.triggerBackground !== false;
    const forceBackground = req.body?.forceBackground !== false;
    const result = engine.prioritizeAndScheduleActiveLearning({
      triggerBackground,
      forceBackground,
    });
    res.json(result);
  });

  app.patch('/api/learning/active-queue/config', (req, res) => {
    const state = engine.updateActiveLearningConfig({
      autoBackgroundEnabled:
        typeof req.body?.autoBackgroundEnabled === 'boolean' ? req.body.autoBackgroundEnabled : undefined,
    });
    res.json({ state });
  });

  app.post('/api/learning/active-queue/research', async (req, res) => {
    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic : '';
      const domain = typeof req.body?.domain === 'string' ? req.body.domain : null;
      if (!topic.trim()) {
        res.status(400).json({ error: 'Topic is required.' });
        return;
      }
      const data = await engine.researchSpecificGap(topic, domain);
      res.json(data);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Autonomous Learning Scheduler ---
  app.post('/api/learning/cycle', async (_req, res) => {
    try {
      const result = await engine.runSingleLearningCycle();
      res.json(result);
    } catch (err) {
      res.status(409).json({ error: (err as Error).message });
    }
  });

  app.post('/api/learning/scheduler', (req, res) => {
    try {
      const action = req.body?.action;
      if (!['START', 'PAUSE', 'RESUME', 'STOP'].includes(action)) {
        res.status(400).json({ error: 'Invalid scheduler action.' });
        return;
      }
      const state = engine.controlScheduler(action, req.body?.config);
      res.json({ scheduler: state });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Visual Learning Subsystem ---
  app.get('/api/visual', (_req, res) => {
    res.json({ observations: db.listVisualObservations(40) });
  });

  app.post('/api/visual', (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.label || !body.directlyDetected) {
        res.status(400).json({ error: 'Visual observation label and directlyDetected features are required.' });
        return;
      }
      const obs: VisualObservation = {
        id: newId('vis'),
        label: String(body.label).trim(),
        associatedConcept: body.associatedConcept ? String(body.associatedConcept).trim() : null,
        width: Number(body.width) || 0,
        height: Number(body.height) || 0,
        directlyDetected: body.directlyDetected,
        modelIdentified: null,
        contextualInferences: Array.isArray(body.contextualInferences) ? body.contextualInferences : [],
        unknownContentNotice: String(body.unknownContentNotice || 'No pretrained object recognition model loaded.'),
        createdAt: new Date().toISOString(),
      };
      db.saveVisualObservation(obs);

      if (obs.associatedConcept) {
        const dominant = obs.directlyDetected.dominantColors?.[0]?.name ?? 'unknown color';
        db.insertKnowledgeRecord({
          concept: obs.associatedConcept,
          summary: `Visual observation "${obs.label}" associated with ${obs.associatedConcept}: dominant color ${dominant}, ${obs.directlyDetected.geometricEstimate.toLowerCase()}, edge density ${obs.directlyDetected.edgeDensity}.`,
          information: `Directly measured pixel properties (${obs.width}×${obs.height}): dominant colors ${obs.directlyDetected.dominantColors.map((c: { name: string; percentage: number }) => `${c.name} (${c.percentage}%)`).join(', ')}; mean brightness ${obs.directlyDetected.meanBrightness}; entropy ${obs.directlyDetected.entropy}; ${obs.directlyDetected.regionsDetected} foreground region(s). ${obs.unknownContentNotice}`,
          source: `ELYON Local Visual Perception (${obs.label})`,
          sourceUrl: null,
          sourceType: 'VISUAL',
          confidence: 0.72,
          epistemicStatus: 'LEARNED',
          verificationStatus: 'CORROBORATED',
          relatedConcepts: [dominant, 'Visual Perception'],
          contradictions: [],
          domain: 'Computer Science',
        });
        db.addGraphEdge(obs.associatedConcept, dominant, 'has_visual_color', 0.76, null);
      }

      db.addMemoryEntry({
        layer: 'EPISODIC',
        title: `Visual Analysis: ${obs.label}`,
        content: `Measured ${obs.width}×${obs.height} pixel matrix. Dominant: ${obs.directlyDetected.dominantColors?.[0]?.name ?? 'N/A'}, Edge density: ${obs.directlyDetected.edgeDensity}.`,
        metadata: { visualId: obs.id, concept: obs.associatedConcept },
        confidence: 0.8,
      });
      db.addAuditLog('VISUAL_OBSERVATION_RECORDED', 'ELYON', 'INFO', `Recorded visual feature extraction for "${obs.label}".`);
      res.json({ observation: obs });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Skill Laboratory ---
  app.get('/api/skills', (_req, res) => {
    res.json({
      skills: db.listSkills(),
      blueprints: Object.entries(SKILL_BLUEPRINTS).map(([key, bp]) => ({ key, ...bp })),
    });
  });

  app.post('/api/skills', (req, res) => {
    try {
      const { blueprintKey, name, description, requiredCapabilities, inputSchema, outputSchema, code, testCases, knownLimitations } = req.body ?? {};
      if (blueprintKey && SKILL_BLUEPRINTS[String(blueprintKey)]) {
        const bp = SKILL_BLUEPRINTS[String(blueprintKey)];
        const created = engine.createSkill(bp);
        res.json({ skill: created });
        return;
      }
      if (!name || !code) {
        res.status(400).json({ error: 'Skill name and JavaScript implementation are required.' });
        return;
      }
      const created = engine.createSkill({
        name: String(name),
        description: String(description || 'Custom self-developed skill'),
        requiredCapabilities: Array.isArray(requiredCapabilities) ? requiredCapabilities : ['Computation'],
        inputSchema: String(inputSchema || '{ ... }'),
        outputSchema: String(outputSchema || '{ ... }'),
        code: String(code),
        testCases: Array.isArray(testCases) ? testCases : [],
        knownLimitations: String(knownLimitations || ''),
      });
      res.json({ skill: created });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/skills/:id/test', (req, res) => {
    try {
      const updated = engine.testAndUpdateSkill(req.params.id, typeof req.body?.code === 'string' ? req.body.code : undefined);
      res.json({ skill: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/skills/:id/approve', (req, res) => {
    try {
      const updated = engine.approveSkill(req.params.id);
      res.json({ skill: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/skills/:id/rollback', (req, res) => {
    try {
      const updated = engine.rollbackSkill(req.params.id);
      res.json({ skill: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/skills/:id/execute', (req, res) => {
    const skill = db.getSkillById(req.params.id);
    if (!skill) {
      res.status(404).json({ error: 'Skill not found.' });
      return;
    }
    const policy = db.getKv<SecurityPolicy>('security_policy');
    if (policy?.requireCreatorApprovalForSkills && skill.status !== 'APPROVED' && skill.status !== 'MASTERED') {
      res.status(403).json({ error: 'Security policy requires Creator approval after 100% test pass before production execution.' });
      return;
    }
    const result = runSkillInSandbox(skill.code, req.body?.input ?? {}, policy?.sandboxTimeoutMs ?? 300);
    db.addAuditLog(
      'SKILL_EXECUTED',
      'SANDBOX',
      result.success ? 'INFO' : 'WARNING',
      `Executed "${skill.name}" v${skill.version} (${result.durationMs}ms): ${result.success ? 'SUCCESS' : result.error}`
    );
    res.json({ result });
  });

  // --- Multi-Agent Laboratory ---
  app.get('/api/agents', (_req, res) => {
    res.json({ runs: db.listAgentRuns(40) });
  });

  app.post('/api/agents/run', async (req, res) => {
    try {
      const { taskTitle, topic } = req.body ?? {};
      if (!taskTitle || !topic) {
        res.status(400).json({ error: 'Task title and topic are required.' });
        return;
      }
      const run = await engine.runMultiAgentTask(String(taskTitle), String(topic));
      res.json({ run });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Experiments ---
  app.get('/api/experiments', (_req, res) => {
    res.json({ experiments: db.listExperiments(50) });
  });

  app.post('/api/experiments/run', (req, res) => {
    try {
      const { simulationType, hypothesis, expectedEvidence, parameters } = req.body ?? {};
      if (!simulationType || !hypothesis) {
        res.status(400).json({ error: 'Simulation type and hypothesis are required.' });
        return;
      }
      const exp = engine.conductExperiment({
        simulationType,
        hypothesis: String(hypothesis),
        expectedEvidence: String(expectedEvidence || 'Observed simulation output matches theoretical curve.'),
        parameters: parameters && typeof parameters === 'object' ? parameters : {},
      });
      res.json({ experiment: exp });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Evaluation Center ---
  app.get('/api/evaluations', (_req, res) => {
    res.json({ evaluations: db.listEvaluations(25) });
  });

  app.post('/api/evaluations/run', (_req, res) => {
    const evaluation = engine.runCapabilityEvaluation();
    res.json({ evaluation });
  });

  // --- Self-Improvement Engine ---
  app.get('/api/improvements', (_req, res) => {
    res.json({ proposals: db.listImprovements() });
  });

  app.post('/api/improvements/benchmark', (req, res) => {
    const targetSubsystem = String(req.body?.targetSubsystem || 'Memory Retrieval');
    const proposal = engine.runSelfImprovementBenchmark(targetSubsystem);
    res.json({ proposal });
  });

  app.post('/api/improvements/:id/action', (req, res) => {
    try {
      const action = req.body?.action;
      if (action !== 'APPROVE_DEPLOY' && action !== 'ROLLBACK') {
        res.status(400).json({ error: 'Action must be APPROVE_DEPLOY or ROLLBACK.' });
        return;
      }
      const proposal = engine.updateImprovementStage(req.params.id, action);
      res.json({ proposal });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // --- Audit History & Settings / Creator Profile / Backup & Restore ---
  app.get('/api/history', (_req, res) => {
    res.json({
      identity: db.getKv('identity'),
      auditLogs: db.listAuditLogs(150),
      episodic: db.listMemoryEntries('EPISODIC', 60),
    });
  });

  app.put('/api/settings/creator', (req, res) => {
    const existing = db.getKv<CreatorProfile>('creator_profile')!;
    const updated: CreatorProfile = {
      ...existing,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : existing.notes,
      assignedObjectives: Array.isArray(req.body?.assignedObjectives)
        ? req.body.assignedObjectives.map(String)
        : existing.assignedObjectives,
      updatedAt: new Date().toISOString(),
    };
    db.setKv('creator_profile', updated);
    db.addAuditLog('CREATOR_PROFILE_UPDATED', 'CREATOR', 'INFO', 'Updated Creator Aman Verma profile and learning objectives.');
    res.json({ creator: updated });
  });

  app.put('/api/settings/security', (req, res) => {
    const existing = db.getKv<SecurityPolicy>('security_policy')!;
    // Security invariant: ELYON can never disable core network/API safety controls
    const updated: SecurityPolicy = {
      ...existing,
      sandboxTimeoutMs: Math.max(100, Math.min(800, Number(req.body?.sandboxTimeoutMs) || existing.sandboxTimeoutMs)),
      maxAgentsPerTask: Math.max(1, Math.min(5, Number(req.body?.maxAgentsPerTask) || existing.maxAgentsPerTask)),
      respectRobotsTxt: true,
      blockPrivateNetworks: true,
      disallowExternalApiKeys: true,
      requireCreatorApprovalForSkills:
        typeof req.body?.requireCreatorApprovalForSkills === 'boolean'
          ? req.body.requireCreatorApprovalForSkills
          : existing.requireCreatorApprovalForSkills,
      requireCreatorApprovalForSelfImprovement: true,
    };
    db.setKv('security_policy', updated);
    db.addAuditLog('SECURITY_POLICY_UPDATED', 'CREATOR', 'SECURITY', 'Updated security boundary parameters within immutable safety invariants.');
    res.json({ securityPolicy: updated });
  });

  app.get('/api/backup', (_req, res) => {
    res.json(db.exportBackup());
  });

  app.post('/api/restore', (req, res) => {
    try {
      const result = db.restoreBackup(req.body);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/reset', (req, res) => {
    if (req.body?.confirm !== 'RESET_ELYON_TO_STAGE_0') {
      res.status(400).json({ error: 'Explicit Creator confirmation token required.' });
      return;
    }
    db.resetToBirth();
    res.json({ ok: true, snapshot: engine.getSystemSnapshot() });
  });

  // --- Serve Frontend (Vite in dev, static dist in production) ---
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`ELYON Laboratory Server running on http://0.0.0.0:${PORT} (SQLite: ${db.dbPath})`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => {
      db.close();
      process.exit(0);
    }, 1500).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start ELYON server:', err);
  process.exit(1);
});
