import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { error, user } = await requireAuth(request);
  
  if (error) {
    return error;
  }

  const response = NextResponse.json({
    _id: user._id.toString(),
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    imageUrl: user.imageUrl,
  });

  // Add cache headers to prevent unnecessary re-fetches
  response.headers.set('Cache-Control', 'private, max-age=60, stale-while-revalidate=300');

  return response;
}

