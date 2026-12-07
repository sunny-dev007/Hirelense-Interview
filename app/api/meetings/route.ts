export const dynamic = 'force-dynamic';
import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTeamsAccessToken } from '@/lib/teams-token';

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const token = getTeamsAccessToken();
  if (!token) {
    return NextResponse.json({ meetings: [], mockMode: true, message: 'Teams token not configured — using demo mode' });
  }

  try {
    const now = new Date();
    const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const url = `https://graph.microsoft.com/v1.0/me/calendarView?startdatetime=${now.toISOString()}&enddatetime=${end.toISOString()}&$filter=isOnlineMeeting eq true&$select=id,subject,start,end,organizer,attendees,onlineMeeting,isOnlineMeeting&$top=20`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      const errText = await res.text();
      console.error('Graph API error:', res.status, errText);
      return NextResponse.json({ meetings: [], mockMode: true, message: `Teams API returned ${res.status} — using demo mode` });
    }
    const data = await res.json();
    const meetings = (data?.value ?? []).map((m: any) => ({
      id: m?.id ?? '',
      subject: m?.subject ?? 'Untitled Meeting',
      start: m?.start?.dateTime ?? '',
      end: m?.end?.dateTime ?? '',
      organizer: m?.organizer?.emailAddress?.name ?? '',
      attendees: (m?.attendees ?? []).map((a: any) => ({
        name: a?.emailAddress?.name ?? '',
        email: a?.emailAddress?.address ?? '',
      })),
      joinUrl: m?.onlineMeeting?.joinUrl ?? '',
      joinMeetingId: m?.onlineMeeting?.joinMeetingIdSettings?.joinMeetingId ?? '',
      passcode: m?.onlineMeeting?.joinMeetingIdSettings?.passcode ?? '',
    }));
    return NextResponse.json({ meetings, mockMode: false });
  } catch (error: any) {
    console.error('Meetings fetch error:', error);
    return NextResponse.json({ meetings: [], mockMode: true, message: 'Failed to fetch meetings — using demo mode' });
  }
}
