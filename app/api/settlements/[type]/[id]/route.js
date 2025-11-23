import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import User from '@/models/User';
import Group from '@/models/Group';
import Expense from '@/models/Expense';
import Settlement from '@/models/Settlement';
import { requireAuth } from '@/lib/auth';

// GET /api/settlements/[type]/[id]
export async function GET(request, { params }) {
  try {
    const { error, user: me } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { type, id } = params;

    if (type === 'user') {
      const other = await User.findById(id).select('name email imageUrl');
      if (!other) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        );
      }

      // Get expenses
      const myExpenses = await Expense.find({
        paidByUserId: me._id,
        groupId: null,
      })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('splits.userId', 'name email imageUrl');

      const otherUserExpenses = await Expense.find({
        paidByUserId: id,
        groupId: null,
      })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('splits.userId', 'name email imageUrl');

      const expenses = [...myExpenses, ...otherUserExpenses];

      let owed = 0; // they owe me
      let owing = 0; // I owe them

      for (const exp of expenses) {
        const involvesMe =
          exp.paidByUserId._id.toString() === me._id.toString() ||
          exp.splits.some((s) => s.userId._id.toString() === me._id.toString());
        const involvesThem =
          exp.paidByUserId._id.toString() === id ||
          exp.splits.some((s) => s.userId._id.toString() === id);
        if (!involvesMe || !involvesThem) continue;

        if (exp.paidByUserId._id.toString() === me._id.toString()) {
          const split = exp.splits.find(
            (s) => s.userId._id.toString() === id && !s.paid
          );
          if (split) owed += split.amount;
        }

        if (exp.paidByUserId._id.toString() === id) {
          const split = exp.splits.find(
            (s) => s.userId._id.toString() === me._id.toString() && !s.paid
          );
          if (split) owing += split.amount;
        }
      }

      const mySettlements = await Settlement.find({
        paidByUserId: me._id,
        groupId: null,
      });

      const otherUserSettlements = await Settlement.find({
        paidByUserId: id,
        groupId: null,
      });

      const settlements = [...mySettlements, ...otherUserSettlements];

      for (const st of settlements) {
        if (st.paidByUserId.toString() === me._id.toString()) {
          owing = Math.max(0, owing - st.amount);
        } else {
          owed = Math.max(0, owed - st.amount);
        }
      }

      return NextResponse.json({
        type: 'user',
        counterpart: {
          userId: other._id.toString(),
          name: other.name,
          email: other.email,
          imageUrl: other.imageUrl,
        },
        youAreOwed: owed,
        youOwe: owing,
        netBalance: owed - owing,
      });
    } else if (type === 'group') {
      const group = await Group.findById(id);
      if (!group) {
        return NextResponse.json(
          { error: 'Group not found' },
          { status: 404 }
        );
      }

      const isMember = group.members.some(
        (m) => m.userId.toString() === me._id.toString()
      );
      if (!isMember) {
        return NextResponse.json(
          { error: 'You are not a member of this group' },
          { status: 403 }
        );
      }

      const expenses = await Expense.find({ groupId: id })
        .populate('paidByUserId', 'name email imageUrl')
        .populate('splits.userId', 'name email imageUrl');

      const balances = {};
      group.members.forEach((m) => {
        if (m.userId.toString() !== me._id.toString()) {
          balances[m.userId.toString()] = { owed: 0, owing: 0 };
        }
      });

      // Apply expenses
      for (const exp of expenses) {
        if (exp.paidByUserId._id.toString() === me._id.toString()) {
          exp.splits.forEach((split) => {
            if (
              split.userId._id.toString() !== me._id.toString() &&
              !split.paid
            ) {
              const userId = split.userId._id.toString();
              if (balances[userId]) {
                balances[userId].owed += split.amount;
              }
            }
          });
        } else if (balances[exp.paidByUserId._id.toString()]) {
          const split = exp.splits.find(
            (s) => s.userId._id.toString() === me._id.toString() && !s.paid
          );
          if (split) {
            balances[exp.paidByUserId._id.toString()].owing += split.amount;
          }
        }
      }

      // Apply settlements
      const settlements = await Settlement.find({ groupId: id });
      for (const st of settlements) {
        if (
          st.paidByUserId.toString() === me._id.toString() &&
          balances[st.receivedByUserId.toString()]
        ) {
          balances[st.receivedByUserId.toString()].owing = Math.max(
            0,
            balances[st.receivedByUserId.toString()].owing - st.amount
          );
        }
        if (
          st.receivedByUserId.toString() === me._id.toString() &&
          balances[st.paidByUserId.toString()]
        ) {
          balances[st.paidByUserId.toString()].owed = Math.max(
            0,
            balances[st.paidByUserId.toString()].owed - st.amount
          );
        }
      }

      // Shape result
      const members = await Promise.all(
        Object.keys(balances).map((id) => User.findById(id).select('name email imageUrl'))
      );

      const list = Object.keys(balances).map((uid) => {
        const m = members.find((u) => u && u._id.toString() === uid);
        const { owed, owing } = balances[uid];
        return {
          userId: uid,
          name: m?.name || 'Unknown',
          imageUrl: m?.imageUrl,
          youAreOwed: owed,
          youOwe: owing,
          netBalance: owed - owing,
        };
      });

      return NextResponse.json({
        type: 'group',
        group: {
          id: group._id.toString(),
          name: group.name,
          description: group.description,
        },
        balances: list,
      });
    }

    return NextResponse.json(
      { error: "Invalid entityType; expected 'user' or 'group'" },
      { status: 400 }
    );
  } catch (error) {
    console.error('Get settlement data error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

