import { NextResponse } from 'next/server';
import { verifyTokenEdge } from './lib/auth';

const protectedRoutes = [
  '/dashboard',
  '/expenses',
  '/contacts',
  '/groups',
  '/person',
  '/settlements',
];

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  console.log(`[Middleware] Checking ${pathname}`);
  const isProtectedRoute = protectedRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (isProtectedRoute) {
    // Get token from cookies
    const token = request.cookies.get('token')?.value;
    
    console.log(`[Middleware] Checking ${pathname}, token exists:`, !!token);
    
    if (!token) {
      console.log(`[Middleware] No token found, redirecting to sign-in`);
      const signInUrl = new URL('/sign-in', request.url);
      signInUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(signInUrl);
    }

    // Verify token using Edge-compatible function
    const decoded = await verifyTokenEdge(token);
    console.log(`[Middleware] Token decoded:`, decoded ? 'Valid' : 'Invalid');
    
    if (!decoded || !decoded.userId) {
      console.log(`[Middleware] Invalid token, redirecting to sign-in`);
      console.log(`[Middleware] Decoded result:`, decoded);
      const signInUrl = new URL('/sign-in', request.url);
      signInUrl.searchParams.set('redirect', pathname);
      const response = NextResponse.redirect(signInUrl);
      response.cookies.delete('token');
      return response;
    }
    
    console.log(`[Middleware] Token valid, allowing access to ${pathname}`);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};