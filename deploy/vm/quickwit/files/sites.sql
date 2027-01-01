-- QLever's copy of Wikidata, asked sources/sites.rq once for each part.
SELECT 'https://qlever.dev/api/wikidata?action=csv_export&query=' || url_encode(replace(content, '@part', part))
FROM read_text('/load/sources/sites.rq'), (VALUES
  ('FILTER(LANG(?title) = "en") FILTER(?sitelinks > 3)'),
  ('FILTER(LANG(?title) = "en") FILTER(?sitelinks > 0 && ?sitelinks < 4)'),
  ('FILTER(LANG(?title) = "en") FILTER(?sitelinks = 0 && BOUND(?summary))'),
  ('FILTER(LANG(?title) = "en") FILTER(?sitelinks = 0 && !BOUND(?summary))'),
  ('FILTER(LANG(?title) = "mul") FILTER NOT EXISTS { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }')
) AS parts(part);
