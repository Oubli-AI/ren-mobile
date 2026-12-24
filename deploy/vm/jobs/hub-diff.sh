# Read only: whether recreating the hub would change its code. Compares the running hub's app.py and packages with the
# image its tag names and with this commit's app.py. Prints no env values.
running=$(docker inspect --format '{{.Image}}' emrys-hub-1)
tagged=$(docker image inspect --format '{{.Id}}' ren-hub:3.4.0)
for image in "$running" "$tagged"; do
  echo "$image created $(docker image inspect --format '{{.Created}}' "$image")"
done
at=$(mktemp -d)
docker cp emrys-hub-1:/opt/hub/app.py "$at/running.py"
docker run --rm --network none --entrypoint cat "$tagged" /opt/hub/app.py > "$at/tagged.py"
echo "== app.py: running against the tag's image"
diff -u "$at/running.py" "$at/tagged.py" && echo same
echo "== app.py: running against this commit"
diff -u "$at/running.py" "$REPO/deploy/vm/hub/app.py" && echo same
echo "== packages: running against the tag's image"
packages='import importlib.metadata as m; print("\n".join(sorted(f"{d.name}=={d.version}" for d in m.distributions())))'
docker exec emrys-hub-1 python -c "$packages" > "$at/running.txt"
docker run --rm --network none --entrypoint python "$tagged" -c "$packages" > "$at/tagged.txt"
diff -u "$at/running.txt" "$at/tagged.txt" && echo same
rm -rf "$at"
