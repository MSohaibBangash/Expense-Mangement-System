import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export function generateToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

// For API routes (Node.js runtime) - uses jsonwebtoken
export function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    console.log('[Auth] Token verified successfully, userId:', decoded.userId);
    return decoded;
  } catch (error) {
    console.error('[Auth] Token verification failed:', error.message);
    return null;
  }
}

// For Edge Runtime (middleware) - uses jose
export async function verifyTokenEdge(token) {
  try {
    const secret = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, secret);
    console.log('[Auth] Token verified successfully (Edge), userId:', payload.userId);
    return { userId: payload.userId };
  } catch (error) {
    console.error('[Auth] Token verification failed (Edge):', error.message);
    return null;
  }
}

export function getTokenFromRequest(request) {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  
  // Also check cookies
  const cookieHeader = request.headers.get('cookie');
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').reduce((acc, cookie) => {
      const [key, value] = cookie.trim().split('=');
      acc[key] = value;
      return acc;
    }, {});
    return cookies.token || cookies.authToken;
  }
  
  return null;
}

export async function requireAuth(request) {
  const token = getTokenFromRequest(request);
  
  if (!token) {
    return {
      error: NextResponse.json({ error: 'Unauthorized - No token provided' }, { status: 401 }),
      user: null,
    };
  }

  const decoded = verifyToken(token);
  
  if (!decoded || !decoded.userId) {
    return {
      error: NextResponse.json({ error: 'Unauthorized - Invalid token' }, { status: 401 }),
      user: null,
    };
  }

  // Import User model
  const User = (await import('@/models/User')).default;
  const connectDB = (await import('@/lib/mongodb')).default;
  await connectDB();

  const user = await User.findById(decoded.userId).select('-password');
  
  if (!user) {
    return {
      error: NextResponse.json({ error: 'User not found' }, { status: 404 }),
      user: null,
    };
  }

  return { error: null, user };
}

