import { extractKeywords } from './nlp';
import type { SlashCommandDef } from './types';

export const SLASH_COMMANDS: SlashCommandDef[] = [
  {
    command: '/research',
    syntax: '/research <topic>',
    description: 'Search public sources (Wikipedia, Wikidata, OpenAlex) and store verified facts.',
    example: '/research Photosynthesis',
    insertText: '/research ',
  },
  {
    command: '/teach',
    syntax: '/teach <Concept> = <explanation>',
    description: 'Teach ELYON a new concept directly into semantic memory and the knowledge graph.',
    example: '/teach Entropy = Measure of disorder or uncertainty in a system.',
    insertText: '/teach ',
  },
  {
    command: '/memory',
    syntax: '/memory <query>',
    description: 'Search ELYON’s persistent SQLite semantic memory without triggering web research.',
    example: '/memory gravity',
    insertText: '/memory ',
  },
  {
    command: '/skill',
    syntax: '/skill <name> <json>',
    description: 'Execute an approved or mastered procedural skill in the isolated sandbox.',
    example: '/skill statistics {"values":[4,8,15,16,23,42]}',
    insertText: '/skill ',
  },
  {
    command: '/stage',
    syntax: '/stage',
    description: 'Inspect ELYON’s current developmental stage, progress milestones, and metrics.',
    example: '/stage',
    insertText: '/stage',
  },
  {
    command: '/help',
    syntax: '/help',
    description: 'List all available chat slash commands and interaction modes.',
    example: '/help',
    insertText: '/help',
  },
];

export type ParsedSlashCommand =
  | { name: 'research'; topic: string }
  | { name: 'teach'; concept: string; explanation: string; invalid?: false }
  | { name: 'teach'; invalid: true; error: string }
  | { name: 'memory'; query: string }
  | { name: 'skill'; skillName: string; jsonArgs: string; invalid?: false }
  | { name: 'skill'; invalid: true; error: string }
  | { name: 'stage' }
  | { name: 'help' }
  | { name: 'unknown'; rawCommand: string };

/**
 * Parses leading slash commands from chat input. Returns null if the message does not start with `/`.
 */
