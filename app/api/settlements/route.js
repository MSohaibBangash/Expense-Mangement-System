import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Settlement from '@/models/Settlement';
import Group from '@/models/Group';
import { requireAuth } from '@/lib/auth';

// POST /api/settlements
export async function POST(request) {
  try {
    const { error, user: caller } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { amount, note, paidByUserId, receivedByUserId, groupId, relatedExpenseIds } =
      await request.json();

    // Validation
    if (amount <= 0) {
      return NextResponse.json(
        { error: 'Amount must be positive' },
        { status: 400 }
      );
    }

    if (paidByUserId === receivedByUserId) {
      return NextResponse.json(
        { error: 'Payer and receiver cannot be the same user' },
        { status: 400 }
      );
    }

    if (
      caller._id.toString() !== paidByUserId &&
      caller._id.toString() !== receivedByUserId
    ) {
      return NextResponse.json(
        { error: 'You must be either the payer or the receiver' },
        { status: 403 }
      );
    }

    // Group check
    if (groupId) {
      const group = await Group.findById(groupId);
      if (!group) {
        return NextResponse.json(
          { error: 'Group not found' },
          { status: 404 }
        );
      }

      const isMember = (uid) =>
        group.members.some((m) => m.userId.toString() === uid);
      if (!isMember(paidByUserId) || !isMember(receivedByUserId)) {
        return NextResponse.json(
          { error: 'Both parties must be members of the group' },
          { status: 400 }
        );
      }
    }

    const settlement = await Settlement.create({
      amount,
      note: note || null,
      date: new Date(),
      paidByUserId,
      receivedByUserId,
      groupId: groupId || null,
      relatedExpenseIds: relatedExpenseIds || [],
      createdBy: caller._id,
    });

    return NextResponse.json(settlement._id.toString());
  } catch (error) {
    console.error('Create settlement error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

