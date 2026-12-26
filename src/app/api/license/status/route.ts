import { NextRequest, NextResponse } from 'next/server';
import { validateAppLicense } from '@/lib/pentaforgeLicense';

export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get('refresh') === '1';
  const license = await validateAppLicense({ force });
  return NextResponse.json(license, { headers: { 'Cache-Control': 'no-store' } });
}
