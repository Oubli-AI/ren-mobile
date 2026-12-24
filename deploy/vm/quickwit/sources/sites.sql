-- Official websites from Wikidata (CC0), one for each of its items: a home page before a page inside a site, and the
-- shortest address (delta.com, not ja.delta.com).
COPY (
  SELECT url, site, title, list_distinct(list_concat([title], string_split(aliases, chr(10)))) AS names, summary, sitelinks
  FROM (SELECT *, regexp_replace(split_part(url, '/', 3), '^www\.', '') AS site
        FROM read_csv(getvariable('source'), header = true, columns = {item: 'VARCHAR', url: 'VARCHAR', title: 'VARCHAR',
          summary: 'VARCHAR', sitelinks: 'UBIGINT', aliases: 'VARCHAR'}))
  QUALIFY row_number() OVER (PARTITION BY item ORDER BY regexp_matches(url, '^https?://[^/]+/?$') DESC, length(site), url) = 1
) TO '/dev/stdout' (FORMAT json);
