import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Expense from '@/models/Expense';
import Group from '@/models/Group';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    // Get personal expenses where current user is payer
    const expensesYouPaid = await Expense.find({
      paidByUserId: currentUser._id,
      groupId: null,
    })
      .populate('splits.userId', 'name email imageUrl');

    // Get personal expenses where current user is not payer
    const expensesNotPaidByYou = await Expense.find({
      groupId: null,
      paidByUserId: { $ne: currentUser._id },
      'splits.userId': currentUser._id,
    })
      .populate('paidByUserId', 'name email imageUrl')
      .populate('splits.userId', 'name email imageUrl');

    const personalExpenses = [...expensesYouPaid, ...expensesNotPaidByYou];

    // Extract unique counterpart IDs
    const contactIds = new Set();
    personalExpenses.forEach((exp) => {
      if (exp.paidByUserId._id.toString() !== currentUser._id.toString()) {
        contactIds.add(exp.paidByUserId._id.toString());
      }

      exp.splits.forEach((s) => {
        if (s.userId._id.toString() !== currentUser._id.toString()) {
          contactIds.add(s.userId._id.toString());
        }
      });
    });

    // Fetch user docs
    const User = (await import('@/models/User')).default;
    const contactUsers = await Promise.all(
      [...contactIds].map(async (id) => {
        const u = await User.findById(id).select('name email imageUrl');
        return u
          ? {
              id: u._id.toString(),
              name: u.name,
              email: u.email,
              imageUrl: u.imageUrl,
              type: 'user',
            }
          : null;
      })
    );

    // Get groups where current user is a member
    const userGroups = await Group.find({
      'members.userId': currentUser._id,
    });

    const groups = userGroups.map((g) => ({
      id: g._id.toString(),
      name: g.name,
      description: g.description,
      memberCount: g.members.length,
      type: 'group',
    }));

    // Sort alphabetically
    contactUsers.sort((a, b) => (a?.name || '').localeCompare(b?.name || ''));
    groups.sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({
      users: contactUsers.filter(Boolean),
      groups,
    });
  } catch (error) {
    console.error('Get contacts error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

