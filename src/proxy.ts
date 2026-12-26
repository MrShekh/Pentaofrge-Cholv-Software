import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { validateAppLicense } from '@/lib/pentaforgeLicense';

const PUBLIC_PATHS = ['/login', '/forgot-password', '/reset-password', '/api/auth', '/api/license/status', '/suspended'];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow static files, Next internals, and public auth/license paths
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.startsWith('/public')
  ) {
    return NextResponse.next();
  }

  if (pathname === '/suspended') {
    const license = await validateAppLicense();
    if (license.valid) {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Check for session cookie
  const sessionToken = req.cookies.get('chool_session_token')?.value;

  if (!sessionToken) {
    // If it's an API route, return 401 JSON
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // For page routes, redirect directly to /login
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  // Enforce PentaForge license status on authenticated routes
  const license = await validateAppLicense();
  if (!license.valid) {
    if (pathname.startsWith('/api')) {
      return NextResponse.json(
        {
          error: 'Service temporarily paused due to pending annual maintenance.',
          code: 'LICENSE_SUSPENDED',
          status: license.status,
        },
        { status: 402 }
      );
    }
    return NextResponse.redirect(new URL('/suspended', req.url));
  }

  return NextResponse.next();
}

export const config = {
  // PWA files (manifest, service worker, icons) must be publicly reachable without a
  // session cookie, otherwise Chrome gets redirected to /login and refuses to offer "Install app".
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|favicon-16x16.png|favicon-32x32.png|manifest.webmanifest|sw.js|icon-192.png|icon-512.png|icon-maskable-512.png|apple-touch-icon.png|logo.jpg).*)',
  ],
};
