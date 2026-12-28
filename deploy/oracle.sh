#!/bin/bash
# Creates the free AFTERHOURS server. Run in Oracle Cloud Shell; safe to run again, it continues where it stopped.
#   curl -fsSL https://raw.githubusercontent.com/69kyoo/AFTERHOURS/main/deploy/oracle.sh | bash -s -- play.example.com
# Uses only the Always Free allowance: 2 Arm cores and a 50 GB disk. 2 GB of memory is plenty for the game,
# and Oracle may take back servers that use under 20% of their processor, network and memory, so bigger is not better.
set -euo pipefail

{ # read the whole script before running any of it

domain=${1:?Give the address of the server, for example: oracle.sh play.example.com}
[[ $domain =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Not a valid address: $domain"; exit 1; }
: "${OCI_TENANCY:?Run this in Oracle Cloud Shell}"
c=(--compartment-id "$OCI_TENANCY")
name=afterhours

# Prints the value of a query, or nothing if there is none.
get() { local q=$1 v; shift; v=$(oci "$@" --query "$q" --raw-output </dev/null 2> >(grep -v 'Query returned empty' >&2)); [ "$v" = null ] || echo "$v"; }

# Always Free servers exist only in the home region.
home=$(get 'data[?"is-home-region"]."region-name" | [0]' iam region-subscription list)
export OCI_CLI_REGION=$home
echo "Region: $home"

live='data[?"lifecycle-state"==`AVAILABLE`]'
vcn=$(get "$live.id | [0]" network vcn list "${c[@]}" --display-name $name)
[ -n "$vcn" ] || vcn=$(get data.id network vcn create "${c[@]}" --display-name $name --cidr-blocks '["10.0.0.0/16"]' --wait-for-state AVAILABLE)
gw=$(get "$live.id | [0]" network internet-gateway list "${c[@]}" --vcn-id "$vcn")
[ -n "$gw" ] || gw=$(get data.id network internet-gateway create "${c[@]}" --vcn-id "$vcn" --display-name $name --is-enabled true --wait-for-state AVAILABLE)
rt=$(get 'data."default-route-table-id"' network vcn get --vcn-id "$vcn")
sl=$(get 'data."default-security-list-id"' network vcn get --vcn-id "$vcn")
oci network route-table update --rt-id "$rt" --force --route-rules "[{\"destination\":\"0.0.0.0/0\",\"destinationType\":\"CIDR_BLOCK\",\"networkEntityId\":\"$gw\"}]" </dev/null >/dev/null
port() { echo "{\"source\":\"0.0.0.0/0\",\"protocol\":\"$1\",\"isStateless\":false,\"$2\":{\"destinationPortRange\":{\"min\":$3,\"max\":$3}}}"; }
oci network security-list update --security-list-id "$sl" --force \
  --ingress-security-rules "[$(port 6 tcpOptions 22),$(port 6 tcpOptions 80),$(port 6 tcpOptions 443),$(port 17 udpOptions 443)]" \
  --egress-security-rules '[{"destination":"0.0.0.0/0","protocol":"all","isStateless":false}]' </dev/null >/dev/null
subnet=$(get "$live.id | [0]" network subnet list "${c[@]}" --vcn-id "$vcn")
[ -n "$subnet" ] || subnet=$(get data.id network subnet create "${c[@]}" --vcn-id "$vcn" --display-name $name --cidr-block 10.0.0.0/24 --wait-for-state AVAILABLE)
echo "Network ready"

find_vm() { get 'data[?contains([`PROVISIONING`,`STARTING`,`RUNNING`], "lifecycle-state")].id | [0]' compute instance list "${c[@]}" --display-name $name; }
vm=$(find_vm)
if [ -z "$vm" ]; then
  image=$(get 'data[?!contains("display-name", `Minimal`)].id | [0]' compute image list "${c[@]}" --operating-system "Canonical Ubuntu" --operating-system-version 24.04 --shape VM.Standard.A1.Flex --sort-by TIMECREATED --sort-order DESC)
  [ -n "$image" ] || { echo "Oracle offers no Ubuntu 24.04 image here."; exit 1; }
  # A key kept in Cloud Shell, only for looking at problems: ssh -i ~/.ssh/afterhours ubuntu@ADDRESS
  mkdir -p ~/.ssh; [ -f ~/.ssh/$name ] || ssh-keygen -q -t ed25519 -N '' -C $name -f ~/.ssh/$name
  boot=$(mktemp) log=$(mktemp)
  printf '#!/bin/bash\ncurl -fsSL --retry 10 --retry-all-errors https://raw.githubusercontent.com/69kyoo/AFTERHOURS/main/deploy/install.sh | bash -s -- %s\n' "$domain" > "$boot"
  zones=$(oci iam availability-domain list "${c[@]}" --query 'join(`\n`, data[].name)' --raw-output </dev/null)
  while [ -z "$vm" ]; do
    for zone in $zones; do
      echo "Creating the server in $zone"
      if oci --no-retry compute instance launch "${c[@]}" --display-name $name --availability-domain "$zone" --subnet-id "$subnet" --image-id "$image" \
        --shape VM.Standard.A1.Flex --shape-config '{"ocpus":2,"memoryInGBs":2}' --boot-volume-size-in-gbs 50 --assign-public-ip true \
        --ssh-authorized-keys-file ~/.ssh/$name.pub --user-data-file "$boot" </dev/null >"$log" 2>&1; then vm=$(find_vm); break; fi
      grep -qiE 'out of (host )?capacity|TooManyRequests' "$log" || { cat "$log"; echo "Oracle refused to create the server. The reason is above."; exit 1; }
    done
    [ -n "$vm" ] || { echo "No free servers in stock right now. Trying again in a minute (Ctrl+C stops; you can run this again any time)."; sleep "${RETRY:-60}"; }
  done
fi

ip=
for _ in $(seq 60); do
  ip=$(get 'data[0]."public-ip"' compute instance list-vnics --instance-id "$vm" 2>/dev/null || true)
  [ -z "$ip" ] || break
  sleep "${POLL:-5}"
done
[ -n "$ip" ] || { echo "The server has no address yet. Run this again in a few minutes."; exit 1; }
cat <<EOF

The server exists and is installing the game now (about 5 minutes).
Add this record where the domain's DNS is managed:

    Type: A     Name: $domain     Value: $ip

EOF
exit
}
