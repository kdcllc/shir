#!/usr/bin/env bash
# Headless launch smoke: runs <binary> with SHIR_SMOKE=1 and requires exit 0 plus a
# line exactly "SHIR_READY" before SMOKE_TIMEOUT seconds (default 120).
# Callers wrap this script in xvfb-run when a display is needed.
set -euo pipefail

if [ "$#" -lt 1 ] || [ ! -f "$1" ] || [ ! -x "$1" ]; then
  echo "usage: smoke-launch.sh <binary>  (env SMOKE_TIMEOUT=seconds, default 120)" >&2
  exit 2
fi

binary="$1"
limit="${SMOKE_TIMEOUT:-120}"
log="$(mktemp)"
trap 'rm -f "$log"' EXIT

# GNU timeout, else Homebrew's gtimeout (macOS), else a portable perl fork/exec
# wrapper that mirrors `timeout -k 5`: TERM at the limit, KILL 5 s later, exit 124.
# The child leads its own process group and both signals go to the whole group.
# INT/TERM/HUP sent to the wrapper are forwarded to the group, KILL follows 5 s
# later if it survives, and the exit status is 128+signal.
# shellcheck disable=SC2016
perl_timeout='
  my $limit = shift;
  my $pid;
  my $expired = 0;
  my $signal = "";
  my $grace = 0;
  local $SIG{ALRM} = sub {
    if ($expired || $signal) { kill "KILL", -$pid; return; }
    $expired = 1;
    kill "TERM", -$pid;
    alarm 5;
  };
  # Installed before fork so no signal is lost: until $pid is set it is only
  # remembered, and forwarded right after the fork.
  $SIG{$_} = sub {
    $signal ||= $_[0];
    return unless $pid;
    alarm 5 unless $expired || $grace++;
    kill $_[0], -$pid;
  } for qw(INT TERM HUP);
  $pid = fork();
  die "fork: $!\n" unless defined $pid;
  if ($pid == 0) {
    $SIG{$_} = "DEFAULT" for qw(INT TERM HUP);
    setpgrp(0, 0);
    kill $signal, $$ if $signal;
    exec @ARGV;
    die "exec: $!\n";
  }
  setpgrp($pid, $pid);
  alarm $limit;
  if ($signal) { $grace = 1; alarm 5; kill $signal, -$pid; }
  while (1) {
    my $r = waitpid($pid, 0);
    last if $r == $pid || ($r == -1 && !$!{EINTR});
  }
  my $status = $?;
  exit 124 if $expired;
  if ($signal) {
    # The child is gone; give the rest of its group until the alarm KILLs it.
    for (1 .. 60) { last unless kill(0, -$pid); select(undef, undef, undef, 0.1); }
    exit(128 + { HUP => 1, INT => 2, TERM => 15 }->{$signal});
  }
  exit($status & 127 ? 128 + ($status & 127) : $status >> 8);
'
if command -v timeout >/dev/null 2>&1; then
  runner=(timeout -k 5 "$limit")
elif command -v gtimeout >/dev/null 2>&1; then
  runner=(gtimeout -k 5 "$limit")
elif command -v perl >/dev/null 2>&1; then
  runner=(perl -e "$perl_timeout" "$limit")
else
  echo "smoke: no timeout, gtimeout or perl available" >&2
  exit 2
fi

start=$SECONDS
rc=0
SHIR_SMOKE=1 "${runner[@]}" "$binary" >"$log" 2>&1 || rc=$?
elapsed=$((SECONDS - start))

reason=""
if [ "$rc" -eq 124 ] || { [ "$rc" -eq 137 ] && [ "$elapsed" -ge "$limit" ]; }; then
  reason="timeout"
elif [ "$rc" -ne 0 ]; then
  reason="exit $rc"
elif ! tr -d '\r' <"$log" | grep -x 'SHIR_READY' >/dev/null; then
  reason="no SHIR_READY marker"
fi

if [ -n "$reason" ]; then
  echo "smoke: FAIL - $reason"
  tail -n 50 "$log"
  exit 1
fi

echo "smoke: PASS (${elapsed}s)"
