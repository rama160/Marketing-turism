
-- Preserve the last actually observed Top 10 per query, canonical URL and report scope.
CREATE TABLE IF NOT EXISTS seo_top10_watch(
 normalized TEXT NOT NULL, path TEXT NOT NULL, period TEXT NOT NULL CHECK(period IN ('24h','7d:fresh','28d:final')),
 checked_at TEXT NOT NULL, range_json TEXT NOT NULL, observation_json TEXT NOT NULL,
 PRIMARY KEY(normalized,path,period)
);
CREATE INDEX IF NOT EXISTS seo_top10_watch_checked ON seo_top10_watch(checked_at);
-- Backfill only observed rows from existing archived reports.
INSERT INTO seo_top10_watch(normalized,path,period,checked_at,range_json,observation_json)
 SELECT lower(trim(replace(replace(json_extract(j.value,'$.query'),'’',''''),'‘',''''))),
 json_extract(j.value,'$.path'),h.period,h.checked_at,json_extract(h.report_json,'$.range'),j.value
 FROM seo_rank_history h JOIN json_each(h.report_json,'$.sections.pairs.rows') j
 WHERE json_extract(h.report_json,'$.sections.pairs.status')='MEASURED'
 AND json_type(j.value,'$.position') IN ('real','integer') AND json_extract(j.value,'$.position') BETWEEN 1 AND 10
 AND json_type(j.value,'$.impressions')='integer' AND json_extract(j.value,'$.impressions')>0
 AND json_type(j.value,'$.query')='text' AND json_type(j.value,'$.path')='text'
 AND json_extract(h.report_json,'$.range') IS NOT NULL
 ON CONFLICT(normalized,path,period) DO UPDATE SET checked_at=excluded.checked_at,range_json=excluded.range_json,observation_json=excluded.observation_json
 WHERE excluded.checked_at>seo_top10_watch.checked_at;
