ALTER TABLE "items" ALTER COLUMN "size" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "fit" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "colour" text DEFAULT '' NOT NULL;