import dns from 'node:dns/promises';
import {
  isPathAllowedByRobotsTxt,
  isPrivateOrReservedIp,
  parseHtmlDocument,
  validatePublicUrl,
} from '../src/core/security';
import {
  classifyEpistemicStatus,
  classifySubjectDomain,
  detectContradiction,
  detectLanguage,
  extractKeywords,
  extractSemanticTriples,
  splitSentences,
} from '../src/core/nlp';
import { computeReinforcementDelta, generateCuriosityQuestions } from '../src/core/developmental';
import type { KnowledgeRecord, ResearchSourceRecord } from '../src/core/types';
import type { ElyonDatabase } from './db';

const USER_AGENT = 'ELYON-Developmental-AI-Lab/1.0 (Local Research Subsystem; Respects robots.txt)';
const hostLastRequest = new Map<string, number>();
const robotsCache = new Map<string, { content: string; fetchedAt: number }>();

async function respectRateLimit(hostname: string): Promise<void> {
  const now = Date.now();
  const prev = hostLastRequest.get(hostname) ?? 0;
  const waitMs = 600 - (now - prev);
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  hostLastRequest.set(hostname, Date.now());
}

async function resolveAndVerifyPublicHost(hostname: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, reason: `DNS resolved "${hostname}" to restricted private address ${rec.address}.` };
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: `DNS resolution failed for "${hostname}": ${(err as Error).message}` };
  }
}

async function safeFetchText(
  url: string,
  maxBytes: number,
  checkRobots: boolean
): Promise<{
  ok: boolean;
  status: ResearchSourceRecord['status'];
  httpStatus: number | null;
  text: string;
  contentType: string;
  note: string | null;
}> {
  const validation = validatePublicUrl(url);
  if (!validation.allowed || !validation.normalizedUrl || !validation.hostname) {
    return {
      ok: false,
      status: 'BLOCKED_POLICY',
      httpStatus: null,
      text: '',
      contentType: '',
      note: validation.reason ?? 'URL blocked by security policy.',
    };
  }

  const dnsCheck = await resolveAndVerifyPublicHost(validation.hostname);
  if (!dnsCheck.ok) {
    return {
      ok: false,
      status: 'BLOCKED_POLICY',
      httpStatus: null,
      text: '',
      contentType: '',
      note: dnsCheck.reason ?? 'Blocked by network policy.',
    };
  }

  const parsed = new URL(validation.normalizedUrl);

  if (checkRobots) {
    const origin = parsed.origin;
    const cached = robotsCache.get(origin);
    let robotsText = '';
    if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
      robotsText = cached.content;
    } else {
      try {
        const robotsResp = await fetch(`${origin}/robots.txt`, {
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(4000),
          redirect: 'follow',
        });
        if (robotsResp.ok) {
          robotsText = (await robotsResp.text()).slice(0, 64 * 1024);
        }
      } catch {
        robotsText = '';
      }
      robotsCache.set(origin, { content: robotsText, fetchedAt: Date.now() });
    }

    if (robotsText && !isPathAllowedByRobotsTxt(robotsText, parsed.pathname)) {
      return {
        ok: false,
        status: 'BLOCKED_ROBOTS',
        httpStatus: 403,
        text: '',
        contentType: '',
        note: `Path "${parsed.pathname}" is disallowed by ${origin}/robots.txt. Limitation recorded; skipped respectfully.`,
      };
    }
  }

  await respectRateLimit(validation.hostname);

  try {
    const response = await fetch(validation.normalizedUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json, text/html, text/plain;q=0.9',
      },
      signal: AbortSignal.timeout(8000),
      redirect: 'follow',
    });

    // Re-check final redirected URL for SSRF protection
    const finalCheck = validatePublicUrl(response.url || validation.normalizedUrl);
    if (!finalCheck.allowed) {
      return {
        ok: false,
        status: 'BLOCKED_POLICY',
        httpStatus: response.status,
        text: '',
        contentType: '',
        note: `Redirect target blocked: ${finalCheck.reason}`,
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'HTTP_ERROR',
        httpStatus: response.status,
        text: '',
        contentType: response.headers.get('content-type') ?? '',
        note: `Source returned HTTP ${response.status}. Recorded limitation and moved on.`,
      };
    }

    const buffer = await response.arrayBuffer();
    const slice = buffer.byteLength > maxBytes ? buffer.slice(0, maxBytes) : buffer;
    const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
    return {
      ok: true,
      status: 'SUCCESS',
      httpStatus: response.status,
      text,
      contentType: response.headers.get('content-type') ?? 'text/plain',
      note: null,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'NETWORK_ERROR',
      httpStatus: null,
      text: '',
      contentType: '',
      note: `Network error contacting ${validation.hostname}: ${(err as Error).message}`,
    };
  }
}

