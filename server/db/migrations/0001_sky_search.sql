CREATE TABLE "sky_search" (
	"key" text PRIMARY KEY NOT NULL,
	"posts" jsonb NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sky_search" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "sky_search_at_idx" ON "sky_search" USING btree ("at");