-- CreateEnum
CREATE TYPE "DietAssignmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED');

-- CreateTable
CREATE TABLE "diet_plans" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "goal" TEXT,
    "dailyCalories" INTEGER,
    "proteinGrams" DECIMAL(6,1),
    "carbsGrams" DECIMAL(6,1),
    "fatGrams" DECIMAL(6,1),
    "notes" TEXT,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByOrgUserId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "diet_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diet_plan_meals" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dietPlanId" UUID NOT NULL,
    "mealIndex" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "timing" TEXT,
    "notes" TEXT,

    CONSTRAINT "diet_plan_meals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "diet_plan_items" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "dietPlanMealId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "foodName" TEXT NOT NULL,
    "quantity" TEXT,
    "calories" INTEGER,
    "proteinGrams" DECIMAL(6,1),
    "carbsGrams" DECIMAL(6,1),
    "fatGrams" DECIMAL(6,1),
    "notes" TEXT,

    CONSTRAINT "diet_plan_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_diet_assignments" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "dietPlanId" UUID NOT NULL,
    "assignedByOrgUserId" UUID,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "status" "DietAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "member_diet_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "diet_plans_organizationId_isTemplate_isActive_idx" ON "diet_plans"("organizationId", "isTemplate", "isActive");

-- CreateIndex
CREATE INDEX "diet_plan_meals_organizationId_idx" ON "diet_plan_meals"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "diet_plan_meals_dietPlanId_mealIndex_key" ON "diet_plan_meals"("dietPlanId", "mealIndex");

-- CreateIndex
CREATE INDEX "diet_plan_items_organizationId_idx" ON "diet_plan_items"("organizationId");

-- CreateIndex
CREATE INDEX "diet_plan_items_dietPlanMealId_position_idx" ON "diet_plan_items"("dietPlanMealId", "position");

-- CreateIndex
CREATE INDEX "member_diet_assignments_organizationId_memberId_status_idx" ON "member_diet_assignments"("organizationId", "memberId", "status");

-- AddForeignKey
ALTER TABLE "diet_plans" ADD CONSTRAINT "diet_plans_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diet_plans" ADD CONSTRAINT "diet_plans_createdByOrgUserId_fkey" FOREIGN KEY ("createdByOrgUserId") REFERENCES "org_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diet_plan_meals" ADD CONSTRAINT "diet_plan_meals_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diet_plan_meals" ADD CONSTRAINT "diet_plan_meals_dietPlanId_fkey" FOREIGN KEY ("dietPlanId") REFERENCES "diet_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diet_plan_items" ADD CONSTRAINT "diet_plan_items_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "diet_plan_items" ADD CONSTRAINT "diet_plan_items_dietPlanMealId_fkey" FOREIGN KEY ("dietPlanMealId") REFERENCES "diet_plan_meals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_diet_assignments" ADD CONSTRAINT "member_diet_assignments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_diet_assignments" ADD CONSTRAINT "member_diet_assignments_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_diet_assignments" ADD CONSTRAINT "member_diet_assignments_dietPlanId_fkey" FOREIGN KEY ("dietPlanId") REFERENCES "diet_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_diet_assignments" ADD CONSTRAINT "member_diet_assignments_assignedByOrgUserId_fkey" FOREIGN KEY ("assignedByOrgUserId") REFERENCES "org_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
