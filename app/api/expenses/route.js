import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import Group from '@/models/Group';
import { requireAuth } from '@/lib/auth';

// GET /api/expenses?userId=xxx (for person page)
export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (userId) {
      // Get expenses between users (similar to getExpensesBetweenUsers)
      const myExpenses = await Expense.find({
        paidByUserId: currentUser._id,
        groupId: null,
      })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('splits.userId', 'name email imageUrl')
        .sort({ date: -1 });

      const otherUserExpenses = await Expense.find({
        paidByUserId: userId,
        groupId: null,
      })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('splits.userId', 'name email imageUrl')
        .sort({ date: -1 });

      const allExpenses = [...myExpenses, ...otherUserExpenses];

      // Filter to only expenses involving both users
      const expenses = allExpenses.filter((e) => {
        const meInSplits = e.splits.some((s) => s.userId._id.toString() === currentUser._id.toString());
        const themInSplits = e.splits.some((s) => s.userId._id.toString() === userId);

        const meInvolved =
          e.paidByUserId._id.toString() === currentUser._id.toString() || meInSplits;
        const themInvolved = e.paidByUserId._id.toString() === userId || themInSplits;

        return meInvolved && themInvolved;
      });

      // Get settlements
      const Settlement = (await import('@/models/Settlement')).default;
      const settlements = await Settlement.find({
        $and: [
          { groupId: null },
          {
            $or: [
              { paidByUserId: currentUser._id, receivedByUserId: userId },
              { paidByUserId: userId, receivedByUserId: currentUser._id },
            ],
          },
        ],
      })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('receivedByUserId', 'name email imageUrl')
        .sort({ date: -1 });

      // Calculate balance
      let balance = 0;
      for (const e of expenses) {
        if (e.paidByUserId._id.toString() === currentUser._id.toString()) {
          const split = e.splits.find(
            (s) => s.userId._id.toString() === userId && !s.paid
          );
          if (split) balance += split.amount;
        } else {
          const split = e.splits.find(
            (s) => s.userId._id.toString() === currentUser._id.toString() && !s.paid
          );
          if (split) balance -= split.amount;
        }
      }

      for (const s of settlements) {
        if (s.paidByUserId._id.toString() === currentUser._id.toString()) {
          balance += s.amount;
        } else {
          balance -= s.amount;
        }
      }

      // Get other user
      const User = (await import('@/models/User')).default;
      const other = await User.findById(userId).select('name email imageUrl');

      return NextResponse.json({
        expenses: expenses.map((e) => ({
          _id: e._id.toString(),
          description: e.description,
          amount: e.amount,
          category: e.category,
          date: e.date.getTime(),
          paidByUserId: e.paidByUserId._id.toString(),
          splitType: e.splitType,
          splits: e.splits.map((s) => ({
            userId: s.userId._id.toString(),
            amount: s.amount,
            paid: s.paid,
          })),
          groupId: e.groupId,
          createdBy: e.createdBy.toString(),
        })),
        settlements: settlements.map((s) => ({
          _id: s._id.toString(),
          amount: s.amount,
          note: s.note,
          date: s.date.getTime(),
          paidByUserId: s.paidByUserId._id.toString(),
          receivedByUserId: s.receivedByUserId._id.toString(),
          groupId: s.groupId,
        })),
        otherUser: {
          id: other._id.toString(),
          name: other.name,
          email: other.email,
          imageUrl: other.imageUrl,
        },
        balance,
      });
    }

    return NextResponse.json({ expenses: [] });
  } catch (error) {
    console.error('Get expenses error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

// POST /api/expenses
export async function POST(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const body = await request.json();
    const { description, amount, category, date, paidByUserId, splitType, splits, groupId } = body;

    // Validate splits add up
    const totalSplitAmount = splits.reduce((sum, split) => sum + split.amount, 0);
    if (Math.abs(totalSplitAmount - amount) > 0.01) {
      return NextResponse.json(
        { error: 'Split amounts must add up to the total expense amount' },
        { status: 400 }
      );
    }

    // Verify group membership if groupId provided
    if (groupId) {
      const group = await Group.findById(groupId);
      if (!group) {
        return NextResponse.json(
          { error: 'Group not found' },
          { status: 404 }
        );
      }

      const isMember = group.members.some(
        (m) => m.userId.toString() === currentUser._id.toString()
      );
      if (!isMember) {
        return NextResponse.json(
          { error: 'You are not a member of this group' },
          { status: 403 }
        );
      }
    }

    const expense = await Expense.create({
      description,
      amount,
      category: category || 'Other',
      date: new Date(date),
      splitType,
      paidByUserId,
      createdBy: currentUser._id,
      groupId: groupId || null,
      splits: splits.map((split) => ({
        userId: split.userId,
        amount: split.amount,
        paid: split.paid,
      })),
    });

    return NextResponse.json(expense._id.toString());
  } catch (error) {
    console.error('Create expense error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

