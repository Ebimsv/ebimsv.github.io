#!/usr/bin/env bash
set -euo pipefail
umask 077

archive=${1:?Expected a checked release archive}
marker=${2:?Expected the SHA-256 of index.html}
release=${3:?Expected a release ID}
: "${VPS_HOST:?}" "${VPS_PORT:?}" "${VPS_USER:?}" "${VPS_DEPLOY_KEY:?}" "${VPS_KNOWN_HOSTS:?}"
[[ $VPS_HOST =~ ^[a-zA-Z0-9:][a-zA-Z0-9.:-]*$ ]]
[[ $VPS_PORT =~ ^[1-9][0-9]{0,4}$ ]] && (( VPS_PORT <= 65535 ))
[[ $VPS_USER =~ ^[a-z_][a-z0-9_-]*$ && $VPS_USER != root ]]
[[ $release =~ ^[a-f0-9]{40}-[1-9][0-9]{0,19}-[1-9][0-9]{0,9}$ ]]
expected=$(< "$marker")
[[ $expected =~ ^[a-f0-9]{64}$ ]]
read -r digest _ < <(sha256sum "$archive")

identity=$(mktemp -d)
trap 'rm -rf -- "$identity"' EXIT
printf '%s\n' "$VPS_DEPLOY_KEY" > "$identity/key"
printf '%s\n' "$VPS_KNOWN_HOSTS" > "$identity/known_hosts"
unset VPS_DEPLOY_KEY VPS_KNOWN_HOSTS

remote() {
    ssh -F /dev/null -T -o BatchMode=yes -o IdentitiesOnly=yes -o ClearAllForwardings=yes \
        -o StrictHostKeyChecking=yes -o GlobalKnownHostsFile=/dev/null \
        -o "UserKnownHostsFile=$identity/known_hosts" -o ConnectTimeout=10 \
        -o ServerAliveInterval=15 -o ServerAliveCountMax=3 \
        -i "$identity/key" -p "$VPS_PORT" -l "$VPS_USER" -- "$VPS_HOST" "$1"
}

previous=$(remote "publish $release $digest" < "$archive")
[[ $previous == none || $previous =~ ^[a-f0-9]{40}-[1-9][0-9]{0,19}-[1-9][0-9]{0,9}$ ]]

# Include a release-specific query to avoid using a cached check from a prior run.
if status=$(curl -q -fsS --proto '=https' --max-time 15 --max-filesize 8388608 \
    -H 'Cache-Control: no-cache' --output "$identity/home" --write-out '%{http_code}' \
    "https://ebimsv.com/?release-check=$release") &&
    [[ $status == 200 ]] &&
    (cd "$identity" && printf '%s  home\n' "$expected" | sha256sum --check --status); then
    printf 'Verified public release %s\n' "$release"
else
    if remote "rollback $release $previous"; then
        printf 'Public verification failed. Previous release restored.\n' >&2
    else
        printf 'Public verification failed. Rollback requires operator review.\n' >&2
    fi
    exit 1
fi
