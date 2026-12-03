import { redirect } from 'next/navigation';
import { AuthFormClient } from '@/components/AuthFormClient';
import { getSessionUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) {
    redirect('/');
  }

  return <AuthFormClient mode="signup" />;
}
