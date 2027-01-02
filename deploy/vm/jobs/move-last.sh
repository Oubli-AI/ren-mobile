# The move, on the new server, just before the switch: ends the test and brings everything over once more, sign-ins included, so
# that little is left to fetch while Oubli is stopped.
MOVE=all sh -eu "$REPO/deploy/vm/jobs/move-fetch.sh"
