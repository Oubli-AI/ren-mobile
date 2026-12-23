-- Places from one parquet file of an Overture Maps release (CDLA Permissive 2.0 and Apache 2.0).
COPY (
  SELECT id, names.primary AS name, basic_category AS category, taxonomy.hierarchy AS categories,
         brand.names.primary AS brand, addresses[1].freeform AS address, addresses[1].locality AS city,
         addresses[1].region AS region, addresses[1].postcode AS postcode, addresses[1].country AS country,
         (bbox.ymin + bbox.ymax) / 2 AS latitude, (bbox.xmin + bbox.xmax) / 2 AS longitude,
         phones[1] AS phone, coalesce(websites[1], socials[1]) AS url, confidence
  FROM read_parquet(getvariable('source'))
  WHERE operating_status IS NULL OR operating_status = 'open'
) TO '/dev/stdout' (FORMAT json);
