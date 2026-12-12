ALTER TYPE "public"."source_adapter" ADD VALUE 'himalayas';--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "bangladesh_only" boolean DEFAULT true NOT NULL;