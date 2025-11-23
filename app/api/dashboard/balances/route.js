import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import Settlement from '@/models/Settlement';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    // Get 1-to-1 expenses
    const expenses = await Expense.find({
      groupId: null,
      $or: [
        { paidByUserId: currentUser._id },
        { 'splits.userId': currentUser._id },
      ],
    })
      .populate('paidByUserId', 'name email imageUrl')
      .populate('splits.userId', 'name email imageUrl');

    let youOwe = 0;
    let youAreOwed = 0;
    const balanceByUser = {};

    for (const e of expenses) {
      const isPayer = e.paidByUserId._id.toString() === currentUser._id.toString();
      const mySplit = e.splits.find(
        (s) => s.userId._id.toString() === currentUser._id.toString()
      );

      if (isPayer) {
        for (const s of e.splits) {
          if (s.userId._id.toString() === currentUser._id.toString() || s.paid)
            continue;
          youAreOwed += s.amount;
          const userId = s.userId._id.toString();
          if (!balanceByUser[userId]) balanceByUser[userId] = { owed: 0, owing: 0 };
          balanceByUser[userId].owed += s.amount;
        }
      } else if (mySplit && !mySplit.paid) {
        youOwe += mySplit.amount;
        const userId = e.paidByUserId._id.toString();
        if (!balanceByUser[userId]) balanceByUser[userId] = { owed: 0, owing: 0 };
        balanceByUser[userId].owing += mySplit.amount;
      }
    }

    // Get 1-to-1 settlements
    const settlements = await Settlement.find({
      groupId: null,
      $or: [
        { paidByUserId: currentUser._id },
        { receivedByUserId: currentUser._id },
      ],
    });

    for (const s of settlements) {
      if (s.paidByUserId.toString() === currentUser._id.toString()) {
        youOwe -= s.amount;
        const userId = s.receivedByUserId.toString();
        if (!balanceByUser[userId]) balanceByUser[userId] = { owed: 0, owing: 0 };
        balanceByUser[userId].owing -= s.amount;
      } else {
        youAreOwed -= s.amount;
        const userId = s.paidByUserId.toString();
        if (!balanceByUser[userId]) balanceByUser[userId] = { owed: 0, owing: 0 };
        balanceByUser[userId].owed -= s.amount;
      }
    }

    // Build lists
    const youOweList = [];
    const youAreOwedByList = [];
    const User = (await import('@/models/User')).default;

    for (const [uid, { owed, owing }] of Object.entries(balanceByUser)) {
      const net = owed - owing;
      if (net === 0) continue;
      const counterpart = await User.findById(uid).select('name email imageUrl');
      const base = {
        userId: uid,
        name: counterpart?.name ?? 'Unknown',
        imageUrl: counterpart?.imageUrl,
        amount: Math.abs(net),
      };
      net > 0 ? youAreOwedByList.push(base) : youOweList.push(base);
    }

    youOweList.sort((a, b) => b.amount - a.amount);
    youAreOwedByList.sort((a, b) => b.amount - a.amount);

    return NextResponse.json({
      youOwe,
      youAreOwed,
      totalBalance: youAreOwed - youOwe,
      oweDetails: { youOwe: youOweList, youAreOwedBy: youAreOwedByList },
    });
  } catch (error) {
    console.error('Get balances error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

