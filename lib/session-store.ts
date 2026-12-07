import type { EvaluationResult } from './ai-evaluator';

export interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: string;
  segmentIndex: number;
}

export interface InterviewConfig {
  jobRole: string;
  techStack: string[];
  difficulty: string;
  duration: number;
}

export interface LiveSession {
  id: string;
  userId: string;
  status: 'setup' | 'connecting' | 'live' | 'paused' | 'completed';
  config: InterviewConfig;
  meetingId: string;
  joinMeetingId: string;
  candidateName: string;
  sourceMode?: string; // 'demo' | 'graph' | 'workiq'
  meetingGraphId?: string;
  hrSpeaker?: string;
  graphStarted?: boolean;
  transcript: TranscriptEntry[];
  evaluations: (EvaluationResult & { hrQuestion: string; candidateResponse: string; segmentIndex: number })[];
  mockMode: boolean;
  mockInterval?: ReturnType<typeof setInterval>;
  sseClients: Set<ReadableStreamDefaultController>;
  startedAt: Date;
}

const sessions = new Map<string, LiveSession>();

export function getSession(id: string): LiveSession | undefined {
  return sessions.get(id);
}

export function createSession(data: Omit<LiveSession, 'transcript' | 'evaluations' | 'sseClients' | 'startedAt'>): LiveSession {
  const session: LiveSession = {
    ...data,
    transcript: [],
    evaluations: [],
    sseClients: new Set(),
    startedAt: new Date(),
  };
  sessions.set(data.id, session);
  return session;
}

export function broadcastToSession(sessionId: string, event: string, data: any) {
  const session = sessions.get(sessionId);
  if (!session) return;
  const payload = `data: ${JSON.stringify({ event, data })}\n\n`;
  const encoder = new TextEncoder();
  const deadClients: ReadableStreamDefaultController[] = [];
  session.sseClients.forEach((controller: ReadableStreamDefaultController) => {
    try {
      controller.enqueue(encoder.encode(payload));
    } catch {
      deadClients.push(controller);
    }
  });
  deadClients.forEach((c: ReadableStreamDefaultController) => session.sseClients.delete(c));
}

export function deleteSession(id: string) {
  const session = sessions.get(id);
  if (session?.mockInterval) clearInterval(session.mockInterval);
  sessions.delete(id);
}

export function getAllSessions(): LiveSession[] {
  return Array.from(sessions.values());
}
