# Tests searching from Tim's Google bucket (oubli_search, 2026-12-26): copies the entertainment index's files there, opens
# them with a second Quickwit of the same image, and times the same new searches on both. The live engine is only read.
# Its key travels encrypted to the server's own key (secret-key.sh) and is never printed.
sealed=pumQUYOI/sWp4WOt8usv1IU3SuXkQ6cW2ImIjusMMQVuS0+2saVLRrthXFECHx/y/nBHHSQBD61y4yxJlpdGwxrYiqGEWJWu73wjs4mm8wTj9YBaU5LfOM5srmU7tC9bXMCEEMsxH4DJl8R3uq0zCxAeJN0eI+eLJUjVYdzsIyaXOiggGY7pUVgCvTQdjSVz23IFmmMKjaWqlL7+wDNk5qSOMXsNE1ukciAvitV2w14KFlf38KDcPfcq2+vH4UbOKQ4bYrd0a7UZ4vEc1QGihto2LkUbmf96Wf9rjOrVdLuxvXQN0Ui2fcpfiXMsfmlkiGOobiVueZcdE7lV5P8cZI2EQ5wqOqm9wvjOW9Two5mrV91gUWiZCITe5+sUxotqx7cgeqSL3sBDQ1pSZmXCbOAauvR1Fwag7RWbzzcKvu6555wlw1/akjna+ASJ2dFMxYdNc0nrHnhihLm98YDuCWKL4T2f040IdKCovFrBhplp6Y+wuGJivSVa+6lteT2r
image=$(docker inspect -f '{{.Config.Image}}' emrys-quickwit-1)
ren=$(docker inspect -f '{{.Config.Image}}' emrys-ren-1)
umask 077
dir=$(mktemp -d)
trap 'docker rm -f quickwit-google > /dev/null 2>&1; docker volume rm quickwit_google > /dev/null 2>&1; rm -rf "$dir"' EXIT
# AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY: Google's S3 interface takes its HMAC keys under those names.
echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 > "$dir/key.env"
# quickwit.io/docs/configuration/storage-config, "Google Cloud Storage"
cat > "$dir/node.yaml" <<'Y'
version: 0.8
listen_address: 0.0.0.0
data_dir: /quickwit/qwdata
storage:
  s3:
    flavor: gcs
    region: us-east1
    endpoint: https://storage.googleapis.com
    force_path_style_access: true
Y
sed 's|^index_id: .*|&\nindex_uri: s3://oubli_search/indexes/entertainment|' "$REPO/deploy/vm/quickwit/indexes/entertainment.yaml" > "$dir/index.yaml"
cp "$REPO/deploy/vm/jobs/google-bucket-test.py" "$dir/test.py"
chmod -R a+rX "$dir"; chmod 600 "$dir/key.env"
start() {
  docker run -d --name quickwit-google --network emrys_default --env-file "$dir/key.env" -v quickwit_google:/quickwit/qwdata \
    -v "$dir/node.yaml:/node.yaml:ro" -v "$dir/index.yaml:/index.yaml:ro" "$image" run --config /node.yaml > /dev/null
}
python() {
  docker run --rm --network emrys_default --user 0 --env-file "$dir/key.env" -v emrys_quickwit_data:/live:ro -v quickwit_google:/copy \
    -v "$dir/test.py:/test.py:ro" --entrypoint python "$ren" /test.py "$1"
}
start
python ready
docker exec quickwit-google quickwit index create --index-config /index.yaml --yes
docker rm -f quickwit-google > /dev/null
python copy
start
python ready
python search
