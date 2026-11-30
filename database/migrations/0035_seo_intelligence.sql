
-- Private research only. No changes to published content.
CREATE TABLE IF NOT EXISTS seo_serp_attempts(
 id TEXT PRIMARY KEY, day TEXT NOT NULL, month TEXT NOT NULL, plan_id TEXT NOT NULL,
 created_at TEXT NOT NULL, state TEXT NOT NULL, UNIQUE(day,plan_id)
);
CREATE INDEX IF NOT EXISTS seo_serp_attempt_month ON seo_serp_attempts(month,day);
CREATE TABLE IF NOT EXISTS seo_serp_snapshots(
 id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, keyword TEXT NOT NULL, locale TEXT NOT NULL,
 country TEXT NOT NULL, device TEXT NOT NULL, checked_at TEXT NOT NULL, source TEXT NOT NULL,
 results_json TEXT NOT NULL, complete INTEGER NOT NULL CHECK(complete IN(0,1)),
 UNIQUE(plan_id,country,device,checked_at,source)
);
CREATE INDEX IF NOT EXISTS seo_serp_snapshot_plan ON seo_serp_snapshots(plan_id,checked_at DESC);
CREATE TABLE IF NOT EXISTS seo_intelligence_runs(day TEXT PRIMARY KEY,checked_at TEXT NOT NULL,report_json TEXT NOT NULL);
