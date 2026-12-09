CREATE TABLE "gsc_ai_daily" (
	"workspace_id" integer NOT NULL,
	"project_id" integer NOT NULL,
	"date" date NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"ctr" double precision NOT NULL,
	CONSTRAINT "gsc_ai_daily_project_id_date_pk" PRIMARY KEY("project_id","date")
);
--> statement-breakpoint
CREATE TABLE "gsc_ai_pages" (
	"workspace_id" integer NOT NULL,
	"project_id" integer NOT NULL,
	"date" date NOT NULL,
	"page" text NOT NULL,
	"clicks" integer NOT NULL,
	"impressions" integer NOT NULL,
	"ctr" double precision NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gsc_ai_daily" ADD CONSTRAINT "gsc_ai_daily_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gsc_ai_pages" ADD CONSTRAINT "gsc_ai_pages_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "public"."projects"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gsc_ai_daily_workspace_project_idx" ON "gsc_ai_daily" USING btree ("workspace_id","project_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gsc_ai_pages_project_id_date_page_index" ON "gsc_ai_pages" USING btree ("project_id","date","page");--> statement-breakpoint
CREATE INDEX "gsc_ai_pages_project_id_page_index" ON "gsc_ai_pages" USING btree ("project_id","page");--> statement-breakpoint
CREATE INDEX "gsc_ai_pages_workspace_project_idx" ON "gsc_ai_pages" USING btree ("workspace_id","project_id");