#!/bin/bash
# Installs the AFTERHOURS game server on Ubuntu 24.04 (Arm or x86). Run as root; safe to run again.
#   curl -fsSL https://raw.githubusercontent.com/69kyoo/AFTERHOURS/main/deploy/install.sh | sudo bash -s -- play.example.com
# Settings: CLIENT_ORIGINS (sites allowed to use the server), REF (branch).
set -euo pipefail

main() {
  local domain=${1:?Give the address of the server, for example: install.sh play.example.com}
  local origins=${CLIENT_ORIGINS:-https://ps2.vendordeb.hu} ref=${REF:-main} repo=${REPO:-https://github.com/69kyoo/AFTERHOURS.git}
  local app=/opt/afterhours
  export HOME=/root DEBIAN_FRONTEND=noninteractive
  [ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
  [[ $domain =~ ^[A-Za-z0-9.-]+$ ]] || { echo "Not a valid address: $domain"; exit 1; }

  echo "== Packages"
  local apt="apt-get -o DPkg::Lock::Timeout=600 -yq"
  $apt update
  $apt install ca-certificates curl git gnupg xz-utils
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  $apt update
  $apt install caddy

  echo "== Node 24"
  local arch tmp file
  case $(uname -m) in aarch64) arch=arm64 ;; x86_64) arch=x64 ;; *) echo "Unsupported processor"; exit 1 ;; esac
  tmp=$(mktemp -d)
  curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt -o "$tmp/sums"
  file=$(grep -oE "node-v[0-9.]+-linux-$arch\.tar\.xz" "$tmp/sums")
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " $file\$" sums | sha256sum -c -)
  rm -rf /opt/node && mkdir /opt/node
  tar -xJf "$tmp/$file" -C /opt/node --strip-components=1
  rm -rf "$tmp"
  export PATH=/opt/node/bin:$PATH

  echo "== Game server"
  id afterhours >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin afterhours
  [ -d $app/.git ] || git clone -q "$repo" $app
  git -C $app fetch -q origin "$ref"
  git -C $app checkout -q --force -B deployed FETCH_HEAD
  (cd $app && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)

  cat > /etc/afterhours.env <<EOF
NODE_ENV=production
PORT=2567
TRUST_PROXY=1
DB_FILE=/var/lib/afterhours/afterhours.db
CLIENT_ORIGINS=$origins
EOF
  cat > /etc/systemd/system/afterhours.service <<EOF
[Unit]
Description=AFTERHOURS game server
Wants=network-online.target
After=network-online.target
[Service]
User=afterhours
WorkingDirectory=$app
EnvironmentFile=/etc/afterhours.env
ExecStart=/opt/node/bin/node --import tsx server/index.ts
StateDirectory=afterhours
StateDirectoryMode=0700
Restart=always
RestartSec=3
TimeoutStopSec=20
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOF
  cat > /etc/systemd/system/afterhours-nightly.service <<EOF
[Unit]
Description=Back up and update AFTERHOURS
[Service]
Type=oneshot
Environment=REF=$ref
ExecStart=/bin/bash $app/deploy/nightly.sh
EOF
  cat > /etc/systemd/system/afterhours-nightly.timer <<EOF
[Unit]
Description=Back up and update AFTERHOURS every night
[Timer]
OnCalendar=*-*-* 04:30:00 Europe/Budapest
Persistent=true
[Install]
WantedBy=timers.target
EOF
  printf '%s {\n\treverse_proxy 127.0.0.1:2567\n}\n' "$domain" > /etc/caddy/Caddyfile

  echo "== Firewall"
  # Oracle's Ubuntu images reject everything except SSH, apart from the cloud firewall.
  if command -v iptables >/dev/null; then
    local rule
    for rule in "tcp --dport 80" "tcp --dport 443" "udp --dport 443"; do
      iptables -C INPUT -p $rule -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -p $rule -j ACCEPT
    done
    if command -v netfilter-persistent >/dev/null; then netfilter-persistent save; fi
  fi

  echo "== Start"
  systemctl daemon-reload
  systemctl enable -q afterhours caddy
  systemctl enable -q --now afterhours-nightly.timer
  systemctl restart afterhours caddy
  local i
  for i in $(seq 60); do
    if curl -fs http://127.0.0.1:2567/api/health >/dev/null; then echo "Game server is running. Address: https://$domain"; return; fi
    sleep 1
  done
  journalctl -u afterhours -n 40 --no-pager
  echo "The game server did not start."; exit 1
}
main "$@"
exit
