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
import {
  buildSearchFallbackQueries,
  isValidResearchTopic,
  normalizeConceptKey,
  parseRetryAfterMs,
  reconstructOpenAlexAbstract,
} from '../src/core/researchHelpers';
import { computeReinforcementDelta, generateCuriosityQuestions } from '../src/core/developmental';
import type { KnowledgeRecord, ResearchSourceRecord } from '../src/core/types';
import type { ElyonDatabase } from './db';

// Compliant Wikimedia & OpenAlex User-Agent with project identifier and contact URI
const USER_AGENT =
  'ELYON-Developmental-AI-Lab/1.0 (https://project-elyon.org; contact@project-elyon.org) NodeFetch/22';

const hostLastRequest = new Map<string, number>();
const hostCooldowns = new Map<string, { until: number; consecutive429s: number }>();
const robotsCache = new Map<string, { content: string; fetchedAt: number }>();
const responseCache = new Map<
  string,
  { text: string; contentType: string; httpStatus: number; fetchedAt: number }
>();

const RESPONSE_CACHE_TTL_MS = 5 * 60 * 1000;

export function getHostRateLimitStatus(): { host: string; retryInSec: number; consecutive429s: number }[] {
  const now = Date.now();
  const active: { host: string; retryInSec: number; consecutive429s: number }[] = [];
  for (const [host, entry] of hostCooldowns.entries()) {
    if (entry.until > now) {
      active.push({
        host,
        retryInSec: Math.max(1, Math.ceil((entry.until - now) / 1000)),
        consecutive429s: entry.consecutive429s,
      });
    } else {
      hostCooldowns.delete(host);
    }
  }
  return active;
}

function getMinHostIntervalMs(hostname: string): number {
  if (hostname.endsWith('wikipedia.org') || hostname.endsWith('wikidata.org')) {
    return 1250;
  }
  return 650;
}

