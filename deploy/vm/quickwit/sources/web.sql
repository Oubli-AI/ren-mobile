-- Web pages or news stories from one parquet file of Common Crawl's Atlantic-CC (Common Crawl's terms of use). Its text
-- is Markdown without a title of its own: the first heading is taken for it, and what follows for the summary, or the
-- text's opening where there is no heading.
COPY (
  SELECT url, regexp_replace(split_part(url, '/', 3), '^www\.', '') AS site,
         regexp_replace(if(page.title = '', left(text, 120), page.title), '[*\s]+', ' ', 'g') AS title,
         left(trim(regexp_replace(left(if(page.title = '', text, page.rest), 600), '[#*\s]+', ' ', 'g')), 300) AS summary, text,
         strptime(regexp_extract(warc_path, '-(\d{8})\d{6}-', 1), '%Y%m%d')::DATE AS crawled,
         starts_with(crawl, 'CC-NEWS') AS news
  FROM (SELECT *, regexp_extract(text, '(?s)(?:^|\n) *#{1,3} +([^\n]+)(.*)', ['title', 'rest']) AS page
        FROM read_parquet(getvariable('source')))
) TO '/dev/stdout' (FORMAT json);
