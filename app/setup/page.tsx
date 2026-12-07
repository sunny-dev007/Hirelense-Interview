import { auth } from '@/auth';
import { redirect } from 'next/navigation';
import { SetupClient } from './_components/setup-client';

export default async function SetupPage() {
  const session = await auth();
  if (!session?.user) redirect('/login');
  return <SetupClient userName={session.user.name ?? 'HR Team'} />;
}
