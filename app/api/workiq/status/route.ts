export const dynamic = 'force-dynamic';
import { auth } from '@/auth';
import { isWorkIQConnected } from '@/lib/workiq-client';

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ connected: false }, { status: 401 });
  }
  return Response.json({ connected: isWorkIQConnected() });
}
