export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { listTranscribedMeetings, getMyDisplayName } from '@/lib/graph-transcript';
import { getTeamsAccessToken } from '@/lib/teams-token';

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const token = getTeamsAccessToken();
  if (!token) {
    return NextResponse.json({ meetings: [], myName: '', connected: false });
  }

  try {
    const [meetings, myName] = await Promise.all([listTranscribedMeetings(), getMyDisplayName()]);
    return NextResponse.json({ meetings, myName, connected: true });
  } catch (error: any) {
    console.error('Transcribed meetings error:', error);
    return NextResponse.json({ meetings: [], myName: '', connected: true, error: 'Failed to load transcribed meetings' });
  }
}
