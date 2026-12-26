import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const isWin = process.platform === "win32";
const root = resolve(import.meta.dirname, "..", "..");
const shScript = join(root, "scripts", "smoke", "smoke-launch.sh");
const psScript = join(root, "scripts", "smoke", "smoke-launch.ps1");

const pwshAvailable =
  spawnSync("pwsh", ["-NoProfile", "-Command", "exit 0"], { stdio: "ignore" })
    .status === 0;

// Unique sleep duration so the leftover-process check cannot match unrelated sleepers.
const sleepTag = `30.${Date.now() % 100000}`;
// Windows equivalent: a unique ping -w value that shows up in the process command line.
const winPingTag = String(40000 + (Date.now() % 10000));

let dir = "";

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "shir-smoke-"));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

type StubKind =
  | "ready"
  | "nomarker"
  | "exit3"
  | "sleep"
  | "envecho"
  | "bigLog"
  | "nonexec"
  | "ignoreTerm"
  | "lowercase";

// Payload printed after the marker by the bigLog stub: 3000 CRLF lines of 100 x
// (303 000 bytes), none equal to SHIR_READY.
function bigLogPayload(): string {
  return `${"x".repeat(100)}\r\n`.repeat(3000);
}

function stub(kind: StubKind): string {
  if (kind === "nonexec" && isWin) {
    // Windows has no exec bit: an existing file that CreateProcess cannot launch
    // drives the Start-Process catch in smoke-launch.ps1 (not the Test-Path guard).
    const txt = join(dir, "nonexec.txt");
    writeFileSync(txt, "not a program\r\n");
    return txt;
  }
  const path = join(dir, isWin ? `${kind}.cmd` : `${kind}.sh`);
  const posix: Record<StubKind, string> = {
    ready: "echo SHIR_READY\nexit 0",
    nomarker: "echo hello\nexit 0",
    exit3: "echo SHIR_READY\nexit 3",
    sleep: `exec sleep ${sleepTag}`,
    envecho: 'echo "SHIR_SMOKE=$SHIR_SMOKE"\nexit 0',
    bigLog:
      "echo SHIR_READY\nhead -c 300000 /dev/zero | tr '\\0' x\necho\nexit 0",
    nonexec: "echo SHIR_READY\nexit 0",
    ignoreTerm: "trap '' TERM\nwhile :; do sleep 1; done",
    lowercase: "echo shir_ready\nexit 0",
  };
  const win: Record<StubKind, string> = {
    ready: "echo SHIR_READY\r\nexit /b 0",
    nomarker: "echo hello\r\nexit /b 0",
    exit3: "echo SHIR_READY\r\nexit /b 3",
    sleep: `ping -n 31 -w ${winPingTag} 127.0.0.1 >NUL`,
    envecho: "echo SHIR_SMOKE=%SHIR_SMOKE%\r\nexit /b 0",
    bigLog: `echo SHIR_READY\r\ntype "${join(dir, "biglog.txt")}"\r\nexit /b 0`,
    nonexec: "echo SHIR_READY\r\nexit /b 0",
    ignoreTerm: "exit /b 0", // POSIX-only case; never generated on Windows
    lowercase: "echo shir_ready\r\nexit /b 0",
  };
  if (isWin) {
    if (kind === "bigLog")
      writeFileSync(join(dir, "biglog.txt"), bigLogPayload());
    writeFileSync(path, `@echo off\r\n${win[kind]}\r\n`);
  } else {
    writeFileSync(path, `#!/bin/sh\n${posix[kind]}\n`);
    chmodSync(path, kind === "nonexec" ? 0o644 : 0o755);
  }
  return path;
}

interface Result {
  status: number | null;
  out: string;
  ms: number;
}

type Runner = (binary: string | null, timeoutSec?: number) => Result;

function finish(start: number, r: ReturnType<typeof spawnSync>): Result {
  return {
    status: r.status,
    out: `${r.stdout?.toString() ?? ""}${r.stderr?.toString() ?? ""}`,
    ms: Date.now() - start,
  };
}

