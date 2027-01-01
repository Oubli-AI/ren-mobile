-- The places of Overture Maps' latest release (docs.overturemaps.org/getting-data/duckdb).
SELECT replace(replace(file, 's3://overturemaps-us-west-2', 'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com'),
  '=', '%3D')
FROM glob('s3://overturemaps-us-west-2/release/*/theme=places/type=place/*.parquet')
QUALIFY split_part(file, '/', 5) = max(split_part(file, '/', 5)) OVER ();
