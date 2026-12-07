export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const userSession = await auth();
  if (!userSession?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const session = await prisma.interviewSession.findUnique({
    where: { id },
    include: {
      transcripts: { orderBy: { segmentIndex: 'asc' } },
      evaluations: { orderBy: { segmentIndex: 'asc' } },
    },
  });

  if (!session || session.userId !== userSession.user.id) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({ session });
}
