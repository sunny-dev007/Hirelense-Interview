export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { createSession } from '@/lib/session-store';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await request.json();
    const { jobRole, techStack, difficulty, duration, meetingId, joinMeetingId, candidateName, mockMode, sourceMode, meetingGraphId, hrSpeaker } = body;

    if (!jobRole) return NextResponse.json({ error: 'Job role is required' }, { status: 400 });

    const resolvedSource = sourceMode ?? (mockMode === false ? 'graph' : 'demo');
    const isDemo = resolvedSource === 'demo';

    const dbSession = await prisma.interviewSession.create({
      data: {
        userId: session.user.id,
        jobRole,
        techStack: techStack ?? [],
        difficulty: difficulty ?? 'Mid',
        duration: duration ?? 45,
        meetingId: meetingId ?? '',
        joinMeetingId: joinMeetingId ?? '',
        candidateName: candidateName ?? 'Candidate',
        status: 'setup',
        mockMode: isDemo,
        sourceMode: resolvedSource,
        meetingGraphId: meetingGraphId ?? null,
        hrSpeaker: hrSpeaker ?? null,
      },
    });

    createSession({
      id: dbSession.id,
      userId: session.user.id,
      status: 'setup',
      config: { jobRole, techStack: techStack ?? [], difficulty: difficulty ?? 'Mid', duration: duration ?? 45 },
      meetingId: meetingId ?? '',
      joinMeetingId: joinMeetingId ?? '',
      candidateName: candidateName ?? 'Candidate',
      mockMode: isDemo,
      sourceMode: resolvedSource,
      meetingGraphId: meetingGraphId ?? undefined,
      hrSpeaker: hrSpeaker ?? undefined,
    });

    return NextResponse.json({ sessionId: dbSession.id });
  } catch (error: any) {
    console.error('Session creation error:', error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const sessions = await prisma.interviewSession.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  return NextResponse.json({ sessions });
}
