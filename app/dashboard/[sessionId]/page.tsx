import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { DashboardClient } from './_components/dashboard-client';

export default async function DashboardPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const { sessionId } = await params;
  return <DashboardClient sessionId={sessionId} />;
}
