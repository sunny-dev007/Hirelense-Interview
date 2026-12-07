export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getSession, deleteSession } from '@/lib/session-store';
import { prisma } from '@/lib/prisma';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const userSession = await auth();
  if (!userSession?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const liveSession = getSession(id);
  if (liveSession) {
    if (liveSession.mockInterval) clearInterval(liveSession.mockInterval);
    liveSession.status = 'completed';
    liveSession.sseClients.forEach((c: ReadableStreamDefaultController) => { try { c.close(); } catch {} });
  }

  const dbSession = await prisma.interviewSession.findUnique({ where: { id } });
  if (!dbSession || dbSession.userId !== userSession.user.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const evals = await prisma.evaluation.findMany({ where: { sessionId: id } });
  const avgScore = evals.length > 0
    ? evals.reduce((a: number, e: any) => a + (e?.overallScore ?? 0), 0) / evals.length
    : 0;
  const lastRec = evals.length > 0 ? evals[evals.length - 1]?.recommendation ?? 'pending' : 'pending';

  await prisma.interviewSession.update({
    where: { id },
    data: { status: 'completed', completedAt: new Date(), overallScore: avgScore, recommendation: lastRec },
  });

  deleteSession(id);

  return NextResponse.json({ message: 'Session stopped', overallScore: avgScore, recommendation: lastRec });
}
