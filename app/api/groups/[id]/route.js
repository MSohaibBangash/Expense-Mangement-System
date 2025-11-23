import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Group from '@/models/Group';
import Expense from '@/models/Expense';
import Settlement from '@/models/Settlement';
import { requireAuth } from '@/lib/auth';

// GET /api/groups/[id]/expenses
export async function GET(request, { params }) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const group = await Group.findById(params.id);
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

    const expenses = await Expense.find({ groupId: params.id })
      .populate('paidByUserId', 'name email imageUrl')
      .populate('splits.userId', 'name email imageUrl')
      .sort({ date: -1 });

    const settlements = await Settlement.find({ groupId: params.id })
      .populate('paidByUserId', 'name email imageUrl')
      .populate('receivedByUserId', 'name email imageUrl')
      .sort({ date: -1 });

    // Get member details
    const User = (await import('@/models/User')).default;
    const memberDetails = await Promise.all(
      group.members.map(async (m) => {
        const u = await User.findById(m.userId).select('name email imageUrl');
        return {
          id: u._id.toString(),
          name: u.name,
          imageUrl: u.imageUrl,
          role: m.role,
        };
      })
    );

    const ids = memberDetails.map((m) => m.id);

    // Calculate balances
    const totals = Object.fromEntries(ids.map((id) => [id, 0]));
    const ledger = {};
    ids.forEach((a) => {
      ledger[a] = {};
      ids.forEach((b) => {
        if (a !== b) ledger[a][b] = 0;
      });
    });

    // Apply expenses
    for (const exp of expenses) {
      const payer = exp.paidByUserId._id.toString();
      for (const split of exp.splits) {
        if (split.userId._id.toString() === payer || split.paid) continue;
        const debtor = split.userId._id.toString();
        const amt = split.amount;

        totals[payer] += amt;
        totals[debtor] -= amt;
        ledger[debtor][payer] += amt;
      }
    }

    // Apply settlements
    for (const s of settlements) {
      totals[s.paidByUserId._id.toString()] += s.amount;
      totals[s.receivedByUserId._id.toString()] -= s.amount;
      ledger[s.paidByUserId._id.toString()][s.receivedByUserId._id.toString()] -= s.amount;
    }

    // Net the pair-wise ledger
    ids.forEach((a) => {
      ids.forEach((b) => {
        if (a >= b) return;
        const diff = ledger[a][b] - ledger[b][a];
        if (diff > 0) {
          ledger[a][b] = diff;
          ledger[b][a] = 0;
        } else if (diff < 0) {
          ledger[b][a] = -diff;
          ledger[a][b] = 0;
        } else {
          ledger[a][b] = ledger[b][a] = 0;
        }
      });
    });

    const balances = memberDetails.map((m) => ({
      ...m,
      totalBalance: totals[m.id],
      owes: Object.entries(ledger[m.id])
        .filter(([, v]) => v > 0)
        .map(([to, amount]) => ({ to, amount })),
      owedBy: ids
        .filter((other) => ledger[other][m.id] > 0)
        .map((other) => ({ from: other, amount: ledger[other][m.id] })),
    }));

    const userLookupMap = {};
    memberDetails.forEach((member) => {
      userLookupMap[member.id] = member;
    });

    return NextResponse.json({
      group: {
        id: group._id.toString(),
        name: group.name,
        description: group.description,
      },
      members: memberDetails,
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
        groupId: e.groupId?.toString(),
        createdBy: e.createdBy.toString(),
      })),
      settlements: settlements.map((s) => ({
        _id: s._id.toString(),
        amount: s.amount,
        note: s.note,
        date: s.date.getTime(),
        paidByUserId: s.paidByUserId._id.toString(),
        receivedByUserId: s.receivedByUserId._id.toString(),
        groupId: s.groupId?.toString(),
      })),
      balances,
      userLookupMap,
    });
  } catch (error) {
    console.error('Get group expenses error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

