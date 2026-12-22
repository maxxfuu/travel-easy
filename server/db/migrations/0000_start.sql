CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "avatar" (
	"user_id" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"hash" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "avatar" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "category" (
	"itinerary_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "category_itinerary_id_id_pk" PRIMARY KEY("itinerary_id","id"),
	CONSTRAINT "category_color_check" CHECK ("category"."color" ~* '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
ALTER TABLE "category" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "day" (
	"itinerary_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"date" date,
	"position" integer NOT NULL,
	CONSTRAINT "day_itinerary_id_id_pk" PRIMARY KEY("itinerary_id","id")
);
--> statement-breakpoint
ALTER TABLE "day" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "day_stop" (
	"itinerary_id" text NOT NULL,
	"day_id" text NOT NULL,
	"place_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "day_stop_itinerary_id_day_id_place_id_pk" PRIMARY KEY("itinerary_id","day_id","place_id")
);
--> statement-breakpoint
ALTER TABLE "day_stop" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "itinerary" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text,
	"display" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "itinerary" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "place" (
	"itinerary_id" text NOT NULL,
	"id" text NOT NULL,
	"category_id" text NOT NULL,
	"name" text NOT NULL,
	"address" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"wikidata" text,
	"google_place_id" text,
	"website" text,
	"meal" text,
	"notes" text,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_itinerary_id_id_pk" PRIMARY KEY("itinerary_id","id"),
	CONSTRAINT "place_lat_check" CHECK ("place"."lat" between -90 and 90),
	CONSTRAINT "place_lng_check" CHECK ("place"."lng" between -180 and 180),
	CONSTRAINT "place_meal_check" CHECK ("place"."meal" in ('breakfast', 'lunch', 'dinner', 'unsure'))
);
--> statement-breakpoint
ALTER TABLE "place" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "rate_limit" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "travel_leg" (
	"itinerary_id" text NOT NULL,
	"day_id" text NOT NULL,
	"from_id" text NOT NULL,
	"to_id" text NOT NULL,
	"position" integer NOT NULL,
	"minutes" double precision NOT NULL,
	"steps" jsonb NOT NULL,
	"no_transit" boolean,
	"others" jsonb,
	CONSTRAINT "travel_leg_itinerary_id_day_id_from_id_to_id_pk" PRIMARY KEY("itinerary_id","day_id","from_id","to_id")
);
--> statement-breakpoint
ALTER TABLE "travel_leg" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"current_itinerary_id" text,
	"sidebar_width" integer,
	"route_bikes" boolean DEFAULT true NOT NULL,
	"stay_filters" jsonb,
	"language" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_settings_language_check" CHECK ("user_settings"."language" in ('en', 'zh', 'es'))
);
--> statement-breakpoint
ALTER TABLE "user_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verification" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avatar" ADD CONSTRAINT "avatar_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "category" ADD CONSTRAINT "category_itinerary_id_itinerary_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "public"."itinerary"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day" ADD CONSTRAINT "day_itinerary_id_itinerary_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "public"."itinerary"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_stop" ADD CONSTRAINT "day_stop_day_fk" FOREIGN KEY ("itinerary_id","day_id") REFERENCES "public"."day"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_stop" ADD CONSTRAINT "day_stop_place_fk" FOREIGN KEY ("itinerary_id","place_id") REFERENCES "public"."place"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary" ADD CONSTRAINT "itinerary_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place" ADD CONSTRAINT "place_itinerary_id_itinerary_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "public"."itinerary"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place" ADD CONSTRAINT "place_category_fk" FOREIGN KEY ("itinerary_id","category_id") REFERENCES "public"."category"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_leg" ADD CONSTRAINT "travel_leg_day_fk" FOREIGN KEY ("itinerary_id","day_id") REFERENCES "public"."day"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_leg" ADD CONSTRAINT "travel_leg_from_fk" FOREIGN KEY ("itinerary_id","from_id") REFERENCES "public"."place"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_leg" ADD CONSTRAINT "travel_leg_to_fk" FOREIGN KEY ("itinerary_id","to_id") REFERENCES "public"."place"("itinerary_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_current_itinerary_id_itinerary_id_fk" FOREIGN KEY ("current_itinerary_id") REFERENCES "public"."itinerary"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_provider_key" ON "account" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "day_stop_place_idx" ON "day_stop" USING btree ("itinerary_id","place_id");--> statement-breakpoint
CREATE INDEX "itinerary_user_idx" ON "itinerary" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "place_category_idx" ON "place" USING btree ("itinerary_id","category_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_expires_idx" ON "session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "travel_leg_from_idx" ON "travel_leg" USING btree ("itinerary_id","from_id");--> statement-breakpoint
CREATE INDEX "travel_leg_to_idx" ON "travel_leg" USING btree ("itinerary_id","to_id");--> statement-breakpoint
CREATE INDEX "user_settings_current_itinerary_idx" ON "user_settings" USING btree ("current_itinerary_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");