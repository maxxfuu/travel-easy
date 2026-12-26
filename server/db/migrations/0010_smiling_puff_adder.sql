CREATE TABLE "join_code" (
	"itinerary_id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	CONSTRAINT "join_code_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "join_code" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "join_code" ADD CONSTRAINT "join_code_itinerary_id_itinerary_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "public"."itinerary"("id") ON DELETE cascade ON UPDATE no action;