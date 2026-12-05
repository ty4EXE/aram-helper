import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface LockfileInfo {
  name: string;
  pid: number;
  port: number;
  password: string;
  protocol: string;
}

const COMMON_LOCKFILE_PATHS = [
  "C:\\Riot Games\\League of Legends\\lockfile",
  "D:\\Riot Games\\League of Legends\\lockfile",
  "E:\\Riot Games\\League of Legends\\lockfile",
  "F:\\Riot Games\\League of Legends\\lockfile",
  "C:\\Program Files\\Riot Games\\League of Legends\\lockfile",
  "D:\\Program Files\\Riot Games\\League of Legends\\lockfile",
];

/**
 * Parse Riot LeagueClient lockfile contents:
 * `LeagueClient:<pid>:<port>:<password>:<protocol>`
 */
export function parseLockfileContent(raw: string): LockfileInfo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parts = trimmed.split(":");
  if (parts.length !== 5) return null;

  const [name, pidStr, portStr, password, protocol] = parts;
  if (!name || !password || !protocol) return null;

  const pid = Number(pidStr);
  const port = Number(portStr);
  if (!Number.isInteger(pid) || pid <= 0) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;

  return {
    name,
    pid,
    port,
    password,
    protocol,
  };
}

/**
 * Parse LeagueClientUx.exe command-line arguments as a fallback when lockfile
 * is not found in standard disk locations.
 */
export function parseUxCommandLine(commandLine: string): LockfileInfo | null {
  if (!commandLine) return null;

  const portMatch = /--app-port="?(\d+)"?/i.exec(commandLine);
  const tokenMatch = /--remoting-auth-token="?([^\s"]+)"?/i.exec(commandLine);
  if (!portMatch || !tokenMatch) return null;

  const port = Number(portMatch[1]);
  const password = tokenMatch[1];
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !password) {
    return null;
  }

  const pidMatch = /--app-pid="?(\d+)"?/i.exec(commandLine);
  const parsedPid = pidMatch ? Number(pidMatch[1]) : 0;
  const pid = Number.isInteger(parsedPid) && parsedPid > 0 ? parsedPid : 1;

  return {
    name: "LeagueClient",
    pid,
    port,
    password,
    protocol: "https",
  };
}

async function getLockfilePathsFromRiotInstalls(): Promise<string[]> {
  const programData = process.env.ProgramData || "C:\\ProgramData";
  const installsPath = path.join(programData, "Riot Games", "RiotClientInstalls.json");

  try {
    const raw = await readFile(installsPath, "utf8");
    const parsed = JSON.parse(raw) as {
      associated_client?: Record<string, string>;
    };
    if (!parsed.associated_client || typeof parsed.associated_client !== "object") {
      return [];
    }

    const candidates: string[] = [];
    for (const [clientKey, clientVal] of Object.entries(parsed.associated_client)) {
      if (clientKey) {
        candidates.push(path.join(path.dirname(clientKey), "lockfile"));
      }
      if (typeof clientVal === "string" && clientVal.toLowerCase().includes("league")) {
        candidates.push(path.join(path.dirname(clientVal), "lockfile"));
      }
    }
    return candidates;
  } catch {
    return [];
  }
}

async function findFromUxCommandLine(): Promise<LockfileInfo | null> {
  try {
    const psCommand =
      'Get-CimInstance Win32_Process -Filter "Name=\'LeagueClientUx.exe\'" | Select-Object -ExpandProperty CommandLine';
    const { stdout } = await execFileAsync(
      "powershell",
      ["-NoProfile", "-Command", psCommand],
      { timeout: 4000, windowsHide: true }
    );
    return parseUxCommandLine(stdout);
  } catch {
    return null;
  }
}

/**
 * Vanguard-safe LeagueClient lockfile discovery:
 * 1. Check RiotClientInstalls.json associated_client paths + common install paths.
 * 2. Fallback to LeagueClientUx.exe command line (--app-port / --remoting-auth-token).
 * Never inspects or opens League of Legends.exe.
 */
export async function findLockfile(): Promise<LockfileInfo | null> {
  const installPaths = await getLockfilePathsFromRiotInstalls();
  const seen = new Set<string>();
  const allCandidates: string[] = [];

  for (const candidate of [...installPaths, ...COMMON_LOCKFILE_PATHS]) {
    const normalized = path.normalize(candidate).toLowerCase();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      allCandidates.push(candidate);
    }
  }

  for (const lockfilePath of allCandidates) {
    try {
      const content = await readFile(lockfilePath, "utf8");
      const info = parseLockfileContent(content);
      if (info) return info;
    } catch {
      // File missing or inaccessible; try next candidate
    }
  }

  return findFromUxCommandLine();
}