const runBash: Runner = (binary, timeoutSec) => {
  const start = Date.now();
  const env = { ...process.env };
  if (timeoutSec !== undefined) env.SMOKE_TIMEOUT = String(timeoutSec);
  const r = spawnSync(
    "bash",
    binary === null ? [shScript] : [shScript, binary],
    {
      env,
      timeout: 30_000,
    },
  );
  return finish(start, r);
};

const runPwsh: Runner = (binary, timeoutSec) => {
  const start = Date.now();
  const args = ["-NoProfile", "-File", psScript];
  if (binary !== null) args.push("-Binary", binary);
  if (timeoutSec !== undefined) args.push("-TimeoutSec", String(timeoutSec));
  return finish(start, spawnSync("pwsh", args, { timeout: 30_000 }));
};

function sleeperAlive(): boolean {
  if (isWin) {
    const q = spawnSync(
      "powershell",
      [
        "-NoProfile",
        "-Command",
        `if (Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'PING.EXE' -and $_.CommandLine -like '*-w ${winPingTag} *' }) { exit 1 } else { exit 0 }`,
      ],
      { timeout: 30_000 },
    );
    return q.status === 1;
  }
  return spawnSync("pgrep", ["-f", `sleep ${sleepTag}`]).status === 0;
}

function cases(run: Runner): void {
  it("a: marker then exit 0 passes", () => {
    const r = run(stub("ready"));
    expect(r.status).toBe(0);
    expect(r.out).toContain("smoke: PASS");
  }, 20_000);

  it("b: exit 0 without marker fails", () => {
    const r = run(stub("nomarker"));
    expect(r.status).toBe(1);
    expect(r.out).toContain("no SHIR_READY marker");
  }, 20_000);

  it("c: marker then exit 3 fails with the exit code", () => {
    const r = run(stub("exit3"));
    expect(r.status).toBe(1);
    expect(r.out).toContain("exit 3");
  }, 20_000);

  it("d: hung stub is killed on timeout", () => {
    const r = run(stub("sleep"), 2);
    expect(r.status).toBe(1);
    expect(r.out).toContain("timeout");
    expect(r.ms).toBeLessThan(10_000);
    expect(sleeperAlive()).toBe(false);
  }, 20_000);

  it("e: no argument exits 2", () => {
    const r = run(null);
    expect(r.status).toBe(2);
    expect(r.out).toContain("usage:");
  }, 20_000);

  it("f: stub observes SHIR_SMOKE=1", () => {
    const r = run(stub("envecho"));
    expect(r.status).toBe(1); // no marker, so the log tail is printed
    expect(r.out).toContain("SHIR_SMOKE=1");
  }, 20_000);

  it("g: large log after the marker still passes", () => {
    const r = run(stub("bigLog"));
    expect(r.status).toBe(0);
    expect(r.out).toContain("smoke: PASS");
  }, 60_000);

  it("h: non-executable binary exits 2", () => {
    const r = run(stub("nonexec"));
    expect(r.status).toBe(2);
    expect(r.out).toContain("usage:");
  }, 20_000);

  // POSIX-only: a hang that ignores SIGTERM is still reported as a timeout, not as
  // the SIGKILL exit status (bash: timeout -k 5 => rc 137 after about 7 s).
  it.skipIf(isWin)(
    "i: SIGTERM-ignoring hang is reported as timeout",
    () => {
      const r = run(stub("ignoreTerm"), 2);
      expect(r.status).toBe(1);
      expect(r.out).toContain("smoke: FAIL - timeout");
    },
    20_000,
  );

  it("j: lowercase marker is not accepted", () => {
    const r = run(stub("lowercase"));
    expect(r.status).toBe(1);
    expect(r.out).toContain("smoke: FAIL - no SHIR_READY marker");
  }, 20_000);
}

describe.skipIf(isWin)("smoke-launch.sh", () => {
  cases(runBash);
});

