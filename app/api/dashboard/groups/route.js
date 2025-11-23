import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Group from '@/models/Group';
import Expense from '@/models/Expense';
import Settlement from '@/models/Settlement';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const allGroups = await Group.find({
      'members.userId': currentUser._id,
    });

    const enhancedGroups = await Promise.all(
      allGroups.map(async (group) => {
        const expenses = await Expense.find({ groupId: group._id });

        let balance = 0;

        expenses.forEach((expense) => {
          if (expense.paidByUserId.toString() === currentUser._id.toString()) {
            expense.splits.forEach((split) => {
              if (
                split.userId.toString() !== currentUser._id.toString() &&
                !split.paid
              ) {
                balance += split.amount;
              }
            });
          } else {
            const userSplit = expense.splits.find(
              (split) => split.userId.toString() === currentUser._id.toString()
            );
            if (userSplit && !userSplit.paid) {
              balance -= userSplit.amount;
            }
          }
        });

        const settlements = await Settlement.find({
          groupId: group._id,
          $or: [
            { paidByUserId: currentUser._id },
            { receivedByUserId: currentUser._id },
          ],
        });

        settlements.forEach((settlement) => {
          if (settlement.paidByUserId.toString() === currentUser._id.toString()) {
            balance += settlement.amount;
          } else {
            balance -= settlement.amount;
          }
        });

        return {
          ...group.toObject(),
          id: group._id.toString(),
          balance,
        };
      })
    );

    return NextResponse.json(enhancedGroups);
  } catch (error) {
    console.error('Get groups error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

