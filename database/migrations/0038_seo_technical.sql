CREATE TABLE IF NOT EXISTS seo_technical_checks(path TEXT PRIMARY KEY,checked_at TEXT NOT NULL,report_json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seo_technical_runs(hour_key TEXT PRIMARY KEY,checked_at TEXT NOT NULL);