export interface ResearchExecutionResult {
  topic: string;
  sourcesChecked: ResearchSourceRecord[];
  recordsCreated: KnowledgeRecord[];
  edgesAdded: number;
  vocabularyLearned: number;
  questionsGenerated: number;
  conflictsDetected: string[];
  limitationNote: string | null;
}

/**
 * Executes genuine zero-API-key public internet research for a topic or explicit public URL.
 * Sources:
 *  1. Direct public URL (if supplied) with robots.txt & HTML parser
 *  2. Wikipedia OpenSearch + REST Summary API (free public resource)
 *  3. Wikidata Public Entity API (independent source for corroboration)
 *  4. OpenAlex Public Scholarly API (academic references, no key required)
 */
export async function executePublicResearch(
  db: ElyonDatabase,
  params: { topic: string; targetUrl?: string | null; queueItemId?: string | null }
): Promise<ResearchExecutionResult> {
  const topic = params.topic.trim();
  const policy = db.getKv<typeof import('./db').DEFAULT_SECURITY_POLICY>('security_policy')!;
  const maxBytes = policy?.maxFetchBytes ?? 512 * 1024;
  const checkRobots = policy?.respectRobotsTxt ?? true;

  const sourcesChecked: ResearchSourceRecord[] = [];
  const extractedFindings: {
    concept: string;
    summary: string;
    fullText: string;
    sourceTitle: string;
    sourceUrl: string;
    reliability: number;
    citations: number;
  }[] = [];

  if (params.queueItemId) {
    db.updateResearchQueueItem(params.queueItemId, { status: 'RUNNING' });
  }

  // Path A: Direct public webpage fetch + HTML parsing
  if (params.targetUrl && params.targetUrl.trim()) {
    const url = params.targetUrl.trim();
    const res = await safeFetchText(url, maxBytes, checkRobots);
    const domain = (() => {
      try {
        return new URL(url).hostname;
      } catch {
        return 'invalid-host';
      }
    })();

    if (res.ok) {
      const parsed = res.contentType.includes('html')
        ? parseHtmlDocument(res.text, url)
        : { title: topic, text: res.text.slice(0, 8000), citations: [] };
      const sentences = splitSentences(parsed.text);
      const summary = sentences.slice(0, 3).join(' ') || parsed.text.slice(0, 320);

      sourcesChecked.push(
        db.addResearchSource({
          queueItemId: params.queueItemId ?? null,
          topic,
          title: parsed.title,
          url,
          domain,
          status: 'SUCCESS',
          httpStatus: res.httpStatus,
          excerpt: summary.slice(0, 360),
          claimsExtracted: Math.min(sentences.length, 6),
          citationsCount: parsed.citations.length,
          reliabilityScore: domain.endsWith('.edu') || domain.endsWith('.gov') || domain.includes('wikipedia.org') ? 0.86 : 0.68,
          note: null,
        })
      );

      if (summary.length >= 25) {
        extractedFindings.push({
          concept: topic || parsed.title,
          summary,
          fullText: parsed.text.slice(0, 3200),
          sourceTitle: `${parsed.title} (${domain})`,
          sourceUrl: url,
          reliability: domain.endsWith('.edu') || domain.endsWith('.gov') || domain.includes('wikipedia.org') ? 0.85 : 0.65,
          citations: parsed.citations.length,
        });
      }
    } else {
      sourcesChecked.push(
        db.addResearchSource({
          queueItemId: params.queueItemId ?? null,
          topic,
          title: topic,
          url,
          domain,
          status: res.status,
          httpStatus: res.httpStatus,
          excerpt: '',
          claimsExtracted: 0,
          citationsCount: 0,
          reliabilityScore: 0,
          note: res.note,
        })
      );
      db.adjustReinforcement(computeReinforcementDelta('SOURCE_BLOCKED'));
    }
  } else {
    // Path B: Public Open Knowledge Discovery (Wikipedia + Wikidata + OpenAlex)

    // 1. Resolve canonical Wikipedia article via free OpenSearch API
    let wikiTitle = topic;
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(topic)}&limit=3&namespace=0&format=json`;
    const searchRes = await safeFetchText(searchUrl, maxBytes, false);
    if (searchRes.ok) {
      try {
        const parsed = JSON.parse(searchRes.text) as [string, string[], string[], string[]];
        if (Array.isArray(parsed[1]) && parsed[1].length > 0) {
          wikiTitle = parsed[1][0];
        }
      } catch {
        // fall back to original topic
      }
    }

    // 2. Fetch Wikipedia REST summary (public encyclopedic resource)
    const wikiSummaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle.replace(/\s+/g, '_'))}`;
    const wikiRes = await safeFetchText(wikiSummaryUrl, maxBytes, false);
    if (wikiRes.ok) {
      try {
        const data = JSON.parse(wikiRes.text) as {
          title?: string;
          extract?: string;
          description?: string;
          content_urls?: { desktop?: { page?: string } };
        };
        const extract = (data.extract ?? '').trim();
        const pageUrl = data.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle.replace(/\s+/g, '_'))}`;
        if (extract.length >= 25) {
          const sentences = splitSentences(extract);
          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `Wikipedia: ${data.title ?? wikiTitle}`,
              url: pageUrl,
              domain: 'en.wikipedia.org',
              status: 'SUCCESS',
              httpStatus: wikiRes.httpStatus,
              excerpt: extract.slice(0, 360),
              claimsExtracted: Math.max(1, sentences.length),
              citationsCount: 1,
              reliabilityScore: 0.84,
              note: data.description ?? null,
            })
          );
          extractedFindings.push({
            concept: data.title ?? wikiTitle,
            summary: sentences.slice(0, 2).join(' ') || extract.slice(0, 280),
            fullText: extract,
            sourceTitle: `Wikipedia (${data.title ?? wikiTitle})`,
            sourceUrl: pageUrl,
            reliability: 0.84,
            citations: 1,
          });
        }
      } catch {
        // ignore JSON parse failure
      }
    } else {
      sourcesChecked.push(
        db.addResearchSource({
          queueItemId: params.queueItemId ?? null,
          topic,
          title: `Wikipedia lookup: ${wikiTitle}`,
          url: wikiSummaryUrl,
          domain: 'en.wikipedia.org',
          status: wikiRes.status,
          httpStatus: wikiRes.httpStatus,
          excerpt: '',
          claimsExtracted: 0,
          citationsCount: 0,
          reliabilityScore: 0,
          note: wikiRes.note,
        })
      );
    }

    // 3. Independent Source #2: Wikidata Public Structured Entity Search
    const wikidataUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(topic)}&language=en&limit=2&format=json`;
    const wdRes = await safeFetchText(wikidataUrl, maxBytes, false);
    if (wdRes.ok) {
      try {
        const data = JSON.parse(wdRes.text) as {
          search?: { id: string; label?: string; description?: string; concepturi?: string }[];
        };
        const top = data.search?.[0];
        if (top && top.description) {
          const entityUrl = top.concepturi ?? `https://www.wikidata.org/wiki/${top.id}`;
          const wdText = `${top.label ?? topic} (${top.id}): ${top.description}.`;
          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `Wikidata Entity ${top.id}: ${top.label ?? topic}`,
              url: entityUrl,
              domain: 'www.wikidata.org',
              status: 'SUCCESS',
              httpStatus: wdRes.httpStatus,
              excerpt: wdText,
              claimsExtracted: 1,
              citationsCount: 1,
              reliabilityScore: 0.82,
              note: `Structured ontology ID ${top.id}`,
            })
          );
          extractedFindings.push({
            concept: extractedFindings[0]?.concept ?? top.label ?? topic,
            summary: wdText,
            fullText: wdText,
            sourceTitle: `Wikidata (${top.id})`,
            sourceUrl: entityUrl,
            reliability: 0.82,
            citations: 1,
          });
        }
      } catch {
        // ignore
      }
    }

    // 4. Independent Source #3: OpenAlex Public Scientific Literature API (free, no key)
    const openAlexUrl = `https://api.openalex.org/works?search=${encodeURIComponent(topic)}&per-page=2&select=id,display_name,publication_year,cited_by_count,doi`;
    const oaRes = await safeFetchText(openAlexUrl, maxBytes, false);
    if (oaRes.ok) {
      try {
        const data = JSON.parse(oaRes.text) as {
          results?: { id: string; display_name?: string; publication_year?: number; cited_by_count?: number; doi?: string }[];
        };
        const works = data.results ?? [];
        if (works.length > 0) {
          const citationsText = works
            .map((w) => `"${w.display_name ?? 'Untitled'}" (${w.publication_year ?? 'n.d.'}, cited ${w.cited_by_count ?? 0}x)`)
            .join('; ');
          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `OpenAlex Scholarly Index: ${topic}`,
              url: works[0].doi ?? works[0].id ?? openAlexUrl,
              domain: 'api.openalex.org',
              status: 'SUCCESS',
              httpStatus: oaRes.httpStatus,
              excerpt: `Public academic works referencing "${topic}": ${citationsText}`,
              claimsExtracted: works.length,
              citationsCount: works.length,
              reliabilityScore: 0.88,
              note: `${works.length} scholarly reference(s) indexed`,
            })
          );
        }
      } catch {
        // ignore
      }
    }
  }

  // Synthesize, cross-check contradictions, store knowledge, vocabulary, graph edges, and curiosity questions
  const recordsCreated: KnowledgeRecord[] = [];
  const conflictsDetected: string[] = [];
  let edgesAdded = 0;
  let vocabularyLearned = 0;
  let questionsGenerated = 0;

  const existingRecords = db.listKnowledgeRecords(300);
  const knownConcepts = new Set(existingRecords.map((r) => r.concept.toLowerCase()));

  if (extractedFindings.length > 0) {
    const primary = extractedFindings[0];
    const independentSources = new Set(extractedFindings.map((f) => new URL(f.sourceUrl).hostname)).size;

    // Cross-source contradiction check against both newly fetched sources and existing memory
    for (let i = 1; i < extractedFindings.length; i++) {
      const check = detectContradiction(primary.summary, extractedFindings[i].summary);
      if (check.hasContradiction && check.reason) {
        conflictsDetected.push(check.reason);
      }
    }
    const existingMatch = existingRecords.find((r) => r.concept.toLowerCase() === primary.concept.toLowerCase());
    if (existingMatch) {
      const check = detectContradiction(existingMatch.summary, primary.summary);
      if (check.hasContradiction && check.reason) {
        conflictsDetected.push(check.reason);
      }
    }

    const combinedText = extractedFindings.map((f) => f.fullText).join('\n\n');
    const keywords = extractKeywords(combinedText, 10);
    const domain = classifySubjectDomain(`${primary.concept} ${combinedText}`);
    const avgReliability =
      extractedFindings.reduce((acc, f) => acc + f.reliability, 0) / extractedFindings.length;
    const confidence = Math.min(0.95, avgReliability + (independentSources >= 2 ? 0.08 : 0) - (conflictsDetected.length > 0 ? 0.25 : 0));

    const epistemicStatus = classifyEpistemicStatus({
      sourceCount: independentSources,
      confidence,
      hasConflict: conflictsDetected.length > 0,
    });

    const verificationStatus =
      conflictsDetected.length > 0
        ? 'CONFLICTED'
        : independentSources >= 2
        ? 'VERIFIED'
        : 'CORROBORATED';

    const saved = db.insertKnowledgeRecord({
      concept: primary.concept,
      summary: primary.summary,
      information: extractedFindings.map((f) => `[${f.sourceTitle}]: ${f.fullText}`).join('\n\n'),
      source: extractedFindings.map((f) => f.sourceTitle).join('; '),
      sourceUrl: primary.sourceUrl,
      sourceType: 'PUBLIC_WEB',
      confidence,
      epistemicStatus,
      verificationStatus,
      relatedConcepts: keywords.slice(0, 6).map((w) => w.charAt(0).toUpperCase() + w.slice(1)),
      contradictions: conflictsDetected,
      domain,
    });
    recordsCreated.push(saved);

    // Build Knowledge Graph relationships from syntactic triples & domain link
    const triples = extractSemanticTriples(primary.fullText, primary.concept);
    for (const triple of triples.slice(0, 6)) {
      const shortObj = triple.object.split(/\s+/).slice(0, 4).join(' ');
      db.addGraphEdge(primary.concept, shortObj, triple.predicate, 0.78, saved.id);
      edgesAdded++;
    }
    db.addGraphEdge(primary.concept, domain, 'belongs_to_domain', 0.82, saved.id);
    edgesAdded++;

    for (const kw of keywords.slice(0, 4)) {
      const cap = kw.charAt(0).toUpperCase() + kw.slice(1);
      if (cap.toLowerCase() !== primary.concept.toLowerCase()) {
        db.addGraphEdge(primary.concept, cap, 'associated_with', 0.65, saved.id);
        edgesAdded++;
      }
    }

    // Acquire vocabulary entries from extracted prose
    const sentences = splitSentences(primary.fullText);
    const lang = detectLanguage(primary.fullText);
    for (const kw of keywords.slice(0, 8)) {
      const exampleSentence = sentences.find((s) => s.toLowerCase().includes(kw)) ?? primary.summary;
      db.upsertVocabulary({
        word: kw,
        language: lang,
        meaning: `Concept term encountered while studying ${primary.concept} (${domain}).`,
        context: `${primary.concept} — ${domain}`,
        example: exampleSentence.slice(0, 220),
        source: primary.sourceTitle,
        confidence: Math.min(0.92, confidence),
      });
      vocabularyLearned++;
    }

    // Generate curiosity questions from newly discovered gaps
    knownConcepts.add(primary.concept.toLowerCase());
    const generated = generateCuriosityQuestions(primary.concept, primary.summary, knownConcepts);
    for (const gq of generated.slice(0, 2)) {
      db.addCuriosityQuestion(gq);
      questionsGenerated++;
    }

    // Mark matching queued curiosity questions as ANSWERED
    const allCuriosity = db.listCuriosityQuestions(100);
    for (const cq of allCuriosity) {
      if (cq.status === 'QUEUED' && cq.topic.toLowerCase() === topic.toLowerCase()) {
        db.updateCuriosityStatus(cq.id, 'ANSWERED', primary.summary.slice(0, 280));
      }
    }

    // Record episodic memory + reinforcement
    db.addMemoryEntry({
      layer: 'EPISODIC',
      title: `Public Research: ${primary.concept}`,
      content: `Checked ${sourcesChecked.length} public source(s), acquired "${primary.concept}" (${epistemicStatus}), formed ${edgesAdded} graph link(s), and learned ${vocabularyLearned} vocabulary term(s).`,
      metadata: { topic, sourcesChecked: sourcesChecked.length, conflicts: conflictsDetected.length },
      confidence,
    });

    db.adjustReinforcement(
      computeReinforcementDelta(conflictsDetected.length > 0 ? 'CONTRADICTION_DETECTED' : 'VERIFIED_KNOWLEDGE')
    );

    db.addAuditLog(
      'PUBLIC_RESEARCH_COMPLETED',
      'ELYON',
      'INFO',
      `Researched "${topic}" via ${sourcesChecked.length} public source(s). Extracted ${recordsCreated.length} knowledge record(s), ${edgesAdded} graph edge(s).`
    );
  }

  const limitationNote =
    extractedFindings.length === 0
      ? sourcesChecked.map((s) => s.note).filter(Boolean).join(' ') ||
        'No publicly accessible structured content was retrieved for this topic.'
      : null;

  if (params.queueItemId) {
    db.updateResearchQueueItem(params.queueItemId, {
      status: extractedFindings.length > 0 ? 'COMPLETED' : 'BLOCKED',
      sourcesChecked: sourcesChecked.length,
      factsExtracted: recordsCreated.length,
      conflictsFound: conflictsDetected.length,
      limitationNote,
      completedAt: new Date().toISOString(),
    });
  }

  return {
    topic,
    sourcesChecked,
    recordsCreated,
    edgesAdded,
    vocabularyLearned,
    questionsGenerated,
    conflictsDetected,
    limitationNote,
  };
}
