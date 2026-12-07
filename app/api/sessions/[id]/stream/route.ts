export const dynamic = 'force-dynamic';
import { auth } from '@/auth';
import { getSession, createSession, broadcastToSession } from '@/lib/session-store';
import { getNextMockSegment, resetMockInterview } from '@/lib/mock-transcript';
import { evaluateResponse } from '@/lib/ai-evaluator';
import { fetchMeetingTurns } from '@/lib/graph-transcript';
import { initWorkIQSession, fetchLiveTurns, isWorkIQConnected } from '@/lib/workiq-client';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const userSession = await auth();
  if (!userSession?.user?.id) {
    return new Response('Unauthorized', { status: 401 });
  }

  let liveSession = getSession(id);
  if (!liveSession) {
    const dbSession = await prisma.interviewSession.findUnique({ where: { id } });
    if (!dbSession || dbSession.userId !== userSession.user.id) {
      return new Response('Session not found', { status: 404 });
    }
    liveSession = createSession({
      id: dbSession.id,
      userId: dbSession.userId,
      status: 'setup',
      config: {
        jobRole: dbSession.jobRole,
        techStack: dbSession.techStack,
        difficulty: dbSession.difficulty,
        duration: dbSession.duration,
      },
      meetingId: dbSession.meetingId ?? '',
      joinMeetingId: dbSession.joinMeetingId ?? '',
      candidateName: dbSession.candidateName ?? 'Candidate',
      mockMode: dbSession.mockMode,
      sourceMode: dbSession.sourceMode ?? (dbSession.mockMode ? 'demo' : 'graph'),
      meetingGraphId: dbSession.meetingGraphId ?? undefined,
      hrSpeaker: dbSession.hrSpeaker ?? undefined,
    });
  }

  const stream = new ReadableStream({
    start(controller) {
      liveSession!.sseClients.add(controller);

      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ event: 'connected', data: { sessionId: id, mockMode: liveSession!.mockMode, sourceMode: liveSession!.sourceMode ?? (liveSession!.mockMode ? 'demo' : 'graph') } })}\n\n`));

      const srcMode = liveSession!.sourceMode ?? (liveSession!.mockMode ? 'demo' : 'graph');

      if (liveSession!.status === 'setup' || liveSession!.status === 'connecting') {
        liveSession!.status = 'live';
        prisma.interviewSession.update({ where: { id }, data: { status: 'live' } }).catch(console.error);

        if (srcMode === 'demo') {
          startMockStream(id);
        } else if (srcMode === 'graph') {
          startGraphReplayStream(id);
        } else if (srcMode === 'workiq') {
          startWorkIQLiveStream(id);
        }
      }

      // Send existing transcript and evaluations
      liveSession!.transcript.forEach((t: any) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify({ event: 'transcript_segment', data: t })}\n\n`)); } catch {}
      });
      liveSession!.evaluations.forEach((e: any) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify({ event: 'evaluation_result', data: e })}\n\n`)); } catch {}
      });

      // Keep alive
      const keepAlive = setInterval(() => {
        try { controller.enqueue(encoder.encode(': keepalive\n\n')); } catch { clearInterval(keepAlive); }
      }, 15000);

      request.signal.addEventListener('abort', () => {
        clearInterval(keepAlive);
        liveSession?.sseClients.delete(controller);
        try { controller.close(); } catch {}
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

async function startMockStream(sessionId: string) {
  const session = getSession(sessionId);
  if (!session) return;

  resetMockInterview();
  let segIndex = 0;
  let lastHRQuestion = '';

  broadcastToSession(sessionId, 'session_status', { status: 'live', mockMode: true });

  const interval = setInterval(async () => {
    const seg = getNextMockSegment();
    if (!seg) {
      clearInterval(interval);
      session.status = 'completed';
      broadcastToSession(sessionId, 'session_status', { status: 'completed' });
      prisma.interviewSession.update({ where: { id: sessionId }, data: { status: 'completed', completedAt: new Date() } }).catch(console.error);
      return;
    }

    const entry = {
      speaker: seg.speaker,
      text: seg.text,
      timestamp: new Date().toISOString(),
      segmentIndex: segIndex,
    };
    session.transcript.push(entry);
    broadcastToSession(sessionId, 'transcript_segment', entry);

    // Save to DB
    prisma.transcriptSegment.create({
      data: { sessionId, speaker: seg.speaker, text: seg.text, segmentIndex: segIndex },
    }).catch(console.error);

    if (seg.speaker === 'HR') {
      lastHRQuestion = seg.text;
    } else if (seg.speaker === 'Candidate' && lastHRQuestion) {
      // Evaluate candidate response
      try {
        const history = session.evaluations.map((e: any) => ({
          hrQuestion: e.hrQuestion,
          candidateResponse: e.candidateResponse,
          score: e.overallScore,
        }));

        const evaluation = await evaluateResponse(
          session.config.jobRole,
          session.config.techStack,
          session.config.difficulty,
          history,
          lastHRQuestion,
          seg.text
        );

        const evalEntry = { ...evaluation, hrQuestion: lastHRQuestion, candidateResponse: seg.text, segmentIndex: segIndex };
        session.evaluations.push(evalEntry);
        broadcastToSession(sessionId, 'evaluation_result', evalEntry);

        // Save evaluation to DB
        prisma.evaluation.create({
          data: {
            sessionId,
            hrQuestion: lastHRQuestion,
            candidateResponse: seg.text,
            technicalScore: evaluation.technicalScore,
            clarityScore: evaluation.clarityScore,
            depthScore: evaluation.depthScore,
            problemSolvingScore: evaluation.problemSolvingScore,
            overallScore: evaluation.overallScore,
            summary: evaluation.summary,
            strengths: evaluation.strengths,
            gaps: evaluation.gaps,
            recommendation: evaluation.recommendation,
            suggestedQuestions: evaluation.suggestedQuestions as any,
            segmentIndex: segIndex,
          },
        }).catch(console.error);

        // Update overall score
        const avgScore = session.evaluations.reduce((a: number, e: any) => a + (e?.overallScore ?? 0), 0) / session.evaluations.length;
        prisma.interviewSession.update({
          where: { id: sessionId },
          data: { overallScore: avgScore, recommendation: evaluation.recommendation },
        }).catch(console.error);
      } catch (error) {
        console.error('Evaluation error:', error);
        broadcastToSession(sessionId, 'error', { message: 'AI evaluation failed for this segment' });
      }
    }

    segIndex++;
  }, 10000); // Every 10 seconds

  session.mockInterval = interval;
}

async function startGraphReplayStream(sessionId: string) {
  const session = getSession(sessionId);
  if (!session) return;
  if (session.graphStarted) return;
  session.graphStarted = true;

  broadcastToSession(sessionId, 'session_status', { status: 'connecting', sourceMode: 'graph' });

  let turns: { speaker: 'HR' | 'Candidate'; rawSpeaker: string; text: string }[] = [];
  try {
    turns = await fetchMeetingTurns(session.meetingGraphId ?? '', session.hrSpeaker ?? '');
  } catch (error) {
    console.error('Graph transcript fetch error:', error);
  }

  if (!turns || turns.length === 0) {
    broadcastToSession(sessionId, 'error', {
      message:
        'No transcript content was found for this meeting. Make sure the meeting was recorded/transcribed in Teams.',
    });
    session.status = 'completed';
    broadcastToSession(sessionId, 'session_status', { status: 'completed' });
    prisma.interviewSession
      .update({ where: { id: sessionId }, data: { status: 'completed', completedAt: new Date() } })
      .catch(console.error);
    return;
  }

  broadcastToSession(sessionId, 'session_status', { status: 'live', sourceMode: 'graph' });

  let idx = 0;
  let segIndex = 0;
  let lastHRQuestion = '';

  const interval = setInterval(async () => {
    if (idx >= turns.length) {
      clearInterval(interval);
      session.status = 'completed';
      broadcastToSession(sessionId, 'session_status', { status: 'completed' });
      prisma.interviewSession
        .update({ where: { id: sessionId }, data: { status: 'completed', completedAt: new Date() } })
        .catch(console.error);
      return;
    }

    const turn = turns[idx];
    idx++;

    const entry = {
      speaker: turn.speaker,
      text: turn.text,
      timestamp: new Date().toISOString(),
      segmentIndex: segIndex,
    };
    session.transcript.push(entry);
    broadcastToSession(sessionId, 'transcript_segment', entry);

    prisma.transcriptSegment
      .create({ data: { sessionId, speaker: turn.speaker, text: turn.text, segmentIndex: segIndex } })
      .catch(console.error);

    if (turn.speaker === 'HR') {
      lastHRQuestion = turn.text;
    } else if (turn.speaker === 'Candidate' && turn.text.trim().length >= 12) {
      try {
        const history = session.evaluations.map((e: any) => ({
          hrQuestion: e.hrQuestion,
          candidateResponse: e.candidateResponse,
          score: e.overallScore,
        }));

        const evaluation = await evaluateResponse(
          session.config.jobRole,
          session.config.techStack,
          session.config.difficulty,
          history,
          lastHRQuestion || '(opening / general response)',
          turn.text
        );

        const evalEntry = { ...evaluation, hrQuestion: lastHRQuestion, candidateResponse: turn.text, segmentIndex: segIndex };
        session.evaluations.push(evalEntry);
        broadcastToSession(sessionId, 'evaluation_result', evalEntry);

        prisma.evaluation
          .create({
            data: {
              sessionId,
              hrQuestion: lastHRQuestion || '(opening / general response)',
              candidateResponse: turn.text,
              technicalScore: evaluation.technicalScore,
              clarityScore: evaluation.clarityScore,
              depthScore: evaluation.depthScore,
              problemSolvingScore: evaluation.problemSolvingScore,
              overallScore: evaluation.overallScore,
              summary: evaluation.summary,
              strengths: evaluation.strengths,
              gaps: evaluation.gaps,
              recommendation: evaluation.recommendation,
              suggestedQuestions: evaluation.suggestedQuestions as any,
              segmentIndex: segIndex,
            },
          })
          .catch(console.error);

        const avgScore =
          session.evaluations.reduce((a: number, e: any) => a + (e?.overallScore ?? 0), 0) / session.evaluations.length;
        prisma.interviewSession
          .update({ where: { id: sessionId }, data: { overallScore: avgScore, recommendation: evaluation.recommendation } })
          .catch(console.error);
      } catch (error) {
        console.error('Evaluation error:', error);
        broadcastToSession(sessionId, 'error', { message: 'AI evaluation failed for this segment' });
      }
    }

    segIndex++;
  }, 4500);

  session.mockInterval = interval;
}

// ---------------------------------------------------------------------------
// Work IQ live mode (separate from demo + graph replay). Requires the HR user
// to have a Microsoft 365 Copilot license and the Work IQ connector signed in.
// ---------------------------------------------------------------------------
async function startWorkIQLiveStream(sessionId: string) {
  const session = getSession(sessionId);
  if (!session) return;
  if ((session as any).workiqStarted) return;
  (session as any).workiqStarted = true;

  const finish = (message?: string) => {
    if (message) broadcastToSession(sessionId, 'error', { message });
    session.status = 'completed';
    broadcastToSession(sessionId, 'session_status', { status: 'completed' });
    prisma.interviewSession
      .update({ where: { id: sessionId }, data: { status: 'completed', completedAt: new Date() } })
      .catch(console.error);
  };

  broadcastToSession(sessionId, 'session_status', { status: 'connecting', sourceMode: 'workiq' });

  if (!isWorkIQConnected()) {
    finish('Work IQ is not connected. Connect the Hirelense Work IQ connector (requires a Microsoft 365 Copilot license).');
    return;
  }

  const wiq = await initWorkIQSession();
  if (!wiq) {
    finish('Could not start a Work IQ session. Check the Copilot license and connector sign-in.');
    return;
  }

  broadcastToSession(sessionId, 'session_status', { status: 'live', sourceMode: 'workiq' });

  const seen = new Set<string>();
  let segIndex = 0;
  let lastHRQuestion = '';
  let emptyPolls = 0;
  let busy = false;

  const interval = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const turns = await fetchLiveTurns(wiq, session.meetingGraphId ?? session.meetingId ?? '', session.hrSpeaker ?? '', seen);
      if (!turns.length) {
        emptyPolls++;
        if (emptyPolls >= 48) {
          clearInterval(interval);
          finish();
        }
        return;
      }
      emptyPolls = 0;

      for (const turn of turns) {
        const entry = { speaker: turn.speaker, text: turn.text, timestamp: new Date().toISOString(), segmentIndex: segIndex };
        session.transcript.push(entry);
        broadcastToSession(sessionId, 'transcript_segment', entry);
        prisma.transcriptSegment
          .create({ data: { sessionId, speaker: turn.speaker, text: turn.text, segmentIndex: segIndex } })
          .catch(console.error);

        if (turn.speaker === 'HR') {
          lastHRQuestion = turn.text;
        } else if (turn.text.trim().length >= 12) {
          try {
            const history = session.evaluations.map((e: any) => ({
              hrQuestion: e.hrQuestion,
              candidateResponse: e.candidateResponse,
              score: e.overallScore,
            }));
            const evaluation = await evaluateResponse(
              session.config.jobRole,
              session.config.techStack,
              session.config.difficulty,
              history,
              lastHRQuestion || '(opening / general response)',
              turn.text
            );
            const evalEntry = { ...evaluation, hrQuestion: lastHRQuestion, candidateResponse: turn.text, segmentIndex: segIndex };
            session.evaluations.push(evalEntry);
            broadcastToSession(sessionId, 'evaluation_result', evalEntry);
            prisma.evaluation
              .create({
                data: {
                  sessionId,
                  hrQuestion: lastHRQuestion || '(opening / general response)',
                  candidateResponse: turn.text,
                  technicalScore: evaluation.technicalScore,
                  clarityScore: evaluation.clarityScore,
                  depthScore: evaluation.depthScore,
                  problemSolvingScore: evaluation.problemSolvingScore,
                  overallScore: evaluation.overallScore,
                  summary: evaluation.summary,
                  strengths: evaluation.strengths,
                  gaps: evaluation.gaps,
                  recommendation: evaluation.recommendation,
                  suggestedQuestions: evaluation.suggestedQuestions as any,
                  segmentIndex: segIndex,
                },
              })
              .catch(console.error);
            const avgScore =
              session.evaluations.reduce((a: number, e: any) => a + (e?.overallScore ?? 0), 0) / session.evaluations.length;
            prisma.interviewSession
              .update({ where: { id: sessionId }, data: { overallScore: avgScore, recommendation: evaluation.recommendation } })
              .catch(console.error);
          } catch (error) {
            console.error('Work IQ evaluation error:', error);
            broadcastToSession(sessionId, 'error', { message: 'AI evaluation failed for this segment' });
          }
        }
        segIndex++;
      }
    } finally {
      busy = false;
    }
  }, 5000);

  session.mockInterval = interval;
}
