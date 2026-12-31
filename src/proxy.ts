import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifyToken } from '@/lib/jwt';

const TENANT_REWRITABLE_PREFIXES = [
  '/login',
  '/psb',
  '/portal-ortu',
  '/portal-guru',
  '/portal-privat',
  '/akses-absen',
  '/pindai-qr',
  '/pindai-wajah',
  '/absensi/manual',
];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // Deteksi rute multi-tenant publik: /l/<slug>/...
  const tenantMatch = path.match(/^\/l\/([^/]+)(\/.*)?$/);
  const tenantSlug = tenantMatch ? tenantMatch[1] : null;
  const tenantSubPath = tenantMatch ? tenantMatch[2] || '/' : null;

  // Public paths that do not require admin authentication
  const isPublicPath =
    path === '/' ||
    path === '/login' ||
    path.startsWith('/psb') ||
    path.startsWith('/api/') ||
    path === '/akses-absen' ||
    path.startsWith('/uploads/') ||
    path.startsWith('/izin') ||
    path.startsWith('/portal-guru') ||
    path.startsWith('/portal-ortu') ||
    path.startsWith('/portal-privat') ||
    path.startsWith('/l/') ||
    path.startsWith('/akses-khusus/');

  const effectivePath = tenantSubPath || path;
  const isScannerPath =
    effectivePath === '/pindai-wajah' ||
    effectivePath === '/pindai-qr' ||
    effectivePath === '/absensi/manual';

  // Check if session token exists (Dashboard access - full DB check runs in Server Component pages/layouts)
  const token =
    request.cookies.get('better-auth.session_token')?.value ||
    request.cookies.get('__Secure-better-auth.session_token')?.value;

  // Verify signed Kiosk JWT cookie
  const kioskToken = request.cookies.get('rq_absen_access')?.value;
  const kioskPayload = kioskToken ? await verifyToken(kioskToken) : null;
  const kioskAccess = Boolean(kioskPayload && kioskPayload.type === 'kiosk_access');

  // Rule 1: If trying to access Scanner Path
  if (isScannerPath) {
    if (!kioskAccess && !token) {
      const target = tenantSlug ? `/l/${tenantSlug}/akses-absen` : '/akses-absen';
      return NextResponse.redirect(new URL(target, request.url));
    }
  }

  // Rewrite rute /l/<slug>/<subpath> ke route aplikasi yang ada sambil menyisipkan x-tenant-slug
  if (tenantSlug && tenantSubPath && tenantSubPath !== '/') {
    const shouldRewrite = TENANT_REWRITABLE_PREFIXES.some(
      (prefix) => tenantSubPath === prefix || tenantSubPath.startsWith(`${prefix}/`)
    );
    if (shouldRewrite) {
      const requestHeaders = new Headers(request.headers);
      requestHeaders.set('x-tenant-slug', tenantSlug);
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = tenantSubPath;
      return NextResponse.rewrite(rewriteUrl, {
        request: { headers: requestHeaders },
      });
    }
  }

  // Rule 2: If trying to access Protected Dashboard Path
  if (!isPublicPath && !token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Sisipkan x-tenant-slug untuk rute landing /l/<slug>
  if (tenantSlug) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-tenant-slug', tenantSlug);
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
