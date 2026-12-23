-- Scholarly works from one parquet file of OpenAlex's snapshot (CC0). OpenAlex ships abstracts as word positions;
-- a few are cut off, and their works are kept without the abstract.
COPY (
  SELECT coalesce(doi, id) AS url, title,
         (SELECT string_agg(word, ' ' ORDER BY position)
          FROM (SELECT key AS word, unnest(value::INTEGER[]) AS position
                FROM json_each(CASE WHEN json_valid(abstract_inverted_index) THEN abstract_inverted_index END))) AS abstract,
         list_transform(authorships, lambda a: a.author.display_name) AS authors, primary_location.source.display_name AS venue,
         publication_date AS published, type, primary_topic.display_name AS topic, cited_by_count,
         open_access.oa_url AS pdf_url, language
  FROM read_parquet(getvariable('source'))
  WHERE NOT is_xpac AND NOT is_paratext AND NOT is_retracted AND title IS NOT NULL
) TO '/dev/stdout' (FORMAT json);
