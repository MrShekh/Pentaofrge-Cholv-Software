import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { validateAppLicense } from '@/lib/pentaforgeLicense';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ user: null, license: null });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      email: true,
      name: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    return NextResponse.json({ user: null, license: null });
  }

  const license = await validateAppLicense();
  return NextResponse.json({ user, license });
}