export function parseSlashCommand(rawInput: string): ParsedSlashCommand | null {
  const input = rawInput.trim();
  if (!input.startsWith('/')) return null;

  const firstSpace = input.search(/\s/);
  const cmd = (firstSpace === -1 ? input : input.slice(0, firstSpace)).toLowerCase();
  const rest = firstSpace === -1 ? '' : input.slice(firstSpace).trim();

  if (cmd === '/help' || cmd === '/?') {
    return { name: 'help' };
  }

  if (cmd === '/stage' || cmd === '/status') {
    return { name: 'stage' };
  }

  if (cmd === '/research' || cmd === '/search') {
    return { name: 'research', topic: rest.replace(/^["']|["']$/g, '').trim() };
  }

  if (cmd === '/memory' || cmd === '/recall') {
    return { name: 'memory', query: rest.replace(/^["']|["']$/g, '').trim() };
  }

  if (cmd === '/teach' || cmd === '/learn') {
    const match = rest.match(/^([^=:\n]{2,80})\s*(?:=|:|-)\s*(.+)$/s);
    if (!match) {
      return {
        name: 'teach',
        invalid: true,
        error: 'Use the format: /teach <Concept> = <explanation>',
      };
    }
    return {
      name: 'teach',
      concept: match[1].trim(),
      explanation: match[2].trim(),
    };
  }

  if (cmd === '/skill' || cmd === '/run') {
    const match = rest.match(/^([^{]+?)\s*(\{[\s\S]+\})$/);
    if (!match) {
      return {
        name: 'skill',
        invalid: true,
        error: 'Use the format: /skill <skill name> {"key": "value"}',
      };
    }
    return {
      name: 'skill',
      skillName: match[1].trim(),
      jsonArgs: match[2].trim(),
    };
  }

  return { name: 'unknown', rawCommand: cmd };
}

/**
 * Filters slash commands for the interactive composer palette when the user is typing a leading `/...` token.
 */
export function filterSlashCommands(rawInput: string): SlashCommandDef[] {
  if (!rawInput.startsWith('/')) return [];
  // Close palette once user has typed a space and moved into arguments
  if (/\s/.test(rawInput)) return [];
  const prefix = rawInput.toLowerCase();
  return SLASH_COMMANDS.filter((item) => item.command.startsWith(prefix));
}

export type ConversationalIntent =
  | 'GREETING'
  | 'THANKS'
  | 'FAREWELL'
  | 'CAPABILITIES'
  | 'RECENT_LEARNING'
  | 'FOLLOW_UP'
  | 'FACTUAL_QUERY';

/**
 * Classifies non-slash conversational messages into grounded local intents before falling back to retrieval/research.
 */
export function detectConversationalIntent(rawInput: string, hasLastTopic = false): ConversationalIntent {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const stripped = lower.replace(/[!.,?]+$/g, '').trim();

  // Greetings (pure greeting or greeting directed at ELYON)
  if (
    /^(?:hi|hello|hey|yo|hiya|greetings|namaste|good\s+(?:morning|afternoon|evening|day))(?:\s+(?:elyon|there|friend|ai))?(?:\s+how\s+are\s+you)?$/i.test(
      stripped
    ) ||
    /^(?:how\s+are\s+you(?:\s+doing)?|what'?s\s+up|how\s+is\s+it\s+going)(?:\s+elyon)?$/i.test(stripped)
  ) {
    return 'GREETING';
  }

  // Thanks / Appreciation
  if (/^(?:thanks|thank\s+you|thx|ty|appreciate\s+it|great\s+job|nice\s+work|well\s+done|awesome)(?:\s+elyon)?$/i.test(stripped)) {
    return 'THANKS';
  }

  // Farewells
  if (/^(?:bye|goodbye|see\s+you|see\s+ya|farewell|good\s*night|talk\s+later|catch\s+you\s+later)(?:\s+elyon)?$/i.test(stripped)) {
    return 'FAREWELL';
  }

  // Capabilities / What can you do
  if (
    /\b(?:what\s+can\s+you\s+do|what\s+are\s+your\s+capabilities|how\s+do\s+i\s+use\s+you|how\s+do\s+you\s+work|help\s+me\s+get\s+started)\b/i.test(
      lower
    )
  ) {
    return 'CAPABILITIES';
  }

  // Recent learning / discoveries
  if (
    /\b(?:what\s+have\s+you\s+learned|what\s+did\s+you\s+learn|recent\s+discoveries|latest\s+knowledge|show\s+recent\s+learning)\b/i.test(
      lower
    )
  ) {
    return 'RECENT_LEARNING';
  }

  // Multi-turn follow-up referencing previous topic in the thread
  if (
    hasLastTopic &&
    (/^(?:tell\s+me\s+more|more\s+detail|more\s+details|go\s+deeper|elaborate|continue|explain\s+more|expand\s+on\s+(?:that|it|this)|tell\s+me\s+more\s+about\s+(?:it|that|this)|what\s+else(?:\s+do\s+you\s+know)?(?:\s+about\s+(?:it|that|this))?|how\s+does\s+(?:it|that|this)\s+work|why\s+does\s+(?:it|that|this)\s+matter|what\s+is\s+(?:it|that|this)\s+(?:connected|related)\s+to|how\s+is\s+(?:it|that|this)\s+related)\b/i.test(
      stripped
    ) ||
      /\b(?:about\s+it|about\s+that|about\s+this|its\s+(?:connections|relations|sources|origins|meaning))\b/i.test(
        stripped
      ))
  ) {
    return 'FOLLOW_UP';
  }

  return 'FACTUAL_QUERY';
}

/**
 * Extracts a clean, research-friendly canonical topic from a natural-language question or resolves pronouns via lastTopic.
 */
export function extractFactualQueryTopic(rawInput: string, lastTopic?: string | null): string {
  const input = rawInput.trim();
  const cleaned = input.replace(/[?!.]+$/g, '').trim();

  // Direct pronoun follow-up
  if (
    lastTopic &&
    /\b(?:it|that|this|they|them|its)\b/i.test(cleaned) &&
    cleaned.split(/\s+/).length <= 8
  ) {
    return lastTopic;
  }

  // Strip common natural question preambles to preserve multi-word phrases cleanly
  const preamblePatterns = [
    /^(?:what\s+is|what\s+are|what's|whats|who\s+is|who\s+was|who\s+are|where\s+is|when\s+was|why\s+is|why\s+does|how\s+does|how\s+do|how\s+is)\s+(?:a|an|the)?\s*/i,
    /^(?:can\s+you\s+)?(?:explain|define|describe|summarize|tell\s+me\s+about|teach\s+me\s+about|look\s+up|find\s+out\s+about)\s+(?:a|an|the)?\s*/i,
    /^(?:do\s+you\s+know\s+(?:about|what)?)\s+(?:a|an|the)?\s*/i,
  ];

  let candidate = cleaned;
  for (const pattern of preamblePatterns) {
    const next = candidate.replace(pattern, '').trim();
    if (next !== candidate && next.length >= 2) {
      candidate = next;
      break;
    }
  }

  // Trim trailing filler clauses like "in simple terms", "please", "works"
  candidate = candidate
    .replace(/\b(?:please|in\s+simple\s+terms|briefly|for\s+me|right\s+now|mean|work|works)\s*$/i, '')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const words = candidate.split(/\s+/).filter(Boolean);
  if (words.length >= 1 && words.length <= 5 && candidate.length >= 2 && candidate.length <= 64) {
    return words
      .map((w, idx) =>
        idx === 0 || w.length > 3 ? w.charAt(0).toUpperCase() + w.slice(1) : w.toLowerCase()
      )
      .join(' ');
  }

  // Fall back to top NLP keywords
  const kws = extractKeywords(cleaned, 3);
  if (kws.length > 0) {
    return kws
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  return cleaned.slice(0, 48);
}

/**
 * Generates a concise 3–6 word thread title from the user's first prompt.
 */
export function deriveSessionTitle(firstMessage: string): string {
  const trimmed = firstMessage.trim();
  if (!trimmed) return 'New Chat';

  const parsed = parseSlashCommand(trimmed);
  if (parsed) {
    if (parsed.name === 'research' && parsed.topic) {
      return `Research: ${parsed.topic.slice(0, 34)}`;
    }
    if (parsed.name === 'teach' && !parsed.invalid) {
      return `Teach: ${parsed.concept.slice(0, 36)}`;
    }
    if (parsed.name === 'memory' && parsed.query) {
      return `Memory: ${parsed.query.slice(0, 35)}`;
    }
    if (parsed.name === 'skill' && !parsed.invalid) {
      return `Skill: ${parsed.skillName.slice(0, 36)}`;
    }
    if (parsed.name === 'stage') return 'Developmental Stage Check';
    if (parsed.name === 'help') return 'Command Guide';
  }

  const cleaned = trimmed
    .replace(/^(?:hi|hello|hey)\s+elyon[,!.\s]*/i, '')
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Conversation with ELYON';

  const words = cleaned.split(/\s+/);
  const sliced = words.slice(0, 6).join(' ');
  const titled = sliced.charAt(0).toUpperCase() + sliced.slice(1);
  return titled.length > 44 ? `${titled.slice(0, 41)}...` : titled;
}

/**
 * Strips raw bracketed source prefixes (e.g. "[Wikipedia (India)]:", "[Wikidata (India)]:",
 * "[OpenAlex ...]:") and redundant whitespace from ELYON's reply prose while keeping
 * natural factual text intact. Structured attribution remains in message.sources.
 */
export function cleanReplyProse(rawText: string): string {
  if (!rawText) return '';
  return rawText
    // Strip legacy auto-research preambles on previously persisted chat replies
    .replace(
      /^I did not have\s+"[^"]+"\s+in my local memory yet,\s+so I automatically researched public sources[^\n]*:\s*\n*/i,
      ''
    )
    .replace(
      /\n*Stored in SQLite as\s+(?:VERIFIED|LEARNED|UNVERIFIED|INFERRED)[^\n]*\.$/i,
      ''
    )
    // Remove leading/line-start bracketed source headers like "[Wikipedia (India)]: " or "[Wikipedia: India] "
    .replace(
      /(^|\n)[ \t]*\[(?:Wikipedia|Wikidata|OpenAlex|Public Web|Source)[^\]]*\][ \t]*:?[ \t]*/gi,
      '$1'
    )
    // Remove inline bracketed encyclopedia/source citations like "[Wikipedia (India)]"
    .replace(/[ \t]*\[(?:Wikipedia|Wikidata|OpenAlex)[^\]]*\][ \t]*:?/gi, ' ')
    // Collapse excess blank lines and stray spaces before punctuation
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

