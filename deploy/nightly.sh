#!/bin/bash
# Run every night by afterhours-nightly.timer: backs up the database, then installs a newer version if there is one.
# If the new version does not start, the previous one is put back. Backups: /var/lib/afterhours/backups, newest 14 kept.
set -euo pipefail

healthy() { local i; for i in $(seq 30); do curl -fs http://127.0.0.1:2567/api/health >/dev/null && return 0; sleep 1; done; return 1; }
put() { git checkout -q --force -B deployed "$1" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund && systemctl restart afterhours && healthy; }

main() {
  export HOME=/root PATH=/opt/node/bin:$PATH
  local dir=/var/lib/afterhours/backups old new
  install -d -o afterhours -g afterhours -m 700 $dir
  runuser -u afterhours -- /opt/node/bin/node -e '
    const { DatabaseSync } = require("node:sqlite"), [src, out] = process.argv.slice(1), db = new DatabaseSync(src);
    db.exec("PRAGMA busy_timeout = 10000"); db.prepare("VACUUM INTO ?").run(out);
  ' /var/lib/afterhours/afterhours.db "$dir/$(date +%F-%H%M%S-%N).db"
  ls -1 $dir/*.db | head -n -14 | xargs -r rm --
  echo "Backup done"

  cd /opt/afterhours
  git fetch -q origin "${REF:-main}"
  old=$(git rev-parse HEAD) new=$(git rev-parse FETCH_HEAD)
  if [ "$old" = "$new" ]; then echo "Already up to date"; return; fi
  if put "$new"; then echo "Updated to $new"; return; fi
  echo "Version $new did not start, going back to $old"
  put "$old"
  exit 1
}
main "$@"
exit
