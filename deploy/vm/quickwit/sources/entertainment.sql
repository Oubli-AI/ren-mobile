-- Films, television, music, books and games from English Wikipedia's weekly search dump (CC BY-SA 4.0).
COPY (
  SELECT 'https://en.wikipedia.org/wiki/' || url_encode(replace(title, ' ', '_')) AS url, title,
         replace(lower(kind), '/header', '') AS kind, opening_text AS summary, text, timestamp AS updated, popularity_score AS popularity
  FROM (SELECT *, replace(list_filter(template, lambda t: t IN (
          'Template:Infobox film', 'Template:Infobox television', 'Template:Infobox television season',
          'Template:Infobox television episode', 'Template:Infobox album', 'Template:Infobox song',
          'Template:Infobox musical artist', 'Template:Infobox musical', 'Template:Infobox play', 'Template:Infobox opera',
          'Template:Infobox book', 'Template:Infobox video game', 'Template:Infobox podcast',
          'Template:Infobox radio show', 'Template:Infobox comic book title', 'Template:Infobox comic strip',
          'Template:Infobox graphic novel', 'Template:Infobox animanga/Header'
        ))[1], 'Template:Infobox ', '') AS kind
        FROM read_ndjson(getvariable('source'), columns = {title: 'VARCHAR', template: 'VARCHAR[]', opening_text: 'VARCHAR',
          text: 'VARCHAR', timestamp: 'TIMESTAMP', popularity_score: 'DOUBLE'}))
  WHERE kind IS NOT NULL
) TO '/dev/stdout' (FORMAT json);
