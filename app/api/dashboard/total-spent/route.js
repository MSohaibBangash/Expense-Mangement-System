import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);

    const expenses = await Expense.find({
      date: { $gte: startOfYear },
      $or: [
        { paidByUserId: currentUser._id },
        { 'splits.userId': currentUser._id },
      ],
    });

    let totalSpent = 0;

    expenses.forEach((expense) => {
      const userSplit = expense.splits.find(
        (split) => split.userId.toString() === currentUser._id.toString()
      );
      if (userSplit) {
        totalSpent += userSplit.amount;
      }
    });

    return NextResponse.json(totalSpent);
  } catch (error) {
    console.error('Get total spent error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

