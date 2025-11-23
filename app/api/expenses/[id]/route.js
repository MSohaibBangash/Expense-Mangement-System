import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import Settlement from '@/models/Settlement';
import { requireAuth } from '@/lib/auth';

// DELETE /api/expenses/[id]
export async function DELETE(request, { params }) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const expense = await Expense.findById(params.id);
    if (!expense) {
      return NextResponse.json(
        { error: 'Expense not found' },
        { status: 404 }
      );
    }

    if (
      expense.createdBy.toString() !== currentUser._id.toString() &&
      expense.paidByUserId.toString() !== currentUser._id.toString()
    ) {
      return NextResponse.json(
        { error: "You don't have permission to delete this expense" },
        { status: 403 }
      );
    }

    // Update related settlements
    const relatedSettlements = await Settlement.find({
      relatedExpenseIds: params.id,
    });

    for (const settlement of relatedSettlements) {
      const updatedRelatedExpenseIds = settlement.relatedExpenseIds.filter(
        (id) => id.toString() !== params.id
      );

      if (updatedRelatedExpenseIds.length === 0) {
        await Settlement.findByIdAndDelete(settlement._id);
      } else {
        await Settlement.findByIdAndUpdate(settlement._id, {
          relatedExpenseIds: updatedRelatedExpenseIds,
        });
      }
    }

    await Expense.findByIdAndDelete(params.id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete expense error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

