#!/usr/bin/env bash
# Sets up the olostep-wrapped server (Ubuntu 24.04 arm64 on EC2). Runs once as the instance's user data,
# and is safe to re-run as root to apply changes: sudo bash /opt/olostep-wrapped/current/deploy/bootstrap.sh
# The repo is public: nothing secret belongs here. Secrets come from Parameter Store at each deploy.
set -euxo pipefail
export DEBIAN_FRONTEND=noninteractive
base=/opt/olostep-wrapped

# Node 24 (same as CI) and Caddy from their official apt repositories; the AWS CLI reads the secrets.
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --batch --yes --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y nodejs caddy git
snap install aws-cli --classic

# The app builds and runs as this user, never as root.
id wrapped &>/dev/null || useradd --system --home-dir "$base" --shell /usr/sbin/nologin wrapped
install -d -o wrapped -g wrapped -m 755 "$base" "$base/releases"
install -d -o wrapped -g wrapped -m 700 "$base/.ssh"
# Read-only deploy key for fetching the repo; only its public half leaves this machine.
[[ -f $base/.ssh/id_ed25519 ]] || sudo -u wrapped ssh-keygen -q -t ed25519 -N '' -C olostep-wrapped-server -f "$base/.ssh/id_ed25519"
# GitHub's published host key (api.github.com/meta), so the first fetch can't be intercepted.
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' >"$base/.ssh/known_hosts"
chown wrapped:wrapped "$base/.ssh/known_hosts"

# One Next.js process per CPU core (a Node process uses about one core); Caddy spreads requests across them.
ports=$(seq -s ' ' 3001 $((3000 + $(nproc))))
echo "PORTS=\"$ports\"" >/etc/default/olostep-wrapped

cat >/etc/systemd/system/olostep-wrapped@.service <<'EOF'
[Unit]
Description=olostep-wrapped (Next.js) on port %i
After=network-online.target

[Service]
User=wrapped
WorkingDirectory=/opt/olostep-wrapped/current
EnvironmentFile=/etc/olostep-wrapped.env
Environment=NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start --port %i --hostname 127.0.0.1
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/opt/olostep-wrapped

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
for p in $ports; do systemctl enable "olostep-wrapped@$p"; done

upstreams=$(printf '127.0.0.1:%s ' $ports)
cat >/etc/caddy/Caddyfile <<EOF
wrapped.olostep.com {
	encode zstd gzip
	reverse_proxy $upstreams {
		lb_policy least_conn
		# While the app restarts, hold requests until a process answers instead of failing them.
		lb_try_duration 15s
	}
}
EOF
systemctl reload-or-restart caddy

cat >/usr/local/bin/olostep-wrapped-deploy <<'DEPLOY'
#!/usr/bin/env bash
# Deploys one commit: olostep-wrapped-deploy <40-character sha>. Run as root through SSM Run Command
# by the GitHub Actions deploy job. Its output ends up in public Actions logs: never print a secret.
set -euo pipefail
sha=${1:-}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "usage: olostep-wrapped-deploy <40-character commit sha>" >&2; exit 2; }
base=/opt/olostep-wrapped
rel=$base/releases/$sha
source /etc/default/olostep-wrapped # PORTS
units=$(printf 'olostep-wrapped@%s ' $PORTS)
as_app() { sudo -u wrapped -H -- "$@"; }
cd "$base"
exec 9>/run/olostep-wrapped-deploy.lock
flock 9 # one deploy at a time

echo "== Secrets: Parameter Store /olostep-wrapped/prod/* -> /etc/olostep-wrapped.env"
to_env='
import json, re, sys
for p in json.load(sys.stdin)["Parameters"]:
    name, value = p["Name"].rsplit("/", 1)[1], p["Value"]
    # shortcut: refuses values with a single quote or newline instead of escaping them; add escaping if a key ever has one.
    if not re.fullmatch(r"[A-Z_][A-Z0-9_]*", name) or "\x27" in value or "\n" in value:
        sys.exit("Parameter " + p["Name"] + ": name must be UPPER_SNAKE_CASE, value must not contain a single quote or newline")
    print(name + "=\x27" + value + "\x27")
'
new=$(mktemp)
trap 'rm -f "$new"' EXIT
/snap/bin/aws ssm get-parameters-by-path --region us-east-1 --path /olostep-wrapped/prod --recursive --with-decryption --output json |
  python3 -c "$to_env" >"$new"
install -m 640 -o root -g wrapped "$new" /etc/olostep-wrapped.env
echo "names: $(cut -d= -f1 /etc/olostep-wrapped.env | paste -sd ' ')"

if [[ ! -d $rel ]]; then
  echo "== Build $sha"
  rm -rf "$rel.tmp"
  as_app git clone --quiet git@github.com:olostep-api/olostep-wrapped.git "$rel.tmp"
  as_app git -C "$rel.tmp" checkout --quiet --detach "$sha"
  as_app bash -c 'cd "$1" && set -a && . /etc/olostep-wrapped.env && set +a &&
    export NEXT_TELEMETRY_DISABLED=1 && npm ci --no-audit --no-fund --loglevel=error && npm run build' _ "$rel.tmp"
  mv "$rel.tmp" "$rel"
fi

switch() {
  ln -sfn "$1" "$base/current.new" && mv -T "$base/current.new" "$base/current"
  systemctl restart $units
}
healthy() {
  for p in $PORTS; do
    for _ in $(seq 30); do curl -fsS -o /dev/null "http://127.0.0.1:$p/" && continue 2; sleep 1; done
    return 1
  done
}

echo "== Start $sha on ports $PORTS"
prev=$(readlink -f "$base/current" || true)
switch "$rel"
if ! healthy; then
  # App logs stay on the server: they could hold secrets.
  echo "!! $sha did not answer on every port within 30 s. Logs on the server: journalctl -u 'olostep-wrapped@*'" >&2
  if [[ $prev != "$rel" && -d $prev ]]; then
    echo "!! Rolling back to $(basename "$prev")" >&2
    switch "$prev"
    rm -rf "$rel"
  fi
  exit 1
fi

cur=$(readlink -f "$base/current")
ls -1dt "$base"/releases/*/ | tail -n +6 | while read -r d; do [[ ${d%/} == "$cur" ]] || rm -rf "$d"; done
echo "== Live: $sha"
DEPLOY
chmod 755 /usr/local/bin/olostep-wrapped-deploy

set +x
echo "OLOSTEP_WRAPPED_DEPLOY_KEY $(cat "$base/.ssh/id_ed25519.pub")"
echo "OLOSTEP_WRAPPED_BOOTSTRAP_DONE"