// A PATH holding only the tools the script and its stubs need, never timeout or
// gtimeout, so the perl alarm fallback is exercised.
function noTimeoutPath(): string | null {
  const bin = join(dir, "notimeout-bin");
  mkdirSync(bin, { recursive: true });
  for (const tool of [
    "bash",
    "sh",
    "env",
    "mktemp",
    "rm",
    "tr",
    "grep",
    "tail",
    "head",
    "sleep",
    "perl",
    "cat",
  ]) {
    const found = spawnSync("bash", ["-c", `command -v ${tool}`])
      .stdout.toString()
      .trim();
    if (found === "") return null;
    try {
      symlinkSync(found, join(bin, tool));
    } catch {
      /* already linked */
    }
  }
  return bin;
}

describe.skipIf(isWin)("smoke-launch.sh without GNU timeout", () => {
  const run = (binary: string, sec?: number): Result => {
    const start = Date.now();
    const bin = noTimeoutPath();
    if (bin === null) throw new Error("required tools missing");
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: bin };
    if (sec !== undefined) env.SMOKE_TIMEOUT = String(sec);
    return finish(
      start,
      spawnSync(join(bin, "bash"), [shScript, binary], {
        env,
        timeout: 30_000,
      }),
    );
  };
  it("passes a ready stub via the perl fallback", () => {
    const bin = noTimeoutPath() ?? "/nonexistent";
    const probe = spawnSync(
      join(bin, "bash"),
      ["-c", "command -v timeout || command -v gtimeout"],
      { env: { PATH: bin } },
    );
    expect(probe.status).not.toBe(0);
    const r = run(stub("ready"));
    expect(r.status).toBe(0);
    expect(r.out).toContain("smoke: PASS");
  }, 20_000);
  it("reports a hung stub as timeout and kills it", () => {
    const r = run(stub("sleep"), 2);
    expect(r.status).toBe(1);
    expect(r.out).toContain("smoke: FAIL - timeout");
    expect(r.ms).toBeLessThan(10_000);
    expect(sleeperAlive()).toBe(false);
  }, 20_000);
  it("escalates to KILL when the hung stub ignores TERM", () => {
    const path = stub("ignoreTerm");
    try {
      const r = run(path, 2);
      expect(r.status).toBe(1);
      expect(r.out).toContain("smoke: FAIL - timeout");
      // 2 s limit plus the 5 s grace: TERM alone did not end the stub.
      expect(r.ms).toBeGreaterThanOrEqual(6_500);
      expect(r.ms).toBeLessThan(15_000);
      expect(spawnSync("pgrep", ["-f", path]).status).toBe(1);
    } finally {
      spawnSync("pkill", ["-KILL", "-f", path]);
    }
  }, 40_000);
  it("kills the grandchildren of a hung stub that ignores TERM", () => {
    const marker = `shir-grandchild-${process.pid}-${Date.now()}`;
    const pgrep = spawnSync("bash", ["-c", "command -v pgrep"])
      .stdout.toString()
      .trim();
    const path = join(dir, "grandchild.sh");
    writeFileSync(
      path,
      [
        "#!/bin/sh",
        "trap '' TERM",
        `bash -c 'exec -a ${marker} sleep 300' &`,
        "sleep 1",
        `${pgrep} -f '^${marker}' >/dev/null && echo GRANDCHILD_UP`,
        "wait",
        "",
      ].join("\n"),
    );
    chmodSync(path, 0o755);
    try {
      const r = run(path, 2);
      expect(r.status).toBe(1);
      expect(r.out).toContain("smoke: FAIL - timeout");
      // Precondition: the grandchild was running before the limit expired.
      expect(r.out).toContain("GRANDCHILD_UP");
      expect(spawnSync("pgrep", ["-f", marker]).status).toBe(1);
    } finally {
      spawnSync("pkill", ["-KILL", "-f", marker]);
    }
  }, 40_000);
  // A stub that starts a grandchild named `marker` (running `setup` first) and
  // waits for it; it reports GRANDCHILD_UP once the grandchild is running.
  function parentStub(name: string, marker: string, setup: string): string {
    const pgrep = spawnSync("bash", ["-c", "command -v pgrep"])
      .stdout.toString()
      .trim();
    const path = join(dir, name);
    writeFileSync(
      path,
      [
        "#!/bin/sh",
        `bash -c '${setup}exec -a ${marker} sleep 300' &`,
        "sleep 1",
        `${pgrep} -f '^${marker}' >/dev/null && echo GRANDCHILD_UP`,
        "wait",
        "",
      ].join("\n"),
    );
    chmodSync(path, 0o755);
    return path;
  }
  async function until(ok: () => boolean, ms: number): Promise<boolean> {
    const end = Date.now() + ms;
    while (!ok()) {
      if (Date.now() > end) return false;
      await new Promise((done) => setTimeout(done, 100));
    }
    return true;
  }
  it("ends the whole group with TERM alone at the limit", () => {
    const marker = `shir-term-group-${process.pid}-${Date.now()}`;
    const path = parentStub("termgroup.sh", marker, "");
    try {
      const r = run(path, 2);
      expect(r.status).toBe(1);
      expect(r.out).toContain("smoke: FAIL - timeout");
      expect(r.out).toContain("GRANDCHILD_UP");
      // No KILL escalation was needed (that would take 2 s + 5 s).
      expect(r.ms).toBeLessThan(6_500);
      expect(spawnSync("pgrep", ["-f", marker]).status).toBe(1);
    } finally {
      spawnSync("pkill", ["-KILL", "-f", marker]);
    }
  }, 40_000);
  it.each([
    ["INT", 130],
    ["TERM", 143],
    ["HUP", 129],
  ] as const)(
    "forwards %s to the group, then KILLs what survives",
    async (sig, code) => {
      const marker = `shir-forward-${sig}-${process.pid}-${Date.now()}`;
      // Only the grandchild ignores the signal, so it outlives the direct child.
      const path = parentStub(`forward-${sig}.sh`, marker, `trap "" ${sig}; `);
      const bin = noTimeoutPath();
      if (bin === null) throw new Error("required tools missing");
      const wrapper = spawn(join(bin, "bash"), [shScript, path], {
        env: { ...process.env, PATH: bin, SMOKE_TIMEOUT: "60" },
      });
      let out = "";
      wrapper.stdout.on("data", (d: Buffer) => (out += d.toString()));
      const closed = new Promise<number | null>((done) =>
        wrapper.on("close", done),
      );
      const running = (): boolean =>
        spawnSync("pgrep", ["-f", `^${marker}`]).status === 0;
      try {
        expect(await until(running, 5_000)).toBe(true);
        const perl = spawnSync("pgrep", [
          "-P",
          String(wrapper.pid),
          "-x",
          "perl",
        ])
          .stdout.toString()
          .trim();
        expect(perl).toMatch(/^\d+$/);
        process.kill(Number(perl), `SIG${sig}`);
        expect(await until(() => !running(), 10_000)).toBe(true);
        expect(await closed).toBe(1);
        expect(out).toContain(`smoke: FAIL - exit ${code}`);
      } finally {
        spawnSync("pkill", ["-KILL", "-f", marker]);
        spawnSync("pkill", ["-KILL", "-f", path]);
        wrapper.kill("SIGKILL");
      }
    },
    40_000,
  );
  it("keeps the exit-code and marker semantics", () => {
    expect(run(stub("exit3")).out).toContain("exit 3");
    expect(run(stub("nomarker")).out).toContain("no SHIR_READY marker");
  }, 20_000);
});

describe.skipIf(!pwshAvailable)("smoke-launch.ps1", () => {
  cases(runPwsh);
});

describe("bigLogPayload", () => {
  it("is at least 300000 bytes with no SHIR_READY line", () => {
    const payload = bigLogPayload();
    expect(Buffer.byteLength(payload)).toBeGreaterThanOrEqual(300_000);
    expect(payload.includes("SHIR_READY")).toBe(false);
  });
});
