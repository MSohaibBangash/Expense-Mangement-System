import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');

    if (!query || query.length < 2) {
      return NextResponse.json([]);
    }

    const users = await User.find({
      $and: [
        { _id: { $ne: currentUser._id } },
        {
          $or: [
            { name: { $regex: query, $options: 'i' } },
            { email: { $regex: query, $options: 'i' } },
          ],
        },
      ],
    })
      .limit(10)
      .select('name email imageUrl');

    return NextResponse.json(
      users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        imageUrl: u.imageUrl,
      }))
    );
  } catch (error) {
    console.error('Search users error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