async function respectRateLimit(hostname: string): Promise<void> {
  const now = Date.now();
  const prev = hostLastRequest.get(hostname) ?? 0;
  const waitMs = getMinHostIntervalMs(hostname) - (now - prev);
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
  rateLimited?: boolean;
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

  // Return cached response if still fresh (avoids redundant API hits and 429s)
  const cachedResp = responseCache.get(validation.normalizedUrl);
  if (cachedResp && Date.now() - cachedResp.fetchedAt < RESPONSE_CACHE_TTL_MS) {
    return {
      ok: true,
      status: 'SUCCESS',
      httpStatus: cachedResp.httpStatus,
      text: cachedResp.text,
      contentType: cachedResp.contentType,
      note: null,
    };
  }

  // Respect active HTTP 429 cooldown circuit breaker for this host
  const cooldown = hostCooldowns.get(validation.hostname);
  if (cooldown && cooldown.until > Date.now()) {
    const retryInSec = Math.max(1, Math.ceil((cooldown.until - Date.now()) / 1000));
    return {
      ok: false,
      status: 'HTTP_ERROR',
      httpStatus: 429,
      text: '',
      contentType: '',
      rateLimited: true,
      note: `Rate-limit cooldown active for ${validation.hostname} (retry in ${retryInSec}s); skipped to respect host policy.`,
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

    if (response.status === 429) {
      const prev429 = (hostCooldowns.get(validation.hostname)?.consecutive429s ?? 0) + 1;
      const backoffMs = parseRetryAfterMs(response.headers.get('retry-after'), prev429);
      hostCooldowns.set(validation.hostname, {
        until: Date.now() + backoffMs,
        consecutive429s: prev429,
      });
      const retryInSec = Math.ceil(backoffMs / 1000);
      return {
        ok: false,
        status: 'HTTP_ERROR',
        httpStatus: 429,
        text: '',
        contentType: response.headers.get('content-type') ?? '',
        rateLimited: true,
        note: `Host ${validation.hostname} returned HTTP 429 (rate-limited). Cooling down for ${retryInSec}s and falling back to other public sources.`,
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

    // Successful call resets any prior cooldown counter for this host
    hostCooldowns.delete(validation.hostname);

    const buffer = await response.arrayBuffer();
    const slice = buffer.byteLength > maxBytes ? buffer.slice(0, maxBytes) : buffer;
    const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
    const contentType = response.headers.get('content-type') ?? 'text/plain';

    // Keep cache bounded to 120 entries
    if (responseCache.size >= 120) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(validation.normalizedUrl, {
      text,
      contentType,
      httpStatus: response.status,
      fetchedAt: Date.now(),
    });

    return {
      ok: true,
      status: 'SUCCESS',
      httpStatus: response.status,
      text,
      contentType,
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
 *  2. Wikipedia single-call MediaWiki full-text search + intro extract (avoids 404s & halves request volume)
 *  3. Wikidata Public Entity Search API (independent structured ontology corroboration)
 *  4. OpenAlex Public Scholarly API (academic abstracts & citations — now synthesizes real findings even if Wikipedia is rate-limited)
 */
export async function executePublicResearch(
  db: ElyonDatabase,
  params: { topic: string; targetUrl?: string | null; queueItemId?: string | null; domainHint?: string | null }
): Promise<ResearchExecutionResult> {
  const topic = params.topic.trim();
  const policy = db.getKv<typeof import('./db').DEFAULT_SECURITY_POLICY>('security_policy')!;
  const maxBytes = policy?.maxFetchBytes ?? 512 * 1024;
  const checkRobots = policy?.respectRobotsTxt ?? true;

  const sourcesChecked: ResearchSourceRecord[] = [];
  const candidateRelatedTopics: string[] = [];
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
          reliabilityScore:
            domain.endsWith('.edu') || domain.endsWith('.gov') || domain.includes('wikipedia.org') ? 0.86 : 0.68,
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
          reliability:
            domain.endsWith('.edu') || domain.endsWith('.gov') || domain.includes('wikipedia.org') ? 0.85 : 0.65,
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
    const fallbackQueries = buildSearchFallbackQueries(topic);
    let resolvedCanonicalConcept = fallbackQueries[0] ?? topic;

    // 1. Wikipedia single-call full-text search + intro extract (eliminates 404s on multi-word topics & halves requests)
    let wikiMatched = false;
    let lastWikiError: { status: ResearchSourceRecord['status']; httpStatus: number | null; note: string | null; url: string } | null = null;

    for (const q of fallbackQueries.slice(0, 2)) {
      const mwUrl =
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}` +
        `&gsrnamespace=0&gsrlimit=2&prop=extracts|info|description&exintro=1&explaintext=1&exchars=1400&inprop=url&redirects=1&format=json&formatversion=2`;
      const mwRes = await safeFetchText(mwUrl, maxBytes, false);

      if (mwRes.ok) {
        try {
          const data = JSON.parse(mwRes.text) as {
            query?: {
              pages?: {
                title?: string;
                index?: number;
                extract?: string;
                fullurl?: string;
                description?: string;
              }[];
            };
          };
          const pages = [...(data.query?.pages ?? [])]
            .filter((p) => (p.extract ?? '').trim().length >= 30 && !/may refer to:\s*$/i.test((p.extract ?? '').trim()))
            .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));

          if (pages.length > 0) {
            const topPage = pages[0];
            const extract = (topPage.extract ?? '').trim();
            const wikiTitle = topPage.title ?? q;
            resolvedCanonicalConcept = wikiTitle;
            const pageUrl =
              topPage.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(wikiTitle.replace(/\s+/g, '_'))}`;
            const sentences = splitSentences(extract);

            sourcesChecked.push(
              db.addResearchSource({
                queueItemId: params.queueItemId ?? null,
                topic,
                title: `Wikipedia: ${wikiTitle}`,
                url: pageUrl,
                domain: 'en.wikipedia.org',
                status: 'SUCCESS',
                httpStatus: mwRes.httpStatus,
                excerpt: extract.slice(0, 360),
                claimsExtracted: Math.max(1, sentences.length),
                citationsCount: 1,
                reliabilityScore: 0.85,
                note: topPage.description ?? null,
              })
            );
            extractedFindings.push({
              concept: wikiTitle,
              summary: sentences.slice(0, 2).join(' ') || extract.slice(0, 280),
              fullText: extract,
              sourceTitle: `Wikipedia (${wikiTitle})`,
              sourceUrl: pageUrl,
              reliability: 0.85,
              citations: 1,
            });
            if (pages[1]?.title && isValidResearchTopic(pages[1].title)) {
              candidateRelatedTopics.push(pages[1].title);
            }
            wikiMatched = true;
            break;
          }
        } catch {
          // try fallback query
        }
      } else {
        lastWikiError = { status: mwRes.status, httpStatus: mwRes.httpStatus, note: mwRes.note, url: mwUrl };
        if (mwRes.rateLimited) {
          // Immediately stop hitting Wikipedia during 429 cooldown
          break;
        }
      }
    }

    if (!wikiMatched && lastWikiError) {
      sourcesChecked.push(
        db.addResearchSource({
          queueItemId: params.queueItemId ?? null,
          topic,
          title: `Wikipedia lookup: ${topic}`,
          url: lastWikiError.url,
          domain: 'en.wikipedia.org',
          status: lastWikiError.status,
          httpStatus: lastWikiError.httpStatus,
          excerpt: '',
          claimsExtracted: 0,
          citationsCount: 0,
          reliabilityScore: 0,
          note: lastWikiError.note,
        })
      );
    }

    // 2. Independent Source #2: Wikidata Public Structured Entity Search
    const wdQueries = resolvedCanonicalConcept.toLowerCase() !== topic.toLowerCase()
      ? [resolvedCanonicalConcept, ...fallbackQueries.filter((q) => q.toLowerCase() !== resolvedCanonicalConcept.toLowerCase())]
      : fallbackQueries;

    for (const wdQuery of wdQueries.slice(0, 2)) {
      const wikidataUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(wdQuery)}&language=en&limit=3&format=json`;
      const wdRes = await safeFetchText(wikidataUrl, maxBytes, false);
      if (!wdRes.ok) {
        if (wdRes.rateLimited) {
          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `Wikidata lookup: ${wdQuery}`,
              url: wikidataUrl,
              domain: 'www.wikidata.org',
              status: wdRes.status,
              httpStatus: wdRes.httpStatus,
              excerpt: '',
              claimsExtracted: 0,
              citationsCount: 0,
              reliabilityScore: 0,
              note: wdRes.note,
            })
          );
        }
        break;
      }

      try {
        const data = JSON.parse(wdRes.text) as {
          search?: { id: string; label?: string; description?: string; concepturi?: string }[];
        };
        const top = (data.search ?? []).find(
          (item) => item.description && !/wikimedia disambiguation/i.test(item.description)
        );
        if (top && top.description) {
          const entityUrl = top.concepturi ?? `https://www.wikidata.org/wiki/${top.id}`;
          const wdLabel = top.label ?? wdQuery;
          const wdText = `${wdLabel} (${top.id}): ${top.description}.`;
          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `Wikidata Entity ${top.id}: ${wdLabel}`,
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
            concept: extractedFindings[0]?.concept ?? wdLabel,
            summary: wdText,
            fullText: wdText,
            sourceTitle: `Wikidata (${top.id})`,
            sourceUrl: entityUrl,
            reliability: 0.82,
            citations: 1,
          });
          break;
        }
      } catch {
        // continue fallback
      }
    }

    // 3. Independent Source #3: OpenAlex Public Scientific Literature API (free, no key — now extracts real abstracts & findings!)
    const oaQuery = fallbackQueries[0] ?? topic;
    const openAlexUrl = `https://api.openalex.org/works?search=${encodeURIComponent(oaQuery)}&per-page=3&select=id,display_name,publication_year,cited_by_count,doi,abstract_inverted_index,primary_topic`;
    const oaRes = await safeFetchText(openAlexUrl, maxBytes, false);
    if (oaRes.ok) {
      try {
        const data = JSON.parse(oaRes.text) as {
          results?: {
            id: string;
            display_name?: string;
            publication_year?: number;
            cited_by_count?: number;
            doi?: string;
            abstract_inverted_index?: Record<string, number[]> | null;
            primary_topic?: { display_name?: string; field?: { display_name?: string } } | null;
          }[];
        };
        const works = data.results ?? [];
        if (works.length > 0) {
          const citationsText = works
            .map((w) => `"${w.display_name ?? 'Untitled'}" (${w.publication_year ?? 'n.d.'}, cited ${w.cited_by_count ?? 0}x)`)
            .join('; ');
          const bestAbstract = works
            .map((w) => reconstructOpenAlexAbstract(w.abstract_inverted_index, 85))
            .find((abs) => abs.length >= 45);
          const primaryTopicName = works.find((w) => w.primary_topic?.display_name)?.primary_topic?.display_name;
          const fieldName = works.find((w) => w.primary_topic?.field?.display_name)?.primary_topic?.field?.display_name;

          if (primaryTopicName && isValidResearchTopic(primaryTopicName)) {
            candidateRelatedTopics.push(primaryTopicName);
          }

          const scholarlySummary = bestAbstract
            ? `${bestAbstract}${primaryTopicName ? ` (Academic topic: ${primaryTopicName}.)` : ''}`
            : `${resolvedCanonicalConcept} is studied in public scholarly literature${fieldName ? ` within ${fieldName}` : ''}, including ${citationsText}.`;

          const primaryWorkUrl = works[0].doi ?? works[0].id ?? openAlexUrl;

          sourcesChecked.push(
            db.addResearchSource({
              queueItemId: params.queueItemId ?? null,
              topic,
              title: `OpenAlex Scholarly Index: ${oaQuery}`,
              url: primaryWorkUrl,
              domain: 'api.openalex.org',
              status: 'SUCCESS',
              httpStatus: oaRes.httpStatus,
              excerpt: scholarlySummary.slice(0, 360),
              claimsExtracted: works.length,
              citationsCount: works.length,
              reliabilityScore: 0.86,
              note: `${works.length} scholarly reference(s) indexed${primaryTopicName ? ` · Topic: ${primaryTopicName}` : ''}`,
            })
          );

          // Push into extractedFindings so OpenAlex genuinely contributes facts & corroboration!
          extractedFindings.push({
            concept: extractedFindings[0]?.concept ?? resolvedCanonicalConcept,
            summary: scholarlySummary.slice(0, 380),
            fullText: `${scholarlySummary}\n\nReferenced public works: ${citationsText}`,
            sourceTitle: `OpenAlex Scholarly Index (${works.length} works)`,
            sourceUrl: primaryWorkUrl,
            reliability: 0.84,
            citations: works.length,
          });
        }
      } catch {
        // ignore JSON parse failure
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
    const independentSources = new Set(
      extractedFindings.map((f) => {
        try {
          return new URL(f.sourceUrl).hostname;
        } catch {
          return f.sourceTitle;
        }
      })
    ).size;

    // Cross-source contradiction check against newly fetched sources and existing memory
    for (let i = 1; i < extractedFindings.length; i++) {
      const check = detectContradiction(primary.summary, extractedFindings[i].summary);
      if (check.hasContradiction && check.reason) {
        conflictsDetected.push(check.reason);
      }
    }
    const existingMatch = existingRecords.find(
      (r) => normalizeConceptKey(r.concept) === normalizeConceptKey(primary.concept)
    );
    if (existingMatch) {
      const check = detectContradiction(existingMatch.summary, primary.summary);
      if (check.hasContradiction && check.reason) {
        conflictsDetected.push(check.reason);
      }
    }

    const combinedText = extractedFindings.map((f) => f.fullText).join('\n\n');
    const keywords = extractKeywords(combinedText, 12).filter((k) => isValidResearchTopic(k));
    const classifiedDomain = classifySubjectDomain(`${primary.concept} ${topic} ${combinedText}`);
    const domain =
      classifiedDomain === 'General Inquiry' && params.domainHint ? params.domainHint : classifiedDomain;

    const avgReliability =
      extractedFindings.reduce((acc, f) => acc + f.reliability, 0) / extractedFindings.length;
    const confidence = Math.min(
      0.95,
      avgReliability + (independentSources >= 2 ? 0.08 : 0) - (conflictsDetected.length > 0 ? 0.25 : 0)
    );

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
      relatedConcepts: [
        ...new Set([
          ...candidateRelatedTopics,
          ...keywords.slice(0, 6).map((w) => w.charAt(0).toUpperCase() + w.slice(1)),
        ]),
      ].slice(0, 6),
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
      if (normalizeConceptKey(cap) !== normalizeConceptKey(primary.concept)) {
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

    // Generate high-signal, deduplicated curiosity questions from newly discovered gaps
    knownConcepts.add(primary.concept.toLowerCase());
    knownConcepts.add(topic.toLowerCase());
    const generated = generateCuriosityQuestions(
      primary.concept,
      primary.summary,
      knownConcepts,
      candidateRelatedTopics
    );
    for (const gq of generated.slice(0, 2)) {
      db.addCuriosityQuestion(gq);
      questionsGenerated++;
    }

    // Mark matching queued curiosity questions as ANSWERED
    const topicKey = normalizeConceptKey(topic);
    const conceptKey = normalizeConceptKey(primary.concept);
    const allCuriosity = db.listCuriosityQuestions(120);
    for (const cq of allCuriosity) {
      const cqKey = normalizeConceptKey(cq.topic);
      if (cq.status === 'QUEUED' && (cqKey === topicKey || cqKey === conceptKey)) {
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
  } else {
    // If genuinely no sources yielded content, mark matching queued curiosity items BLOCKED so they don't loop
    const topicKey = normalizeConceptKey(topic);
    const allCuriosity = db.listCuriosityQuestions(120);
    for (const cq of allCuriosity) {
      if (cq.status === 'QUEUED' && normalizeConceptKey(cq.topic) === topicKey) {
        db.updateCuriosityStatus(cq.id, 'BLOCKED', 'No extractable public content available at this time.');
      }
    }
  }

  const limitationNote =
    extractedFindings.length === 0
      ? sourcesChecked.map((s) => s.note).filter(Boolean).join(' ') ||
        'No publicly accessible structured content was retrieved for this topic.'
      : sourcesChecked.some((s) => s.httpStatus === 429)
      ? 'Wikipedia rate-limit cooldown active; facts were verified via fallback public sources (Wikidata / OpenAlex).'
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
