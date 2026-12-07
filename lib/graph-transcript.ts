import { getTeamsAccessToken } from './teams-token';

const GRAPH = 'https://graph.microsoft.com/v1.0';

async function graphGet(path: string, token: string) {
  const res = await fetch(`${GRAPH}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Graph ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

export interface TranscribedMeeting {
  subject: string;
  start: string;
  joinUrl: string;
  graphMeetingId: string;
  transcriptCount: number;
}

export async function getMyDisplayName(): Promise<string> {
  const token = getTeamsAccessToken();
  if (!token) return '';
  try {
    const me = await graphGet('/me?$select=displayName,givenName', token);
    return me?.displayName ?? me?.givenName ?? '';
  } catch {
    return '';
  }
}

// Resolve a meeting's onlineMeeting graph id from its joinWebUrl
async function resolveOnlineMeetingId(joinUrl: string, token: string): Promise<string | null> {
  const filter = encodeURIComponent(`joinWebUrl eq '${joinUrl}'`);
  try {
    const data = await graphGet(`/me/onlineMeetings?$filter=${filter}`, token);
    return data?.value?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

// List meetings from the last `days` days (and near future) that actually have transcripts
export async function listTranscribedMeetings(days = 45): Promise<TranscribedMeeting[]> {
  const token = getTeamsAccessToken();
  if (!token) return [];

  const now = new Date();
  const start = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  const end = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();

  let events: any[] = [];
  try {
    const cv = await graphGet(
      `/me/calendarView?startDateTime=${start}&endDateTime=${end}&$select=subject,start,isOnlineMeeting,onlineMeeting&$top=50`,
      token
    );
    events = cv?.value ?? [];
  } catch {
    return [];
  }

  const online = events.filter((e: any) => e?.isOnlineMeeting && e?.onlineMeeting?.joinUrl);
  const results: TranscribedMeeting[] = [];

  // Check transcripts for each (sequential to respect DB/connection limits & rate)
  for (const ev of online) {
    const joinUrl = ev.onlineMeeting.joinUrl as string;
    const meetingId = await resolveOnlineMeetingId(joinUrl, token);
    if (!meetingId) continue;
    try {
      const tr = await graphGet(`/me/onlineMeetings/${meetingId}/transcripts`, token);
      const count = (tr?.value ?? []).length;
      if (count > 0) {
        results.push({
          subject: ev.subject ?? 'Untitled Meeting',
          start: ev.start?.dateTime ?? '',
          joinUrl,
          graphMeetingId: meetingId,
          transcriptCount: count,
        });
      }
    } catch {
      // ignore meetings we cannot read transcripts for
    }
  }

  // Most recent first
  results.sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  return results;
}

export interface TranscriptTurn {
  speaker: 'HR' | 'Candidate';
  rawSpeaker: string;
  text: string;
}

// Parse a WEBVTT string into { speaker, text } cues using the <v Name>...</v> voice tags
function parseVtt(vtt: string): { speaker: string; text: string }[] {
  const cues: { speaker: string; text: string }[] = [];
  const voiceRe = /<v\s+([^>]+)>([\s\S]*?)<\/v>/g;
  let m: RegExpExecArray | null;
  while ((m = voiceRe.exec(vtt)) !== null) {
    const speaker = (m[1] || '').trim();
    const text = (m[2] || '').replace(/\s+/g, ' ').trim();
    if (text) cues.push({ speaker, text });
  }
  return cues;
}

// Distinct speakers found in a meeting's transcript (used to let HR pick the candidate)
export async function getTranscriptSpeakers(graphMeetingId: string): Promise<string[]> {
  const cues = await loadBestTranscriptCues(graphMeetingId);
  const set = new Set<string>();
  cues.forEach((c) => set.add(c.speaker));
  return Array.from(set);
}

async function loadBestTranscriptCues(graphMeetingId: string): Promise<{ speaker: string; text: string }[]> {
  const token = getTeamsAccessToken();
  if (!token) return [];

  const list = await graphGet(`/me/onlineMeetings/${graphMeetingId}/transcripts`, token);
  const transcripts = list?.value ?? [];
  if (transcripts.length === 0) return [];

  // Fetch all transcript contents, keep the one with the most cues (richest recording)
  let best: { speaker: string; text: string }[] = [];
  for (const t of transcripts) {
    try {
      const res = await fetch(
        `${GRAPH}/me/onlineMeetings/${graphMeetingId}/transcripts/${t.id}/content?$format=text/vtt`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) continue;
      const vtt = await res.text();
      const cues = parseVtt(vtt);
      if (cues.length > best.length) best = cues;
    } catch {
      // skip
    }
  }
  return best;
}

// Load transcript, coalesce consecutive same-speaker cues into turns, and label HR vs Candidate
export async function fetchMeetingTurns(
  graphMeetingId: string,
  hrSpeaker: string
): Promise<TranscriptTurn[]> {
  const cues = await loadBestTranscriptCues(graphMeetingId);
  if (cues.length === 0) return [];

  const hr = (hrSpeaker || '').trim().toLowerCase();

  // Coalesce consecutive cues from the same raw speaker into one turn
  const merged: { rawSpeaker: string; text: string }[] = [];
  for (const c of cues) {
    const last = merged[merged.length - 1];
    if (last && last.rawSpeaker === c.speaker) {
      last.text = `${last.text} ${c.text}`.trim();
    } else {
      merged.push({ rawSpeaker: c.speaker, text: c.text });
    }
  }

  return merged.map((t) => ({
    rawSpeaker: t.rawSpeaker,
    speaker: hr && t.rawSpeaker.trim().toLowerCase() === hr ? 'HR' : 'Candidate',
    text: t.text,
  }));
}
