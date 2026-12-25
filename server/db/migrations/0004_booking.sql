ALTER TABLE "place" ADD COLUMN "booking" text;--> statement-breakpoint
ALTER TABLE "place" ADD CONSTRAINT "place_booking_check" CHECK ("place"."booking" in ('needed', 'done'));