#!/bin/bash
# The owner pastes one line in Google's Cloud Shell (the >_ button of the Google Cloud app):
#   c=<commit>; curl -fsSL https://raw.githubusercontent.com/Oubli-AI/ren-mobile/$c/deploy/vm/host/google-machine.sh | bash -s <machine> <disk GB> $c
# It makes that Compute Engine machine ready to be Oubli's server with Google's own settings (the page of each is beside
# it, under docs.cloud.google.com), and starts it on that commit's first-start.sh. Run again, it skips what is already so.
set -euo pipefail

vm=$1
want_gb=$2
commit=$3
export CLOUDSDK_CORE_DISABLE_PROMPTS=1

machine() { gcloud compute instances describe "$vm" --format="value($1)"; }
stopped() { echo "STOPPED: $1 Nothing was changed."; exit 1; }

main() {
  echo "Looking for $vm in your Google projects..."
  local project zone=""
  for project in $(gcloud projects list --format='value(projectId)'); do
    zone=$(gcloud compute instances list --project="$project" --filter="name=$vm" --format='value(zone.basename())' 2> /dev/null) || zone=""
    [ -z "$zone" ] || break
  done
  [ -n "$zone" ] || stopped "no machine called $vm in the projects this Google login sees."
  export CLOUDSDK_CORE_PROJECT=$project CLOUDSDK_COMPUTE_ZONE=$zone CLOUDSDK_COMPUTE_REGION=${zone%-*}

  # Who pays (sdk/gcloud/reference/billing). Google switches the machines of a closed billing account off.
  local payer open
  payer=$(gcloud billing projects describe "$project" --format='value(billingAccountName.basename())') || payer=unknown
  open=$(gcloud billing accounts describe "$payer" --format='value(open)') || open=unknown
  echo "Project $project, paid by billing account $payer (open: $open)"
  [ "$open" != False ] || stopped "that billing account is closed, so Google can switch the machine off."
  [ "$(machine scheduling.provisioningModel)" != SPOT ] || stopped "this is a Spot machine, which Google may stop at any time."
  local system
  system=$(machine 'disks[0].licenses[0].basename()')
  case "$system" in debian-* | ubuntu-* | "") ;; *) stopped "its system is $system; first-start.sh knows Debian and Ubuntu." ;; esac

  local address network disk
  address=$(machine 'networkInterfaces[0].accessConfigs[0].natIP')
  network=$(machine 'networkInterfaces[0].network.basename()')
  disk=$(machine 'disks[0].source.basename()')

  echo "1/6 Keeping its address, $address"  # vpc/docs/reserve-static-external-ip-address#promote_ephemeral_ip
  [ -n "$(gcloud compute addresses list --filter="address=$address" --format='value(name)')" ] \
    || gcloud compute addresses create oubli --addresses="$address" --region="$CLOUDSDK_COMPUTE_REGION"

  echo "2/6 Opening the web ports"  # firewall/docs/using-firewalls
  gcloud compute firewall-rules describe oubli-web > /dev/null 2>&1 \
    || gcloud compute firewall-rules create oubli-web --network="$network" --allow=tcp:80,tcp:443,udp:443 --target-tags=oubli-web
  gcloud compute instances add-tags "$vm" --tags=oubli-web

  echo "3/6 Guarding the machine and its disk against deletion"  # compute/docs/instances/preventing-accidental-vm-deletion
  gcloud compute instances update "$vm" --deletion-protection
  gcloud compute instances set-disk-auto-delete "$vm" --disk="$disk" --no-auto-delete

  echo "4/6 A copy of the disk every day, kept 14 days"  # compute/docs/disks/scheduled-snapshots
  gcloud compute resource-policies describe oubli-daily --region="$CLOUDSDK_COMPUTE_REGION" > /dev/null 2>&1 \
    || gcloud compute resource-policies create snapshot-schedule oubli-daily --region="$CLOUDSDK_COMPUTE_REGION" \
      --daily-schedule --start-time=11:00 --max-retention-days=14 --on-source-disk-delete=keep-auto-snapshots \
      --storage-location="$CLOUDSDK_COMPUTE_REGION"
  [[ $(gcloud compute disks describe "$disk" --format='value(resourcePolicies)') == *oubli-daily* ]] \
    || gcloud compute disks add-resource-policies "$disk" --resource-policies=oubli-daily

  echo "5/6 Taking away the machine's own key to your Google account, and growing its disk to $want_gb GB"
  gcloud compute instances stop "$vm"
  gcloud compute instances set-service-account "$vm" --no-service-account --no-scopes  # compute/docs/instances/change-service-account
  [ "$(gcloud compute disks describe "$disk" --format='value(sizeGb)')" -ge "$want_gb" ] \
    || gcloud compute disks resize "$disk" --size="$want_gb"  # compute/docs/disks/resize-persistent-disk

  echo "6/6 Starting it; it sets itself up"  # compute/docs/instances/startup-scripts/linux
  gcloud compute instances add-metadata "$vm" --metadata=oubli-payer="$payer",startup-script='#!/bin/sh
set -e
[ ! -e /etc/oubli-deploy/first-start-done ] || exit 0
until apt-get -q update; do sleep 10; done
DEBIAN_FRONTEND=noninteractive apt-get -q -o DPkg::Lock::Timeout=600 install -y ca-certificates curl git
repo=/opt/oubli-deploy/ren-mobile
[ -d "$repo/.git" ] || git clone -q https://github.com/Oubli-AI/ren-mobile "$repo"
git -C "$repo" checkout -q --detach '"$commit"'
sh "$repo/deploy/vm/host/first-start.sh"'
  gcloud compute instances start "$vm"

  echo
  echo "DONE on Google's side. The machine is setting itself up, about 5 minutes. You can close this."
}

# A pipe gives bash this script on its input, which gcloud must not read from.
main < /dev/null
