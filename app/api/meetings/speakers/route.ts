export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTranscriptSpeakers } from '@/lib/graph-transcript';

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const meetingId = searchParams.get('meetingId');
  if (!meetingId) return NextResponse.json({ error: 'meetingId required' }, { status: 400 });

  try {
    const speakers = await getTranscriptSpeakers(meetingId);
    return NextResponse.json({ speakers });
  } catch (error: any) {
    console.error('Speakers error:', error);
    return NextResponse.json({ speakers: [], error: 'Failed to load speakers' });
  }
}
