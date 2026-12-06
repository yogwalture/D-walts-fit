import type { Metadata } from 'next';
import { withTenant } from '@gym/db';
import { requireActor, holds } from '@/lib/current-session';
import { PageHeader } from '@/components/ui';
import { RegisterMemberForm } from './register-form';

export const metadata: Metadata = { title: 'Register member' };
export const dynamic = 'force-dynamic';

export default async function NewMemberPage() {
  const { session, ctx } = await requireActor('/members/new');
  const canSell = holds(session, 'memberships.subscription.create');

  // One transaction, not two. Against the managed database a round trip is
  // the whole cost of a small query, so the branches and the plans are read
  // together rather than one after the other.
  const { branches, plans } = await withTenant(ctx, async (tx) => {
    const [branchRows, planRows] = await Promise.all([
      tx.branch.findMany({
        // Bounded: more than 100 branches for one gym is a data
        // problem, and a truncated list beats a request that times out.
        take: 100,
        where: { deletedAt: null, isActive: true },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      canSell
        ? tx.membershipPlan.findMany({
            take: 200,
            where: { deletedAt: null, isActive: true },
            select: {
              id: true,
              name: true,
              price: true,
              durationUnit: true,
              durationValue: true,
              discountAllowed: true,
            },
            orderBy: [{ displayOrder: 'asc' }, { price: 'asc' }],
          })
        : Promise.resolve([]),
    ]);
    return { branches: branchRows, plans: planRows };
  });

  const sellablePlans = plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
    price: plan.price.toString(),
    durationLabel:
      plan.durationValue === 1
        ? plan.durationUnit.toLowerCase().replace(/s$/, '')
        : `${plan.durationValue} ${plan.durationUnit.toLowerCase()}`,
    discountAllowed: plan.discountAllowed,
  }));

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Register member"
        subtitle="A name and a mobile number are enough. Add a membership now if they are ready to join."
      />
      <RegisterMemberForm branches={branches} plans={sellablePlans} canSell={canSell} />
    </div>
  );
}
