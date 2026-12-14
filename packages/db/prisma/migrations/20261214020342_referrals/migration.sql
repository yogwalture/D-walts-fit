-- CreateEnum
CREATE TYPE "ReferralStatus" AS ENUM ('PENDING', 'JOINED', 'REWARDED', 'LOST');

-- CreateTable
CREATE TABLE "referrals" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "referrerMemberId" UUID NOT NULL,
    "leadId" UUID,
    "referredMemberId" UUID,
    "friendName" TEXT NOT NULL,
    "friendPhone" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'PENDING',
    "joinedAt" TIMESTAMPTZ(3),
    "rewardDays" INTEGER,
    "rewardNote" TEXT,
    "rewardedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "referrals_organizationId_status_idx" ON "referrals"("organizationId", "status");

-- CreateIndex
CREATE INDEX "referrals_organizationId_referrerMemberId_idx" ON "referrals"("organizationId", "referrerMemberId");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_organizationId_referrerMemberId_friendPhone_key" ON "referrals"("organizationId", "referrerMemberId", "friendPhone");

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrerMemberId_fkey" FOREIGN KEY ("referrerMemberId") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referredMemberId_fkey" FOREIGN KEY ("referredMemberId") REFERENCES "members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;
