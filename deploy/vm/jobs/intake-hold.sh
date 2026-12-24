# Lets the search engine's loader finish the file each index is on, and no other: the rest of each list waits in
# rest.<index> for jobs/intake-switch.sh. Running it again is safe.
state=$(docker volume inspect --format '{{.Mountpoint}}' emrys_quickwit_load)
for list in "$state"/todo.*; do
  rest=$state/rest.${list##*.}
  sed 1d "$list" >> "$rest"
  sed -i '2,$d' "$list"
  sleep 1
  # The loader may have finished its file in between and be on the next one.
  grep -vxFf "$list" "$rest" > "$state/held" || true
  mv "$state/held" "$rest"
done
wc -l "$state"/todo.* "$state"/rest.*
