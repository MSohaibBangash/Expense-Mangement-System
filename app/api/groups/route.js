import { NextResponse } from 'next/server';
import connectDB from '@/lib/mongodb';
import Group from '@/models/Group';
import { requireAuth } from '@/lib/auth';

// GET /api/groups
export async function GET(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { searchParams } = new URL(request.url);
    const groupId = searchParams.get('groupId');

    // Get all groups where user is a member
    const allGroups = await Group.find({
      'members.userId': currentUser._id,
    });

    if (groupId) {
      const selectedGroup = allGroups.find(
        (g) => g._id.toString() === groupId
      );

      if (!selectedGroup) {
        return NextResponse.json(
          { error: 'Group not found or you are not a member' },
          { status: 404 }
        );
      }

      // Get member details
      const User = (await import('@/models/User')).default;
      const memberDetails = await Promise.all(
        selectedGroup.members.map(async (member) => {
          const user = await User.findById(member.userId).select('name email imageUrl');
          if (!user) return null;

          return {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            imageUrl: user.imageUrl,
            role: member.role,
          };
        })
      );

      const validMembers = memberDetails.filter((member) => member !== null);

      return NextResponse.json({
        selectedGroup: {
          id: selectedGroup._id.toString(),
          name: selectedGroup.name,
          description: selectedGroup.description,
          createdBy: selectedGroup.createdBy.toString(),
          members: validMembers,
        },
        groups: allGroups.map((group) => ({
          id: group._id.toString(),
          name: group.name,
          description: group.description,
          memberCount: group.members.length,
        })),
      });
    }

    return NextResponse.json({
      selectedGroup: null,
      groups: allGroups.map((group) => ({
        id: group._id.toString(),
        name: group.name,
        description: group.description,
        memberCount: group.members.length,
      })),
    });
  } catch (error) {
    console.error('Get groups error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

// POST /api/groups
export async function POST(request) {
  try {
    const { error, user: currentUser } = await requireAuth(request);
    if (error) return error;

    await connectDB();

    const { name, description, members } = await request.json();

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: 'Group name cannot be empty' },
        { status: 400 }
      );
    }

    const uniqueMembers = new Set(members || []);
    uniqueMembers.add(currentUser._id.toString());

    // Validate all members exist
    const User = (await import('@/models/User')).default;
    for (const id of uniqueMembers) {
      const user = await User.findById(id);
      if (!user) {
        return NextResponse.json(
          { error: `User with ID ${id} not found` },
          { status: 400 }
        );
      }
    }

    const group = await Group.create({
      name: name.trim(),
      description: description?.trim() || '',
      createdBy: currentUser._id,
      members: [...uniqueMembers].map((id) => ({
        userId: id,
        role: id === currentUser._id.toString() ? 'admin' : 'member',
        joinedAt: new Date(),
      })),
    });

    return NextResponse.json(group._id.toString());
  } catch (error) {
    console.error('Create group error:', error);
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}

