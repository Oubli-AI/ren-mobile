# Joins a round table in the server's Oubli window as Oubli's test account, listens, speaks one recorded question into the
# window's microphone, listens again and leaves. Prints what the room says and pictures of it (base64 JPEG). The sign-in
# travels encrypted to the server's own key (secret-key.sh). It stops when someone else is signed in to the window.
run='four-day work week'
sealed=WJarnmNj6HD0m6/xPdrPowl+2irXnccwecEQYgRa/ELwYTQJ/Vx3KkU/IYwQOmWLVUQVy3gS9U+CqThj5teSbdvvZV0LQYHm8guJ6SqCn2Yon/KJ15Iwxm2AqGzgBSwvOI48iyB4xHdG1H3r9unBRDGEev6BvJf9/HjfMtHVMx9hcjpuMQNuq27Aj4jFFvyugXffixC71LIpZBjQyCavMhltqjrA+j6FNMD4tfskdkjGzVcnjXGtTbA9sC+Q8Demt2KY5I0aq7crSbDL3viUAiAaTQ+Bp16rNNzBQoem9S8oGSGqEHERy27cJ5SyaawzCm5Qv+nk+HQS4yjraJmMKjRsTI0SDqUefXgcQin3BFsLWFQeSjKsDc3wgOzmWLFXFCSjN3g5JEosgDUINkZv6kZ7R6Qqx4p7EKSm8Kn2AgXyZo9cziRu+wzVVxlFcvOkw6EtUPYSEhqgqmaErVT/gnp8gpdyNxCLgEhYto6ZrYIygEG9F6mRUo9wcEt5Ggb8
umask 077
account=$(echo "$sealed" | base64 -d | openssl pkeyutl -decrypt -inkey /etc/oubli-deploy/secret.pem -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256)
export OUBLI_EMAIL="${account%% *}" OUBLI_PASSWORD="${account#* }" OUBLI_RUN="$run"
QUESTION=$(base64 -w0 "$REPO/deploy/vm/jobs/window-room.ogg")
export QUESTION
docker exec -i -e OUBLI_EMAIL -e OUBLI_PASSWORD -e OUBLI_RUN -e QUESTION emrys-ren-1 python - < "$REPO/deploy/vm/jobs/window-room.py"
