/**
 * Work IQ MCP client — live real-time Microsoft Teams transcript via Microsoft 365 Copilot.
 *
 * Requires: M365 Copilot license + "Hirelense Work IQ" Entra app connected via the
 * platform OAuth connector (workiq_hirelense). The OAuth token is read from the
 * platform secrets file at runtime (auto-refreshed when user reconnects).
 *
 * When no token is present (not yet connected or license not yet active), every public
 * function returns null/[] so callers can degrade gracefully.
 */

import os from 'os';
import path from 'path';
import fs from 'fs';

const MCP_ENDPOINT = 'https://workiq.svc.cloud.microsoft/mcp';
const MCP_PROTOCOL = '2024-11-05';

// ---------------------------------------------------------------------------
// Token reader — reads the platform-managed OAuth token for workiq_hirelense
// ---------------------------------------------------------------------------
export function getWorkIQToken(): string {
  const secretsPath = path.join(os.homedir(), '.config', 'abacusai_auth_secrets.json');
  try {
    const data = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ secretsPath, 'utf-8'));
    // Try the connector key first (workiq_hirelense), then legacy fallback (workiq)
    for (const key of Object.keys(data)) {
      if (key.toLowerCase() === 'workiq_hirelense' || key.toLowerCase() === 'workiq') {
        const s = data[key]?.secrets ?? data[key];
        const tok = s?.access_token ?? s?.token;
        const val = typeof tok === 'object' ? tok?.value : tok;
        if (val && typeof val === 'string' && val.length > 20) return val;
      }
    }
  } catch {}
  return '';
}

export function isWorkIQConnected(): boolean {
  return getWorkIQToken().length > 20;
}

// ---------------------------------------------------------------------------
// MCP session management
// ---------------------------------------------------------------------------
export interface WorkIQSession {
  token: string;
  sessionId: string;
  tools: WorkIQTool[];
}

export interface WorkIQTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface WorkIQTurn {
  speaker: 'HR' | 'Candidate';
  rawSpeaker: string;
  text: string;
  timestamp?: string;
}

async function mcpPost(
  token: string,
  sessionId: string | null,
  method: string,
  params: Record<string, unknown> = {}
): Promise<{ status: number; body: Record<string, unknown> | null; headers: Headers }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;

  try {
    const res = await fetch(MCP_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      signal: AbortSignal.timeout(35_000),
    });
    let body: Record<string, unknown> | null = null;
    try {
      const text = await res.text();
      // SSE responses have "event: ...\ndata: ..." lines — extract the last data line
      if (text.includes('data:')) {
        const dataLines = text.split('\n').filter(l => l.startsWith('data:')).map(l => l.replace(/^data:\s*/, ''));
        const lastData = dataLines[dataLines.length - 1] ?? '';
        if (lastData) body = JSON.parse(lastData);
      } else {
        body = JSON.parse(text);
      }
    } catch {}
    return { status: res.status, body, headers: res.headers };
  } catch (err) {
    console.error('[WorkIQ] fetch error', method, err);
    return { status: 0, body: null, headers: new Headers() };
  }
}

/**
 * Establish an MCP session and discover available tools.
 * Returns null if authentication or connectivity fails.
 */
export async function initWorkIQSession(): Promise<WorkIQSession | null> {
  const token = getWorkIQToken();
  if (!token) return null;

  // 1. Initialize
  const initRes = await mcpPost(token, null, 'initialize', {
    protocolVersion: MCP_PROTOCOL,
    capabilities: {},
    clientInfo: { name: 'hirelense', version: '1.0' },
  });

  if (initRes.status !== 200) {
    console.error('[WorkIQ] initialize failed:', initRes.status, initRes.body);
    return null;
  }

  const sessionId = initRes.headers.get('Mcp-Session-Id') ?? initRes.headers.get('mcp-session-id') ?? '';

  // 2. Discover tools
  const toolsRes = await mcpPost(token, sessionId, 'tools/list', {});
  const tools: WorkIQTool[] = (toolsRes.body as any)?.result?.tools ?? [];

  console.log(
    '[WorkIQ] session ready. sessionId present:',
    !!sessionId,
    'tools:',
    tools.map((t) => t.name)
  );
  return { token, sessionId, tools };
}

