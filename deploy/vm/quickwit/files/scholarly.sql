-- The works of OpenAlex's latest snapshot: its manifest names every file (help.openalex.org/access/snapshot).
SELECT replace(replace(file.url, 's3://openalex', 'https://openalex.s3.amazonaws.com'), '=', '%3D')
FROM (SELECT unnest(files) AS file FROM read_json('https://openalex.s3.amazonaws.com/data/parquet/works/manifest.json'));
