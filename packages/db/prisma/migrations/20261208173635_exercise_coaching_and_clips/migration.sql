-- AlterTable
ALTER TABLE "exercises" ADD COLUMN     "donts" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "dos" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "exercise_clips" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "exerciseId" UUID NOT NULL,
    "title" TEXT,
    "url" TEXT NOT NULL,
    "durationSeconds" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdByUserId" UUID,

    CONSTRAINT "exercise_clips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "exercise_clips_organizationId_idx" ON "exercise_clips"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "exercise_clips_organizationId_exerciseId_key" ON "exercise_clips"("organizationId", "exerciseId");

-- AddForeignKey
ALTER TABLE "exercise_clips" ADD CONSTRAINT "exercise_clips_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exercise_clips" ADD CONSTRAINT "exercise_clips_exerciseId_fkey" FOREIGN KEY ("exerciseId") REFERENCES "exercises"("id") ON DELETE CASCADE ON UPDATE CASCADE;
