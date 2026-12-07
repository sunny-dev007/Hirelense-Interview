import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { ReportClient } from './_components/report-client';

export default async function ReportPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const session = await auth();
  if (!session?.user) redirect('/login');
  const { sessionId } = await params;
  return <ReportClient sessionId={sessionId} />;
}