// ---------------------------------------------------------------------------
// Tool helpers
// ---------------------------------------------------------------------------
async function callTool(
  session: WorkIQSession,
  toolName: string,
  args: Record<string, unknown>
): Promise<unknown> {
  const res = await mcpPost(session.token, session.sessionId, 'tools/call', {
    name: toolName,
    arguments: args,
  });
  if (res.status !== 200) return null;
  return (res.body as any)?.result?.content?.[0]?.text ?? (res.body as any)?.result ?? null;
}

/** True if any available tool name contains the substring (case-insensitive) */
function hasTool(session: WorkIQSession, ...substrings: string[]): string | null {
  for (const sub of substrings) {
    const found = session.tools.find((t) => t.name.toLowerCase().includes(sub.toLowerCase()));
    if (found) return found.name;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Live transcript fetching — uses the Work IQ 'ask' tool (Copilot agent)
// ---------------------------------------------------------------------------

/**
 * Fetch the latest transcript text from Work IQ for a meeting.
 * Uses the 'ask' tool which delegates to M365 Copilot for transcript retrieval.
 * Returns an array of new turns since the last call.
 */
export async function fetchLiveTurns(
  session: WorkIQSession,
  meetingId: string,
  hrSpeaker: string,
  seenTexts: Set<string>
): Promise<WorkIQTurn[]> {
  // The 'ask' tool delegates to M365 Copilot which can access transcript data.
  // Provide a targeted question for the most useful output format.
  const question = meetingId
    ? `Give me the latest transcript lines from the Teams meeting (ID or title: ${meetingId}). Format each line as "SpeakerName: what they said". Only the transcript lines, no commentary.`
    : `Give me the latest transcript from my most recent Teams meeting that is currently in progress or just ended. Format each line as "SpeakerName: what they said". Only the transcript lines, no commentary.`;

  const result = await callTool(session, 'ask', { question });
  const rawText = typeof result === 'string' ? result : '';

  if (!rawText) {
    // Fallback: try 'retrieve' for raw search results
    const retrieveResult = await callTool(session, 'retrieve', {
      query: `transcript ${meetingId || 'latest meeting'}`,
    });
    const fallbackText = typeof retrieveResult === 'string' ? retrieveResult : '';
    if (!fallbackText) return [];
    return parseTurnsFromText(fallbackText, hrSpeaker, seenTexts);
  }

  return parseTurnsFromText(rawText, hrSpeaker, seenTexts);
}

/**
 * Parse a plain-text or VTT blob into labeled turns, skipping already-seen ones.
 */
function parseTurnsFromText(
  text: string,
  hrSpeaker: string,
  seenTexts: Set<string>
): WorkIQTurn[] {
  const turns: WorkIQTurn[] = [];
  const hrLower = hrSpeaker.toLowerCase().trim();

  // Try VTT format first (same as Graph transcripts)
  const vttMatches = [...text.matchAll(/<v ([^>]+)>([\s\S]*?)<\/v>/g)];
  if (vttMatches.length > 0) {
    for (const m of vttMatches) {
      const rawSpeaker = m[1].trim();
      const spokenText = m[2].replace(/<[^>]+>/g, '').trim();
      if (!spokenText || seenTexts.has(spokenText)) continue;
      seenTexts.add(spokenText);
      const isHR = rawSpeaker.toLowerCase().includes(hrLower);
      turns.push({ speaker: isHR ? 'HR' : 'Candidate', rawSpeaker, text: spokenText });
    }
    return turns;
  }

  // Try "SPEAKER: text" line format (agent response fallback)
  const lines = text.split('\n');
  for (const line of lines) {
    const match = line.match(/^([A-Za-z0-9 _-]+):\s*(.+)/);
    if (!match) continue;
    const rawSpeaker = match[1].trim();
    const spokenText = match[2].trim();
    if (!spokenText || seenTexts.has(spokenText)) continue;
    seenTexts.add(spokenText);
    const isHR = rawSpeaker.toLowerCase().includes(hrLower);
    turns.push({ speaker: isHR ? 'HR' : 'Candidate', rawSpeaker, text: spokenText });
  }

  return turns;
}
