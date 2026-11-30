
CREATE TABLE IF NOT EXISTS seo_title_jobs(
 id TEXT PRIMARY KEY, day TEXT NOT NULL, normalized_title TEXT NOT NULL, state TEXT NOT NULL,
 created_at TEXT NOT NULL, detail TEXT, article_id TEXT, UNIQUE(day,normalized_title)
);
CREATE INDEX IF NOT EXISTS seo_title_jobs_day ON seo_title_jobs(day);
CREATE TABLE IF NOT EXISTS seo_action_items(
 id TEXT PRIMARY KEY, plan_id TEXT NOT NULL, keyword TEXT NOT NULL, path TEXT NOT NULL,
 action TEXT NOT NULL, topic TEXT NOT NULL, recommendation TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('OPEN','IN_PROGRESS','APPLIED','DISMISSED','SUPERSEDED')),
 version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 applied_at TEXT, note TEXT NOT NULL DEFAULT '', baseline_json TEXT, outcome_json TEXT,
 UNIQUE(plan_id,keyword,path,action,topic)
);
CREATE INDEX IF NOT EXISTS seo_action_status ON seo_action_items(status,updated_at);
