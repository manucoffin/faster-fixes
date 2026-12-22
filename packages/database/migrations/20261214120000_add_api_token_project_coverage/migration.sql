-- AlterTable
ALTER TABLE "agent_token" ADD COLUMN     "coversAllProjects" BOOLEAN NOT NULL DEFAULT false;

-- Tokens issued before the coverage existed reached every Project.
UPDATE "agent_token" SET "coversAllProjects" = true;

-- CreateTable
CREATE TABLE "agent_token_project" (
    "tokenId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "agent_token_project_pkey" PRIMARY KEY ("tokenId","projectId")
);

-- CreateIndex
CREATE INDEX "agent_token_project_projectId_idx" ON "agent_token_project"("projectId");

-- AddForeignKey
ALTER TABLE "agent_token_project" ADD CONSTRAINT "agent_token_project_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "agent_token"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_token_project" ADD CONSTRAINT "agent_token_project_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
