# Makes the server's key for receiving secrets (once; root only) and prints its public half. A cloud session encrypts a
# secret to it, and a job that carries only the ciphertext puts the secret in place, so no secret is ever in git or a log.
key=/etc/oubli-deploy/secret.pem
[ -f "$key" ] || { (umask 077 && openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out "$key" 2> /dev/null); }
ls -l "$key"
openssl pkey -in "$key" -pubout
