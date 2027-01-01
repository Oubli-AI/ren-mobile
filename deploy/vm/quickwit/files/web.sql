-- The newest year of Atlantic-CC's news and its three newest crawls, what the server's disk has room for: the news and the
-- newest crawl are web's, the two crawls before it web-2's and web-3's.
SET VARIABLE crawls = (
  SELECT list('hf://datasets/commoncrawl/atlantic-cc-v1.0/' || path || '/part-*.parquet' ORDER BY path DESC)
  FROM (SELECT path, kind, year = max(year) OVER same AS this_year, row_number() OVER (same ORDER BY path DESC) AS newest
        FROM (SELECT path, split_part(path, '-', 3) AS kind, split_part(path, '-', 4) AS year FROM read_json(
          'https://huggingface.co/api/datasets/commoncrawl/atlantic-cc-v1.0/tree/main/data-parquet?limit=1000'))
        WINDOW same AS (PARTITION BY kind))
  WHERE kind = 'MAIN' AND getvariable('index') = ['web', 'web-2', 'web-3'][newest]
    OR kind = 'NEWS' AND this_year AND getvariable('index') = 'web');
SELECT replace(replace(file, 'hf://datasets/commoncrawl/atlantic-cc-v1.0',
  'https://huggingface.co/datasets/commoncrawl/atlantic-cc-v1.0/resolve/main'), '=', '%3D')
FROM glob(getvariable('crawls'));
