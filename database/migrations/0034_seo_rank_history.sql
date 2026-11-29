
-- Actual Google reports only, separate periods; one observation snapshot per UTC day and period.
CREATE TABLE IF NOT EXISTS seo_rank_history (
 day TEXT NOT NULL, period TEXT NOT NULL CHECK(period IN ('24h','7d:fresh','28d:final')),
 checked_at TEXT NOT NULL, report_json TEXT NOT NULL, PRIMARY KEY(day,period)
);
-- Seed only real reports that already exist, not artificial historical points.
INSERT OR IGNORE INTO seo_rank_history(day,period,checked_at,report_json)
 SELECT substr(json_extract(report_json,'$.checked_at'),1,10),cache_key,json_extract(report_json,'$.checked_at'),report_json
 FROM seo_performance_reports WHERE cache_key IN ('24h','7d:fresh','28d:final') AND status IN ('DONE','PARTIAL')
 AND json_extract(report_json,'$.sections.pairs.status') IN ('MEASURED','NO_ROWS','FILTERED')
 AND json_extract(report_json,'$.checked_at') IS NOT NULL;
