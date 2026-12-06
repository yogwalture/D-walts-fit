import { NextResponse } from 'next/server';
import { createMemberInput, memberListQuery } from '@gym/contracts';
import {
  createMember,
  listMembers,
  quotePlan,
  sellMembership,
  requirePermission,
} from '@gym/core';
import { route, paged } from '@/lib/handler';
import { tenantOf } from '@/lib/tenant';

export const dynamic = 'force-dynamic';

export const GET = route(
  { permission: 'members.member.read', source: 'query', schema: memberListQuery },
  async ({ input, actor }) => {
    const { rows, total } = await listMembers(tenantOf(actor), actor.permissions, {
      page: input.page,
      pageSize: input.pageSize,
      search: input.search,
      filter: input.filter,
      branchId: input.branchId,
      trainerOrgUserId: input.trainerOrgUserId,
      sortBy: input.sortBy,
      sortDir: input.sortDir,
    });
    return NextResponse.json(paged(rows, total, input.page, input.pageSize), { status: 200 });
  },
);

/**
 * Registers a member.
 *
 * A matching phone or email comes back as a 409 carrying the matches, so the
 * desk sees who it collided with and can either open that member or tick
 * "add anyway". Blocking outright would be wrong — families share numbers.
 *
 * Every field is written out rather than spread. They are all optional on
 * the service's side, so a spread lets a mismatched name through in silence:
 * that is exactly how the address typed at the desk went nowhere.
 */
export const POST = route(
  { permission: 'members.member.create', schema: createMemberInput },
  async ({ input, actor, ipAddress, userAgent }) => {
    // Checked before the member is written. The plan has to exist, the
    // coupon has to be valid, and the person has to be allowed to sell --
    // and all three are cheaper to find out now than after reception has
    // registered somebody who then has no membership.
    if (input.membership) {
      requirePermission(actor.permissions, 'memberships.subscription.create');
      await quotePlan(tenantOf(actor), {
        planId: input.membership.planId,
        discountCode: input.membership.discountCode,
        overridePrice: input.membership.overridePrice,
        startDate: input.membership.startDate,
      });
    }

    const member = await createMember(
      tenantOf(actor),
      actor.permissions,
      {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        altPhone: input.altPhone,
        email: input.email,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        bloodGroup: input.bloodGroup,
        branchId: input.branchId,
        joiningDate: input.joiningDate,
        assignedTrainerOrgUserId: input.assignedTrainerOrgUserId,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2,
        city: input.city,
        state: input.state,
        postalCode: input.postalCode,
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        emergencyContactRelation: input.emergencyContactRelation,
        fitnessGoals: input.fitnessGoals,
        occupation: input.occupation,
        referredBy: input.referredBy,
        notes: input.notes,
        allowDuplicate: input.allowDuplicate,
      },
      { ipAddress, userAgent },
    );
    if (!input.membership) {
      return NextResponse.json({ data: member }, { status: 201 });
    }

    // The quote above already refused a bad plan or coupon, so what is left
    // is the sale itself. If it still fails, the member exists and the
    // membership does not -- say so plainly and hand back the id, because
    // the desk needs to finish the sale, not retype the person.
    try {
      const sale = await sellMembership(
        tenantOf(actor),
        actor.permissions,
        {
          memberId: member.id,
          planId: input.membership.planId,
          startDate: input.membership.startDate,
          branchId: input.branchId,
          discountCode: input.membership.discountCode,
          overridePrice: input.membership.overridePrice,
          payment: input.membership.payment,
        },
        { ipAddress, userAgent },
      );
      return NextResponse.json({ data: { ...member, membership: sale } }, { status: 201 });
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The membership could not be sold.';
      return NextResponse.json(
        {
          data: member,
          warning: {
            code: 'MEMBERSHIP_NOT_SOLD',
            message: `${input.firstName} is registered, but the membership was not sold: ${reason}`,
          },
        },
        { status: 201 },
      );
    }
  },
);
