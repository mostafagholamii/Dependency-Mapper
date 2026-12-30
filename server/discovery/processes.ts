import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { DiscoveryError, ProcessInfo } from '../types';
import { redactCommandLine, sanitizeDisplayText } from '../security/redaction';

const SYSTEMD_UNIT_REGEX = /\/([a-zA-Z0-9@_.:-]+\.service)(?:\s|$|\/)/;

export function parsePasswdUsers(content: string | null): Map<number, string> {
  const map = new Map<number, string>();
  if (!content) return map;
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const parts = trimmed.split(':');
    if (parts.length < 3) continue;
    const name = parts[0];
    const uid = Number.parseInt(parts[2] ?? '', 10);
    if (name && Number.isFinite(uid)) {
      map.set(uid, name);
    }
  }
  return map;
}

export function extractSystemdUnitFromCgroup(cgroupContent: string | null): {
  unit: string | null;
  cgroupPath: string | null;
} {
  if (!cgroupContent) return { unit: null, cgroupPath: null };
  const lines = cgroupContent
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^\d+:[^:]*:(.*)$/);
    const cgPath = match ? match[1] ?? '' : line;
    const unitMatch = cgPath.match(SYSTEMD_UNIT_REGEX);
    if (unitMatch && unitMatch[1] && unitMatch[1].endsWith('.service')) {
      return { unit: unitMatch[1], cgroupPath: cgPath };
    }
    if (cgPath && cgPath !== '/') {
      return { unit: null, cgroupPath: cgPath };
    }
  }
  return { unit: null, cgroupPath: lines[0] ?? null };
}

export function parseProcStat(content: string): {
  comm: string;
  state: string;
  ppid: number;
  threads: number;
  utimeTicks: number;
  stimeTicks: number;
  startTimeTicks: number;
  rssPages: number;
} | null {
  const openIdx = content.indexOf('(');
  const closeIdx = content.lastIndexOf(')');
  if (openIdx === -1 || closeIdx <= openIdx) return null;

  const comm = content.slice(openIdx + 1, closeIdx);
  const rest = content.slice(closeIdx + 2).trim().split(/\s+/);
  // Field offsets after comm (field 3 = index 0):
  // 0: state, 1: ppid, 11: utime, 12: stime, 17: num_threads, 19: starttime, 21: rss
  const state = rest[0] ?? '?';
  const ppid = Number.parseInt(rest[1] ?? '0', 10);
  const utimeTicks = Number.parseInt(rest[11] ?? '0', 10);
  const stimeTicks = Number.parseInt(rest[12] ?? '0', 10);
  const threads = Number.parseInt(rest[17] ?? '1', 10);
  const startTimeTicks = Number.parseInt(rest[19] ?? '0', 10);
  const rssPages = Number.parseInt(rest[21] ?? '0', 10);

  return {
    comm: sanitizeDisplayText(comm, 120),
    state,
    ppid: Number.isFinite(ppid) ? ppid : 0,
    threads: Number.isFinite(threads) && threads > 0 ? threads : 1,
    utimeTicks: Number.isFinite(utimeTicks) ? utimeTicks : 0,
    stimeTicks: Number.isFinite(stimeTicks) ? stimeTicks : 0,
    startTimeTicks: Number.isFinite(startTimeTicks) ? startTimeTicks : 0,
    rssPages: Number.isFinite(rssPages) ? rssPages : 0,
  };
}

export function parseProcStatus(content: string): { uid: number; vmRssBytes: number; name: string | null } {
  const uidMatch = content.match(/^Uid:\s+(\d+)/m);
  const rssMatch = content.match(/^VmRSS:\s+(\d+)\s+kB/m);
  const nameMatch = content.match(/^Name:\s+(.+)$/m);
  return {
    uid: uidMatch ? Number.parseInt(uidMatch[1] ?? '-1', 10) : -1,
    vmRssBytes: rssMatch ? Number.parseInt(rssMatch[1] ?? '0', 10) * 1024 : 0,
    name: nameMatch ? sanitizeDisplayText(nameMatch[1] ?? '', 120) : null,
  };
}

async function readSocketInodesForPid(pidDir: string): Promise<{
  inodes: string[];
  denied: boolean;
}> {
  const fdDir = path.join(pidDir, 'fd');
  try {
    const fds = await fs.readdir(fdDir);
    const inodes: string[] = [];
    // Cap fd scan to avoid huge latency on processes with tens of thousands of open descriptors
    const limit = Math.min(fds.length, 1024);
    for (let i = 0; i < limit; i += 1) {
      const fd = fds[i];
      if (!fd) continue;
      try {
        const target = await fs.readlink(path.join(fdDir, fd));
        const m = target.match(/^socket:\[(\d+)\]$/);
        if (m && m[1]) inodes.push(m[1]);
      } catch {
        // Descriptor may have closed concurrently or be unreadable
      }
    }
    return { inodes, denied: false };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return { inodes: [], denied: code === 'EACCES' || code === 'EPERM' };
  }
}

export async function discoverProcesses(
  totalMemoryBytes: number
): Promise<{
  processes: ProcessInfo[];
  errors: DiscoveryError[];
  fdDeniedCount: number;
  exeDeniedCount: number;
}> {
  const errors: DiscoveryError[] = [];
  const timestamp = new Date().toISOString();
  const pageSize = 4096;
  const clkTck = 100;

  let uptimeSeconds = os.uptime();
  try {
    const uptimeRaw = await fs.readFile('/proc/uptime', 'utf8');
    const parsed = Number.parseFloat(uptimeRaw.trim().split(/\s+/)[0] ?? '');
    if (Number.isFinite(parsed)) uptimeSeconds = parsed;
  } catch {
    // Fallback to os.uptime()
  }

  let passwdUsers = new Map<number, string>();
  try {
    const passwd = await fs.readFile('/etc/passwd', 'utf8');
    passwdUsers = parsePasswdUsers(passwd);
  } catch {
    // Optional mapping
  }

  let entries: string[] = [];
  try {
    entries = await fs.readdir('/proc');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    errors.push({
      module: 'processes',
      code: code === 'EACCES' || code === 'EPERM' ? 'PERMISSION_DENIED' : 'UNAVAILABLE',
      message: `Unable to enumerate /proc directory (${code ?? 'unknown error'}).`,
      target: '/proc',
      timestamp,
    });
    return { processes: [], errors, fdDeniedCount: 0, exeDeniedCount: 0 };
  }

  const pids = entries
    .filter((name) => /^\d+$/.test(name))
    .map((name) => Number.parseInt(name, 10))
    .sort((a, b) => a - b);

  let fdDeniedCount = 0;
  let exeDeniedCount = 0;
  const bootTimeMs = Date.now() - uptimeSeconds * 1000;

  const discovered = await Promise.all(
    pids.map(async (pid): Promise<ProcessInfo | null> => {
      const pidDir = `/proc/${pid}`;
      const accessNotes: string[] = [];
      let accessLimited = false;

      let statRaw: string;
      try {
        statRaw = await fs.readFile(path.join(pidDir, 'stat'), 'utf8');
      } catch {
        // Process exited between readdir and readFile, or permission denied
        return null;
      }

      const stat = parseProcStat(statRaw);
      if (!stat) return null;

      let uid = -1;
      let vmRssBytes = stat.rssPages * pageSize;
      let statusName: string | null = null;
      try {
        const statusRaw = await fs.readFile(path.join(pidDir, 'status'), 'utf8');
        const st = parseProcStatus(statusRaw);
        uid = st.uid;
        if (st.vmRssBytes > 0) vmRssBytes = st.vmRssBytes;
        statusName = st.name;
      } catch {
        accessLimited = true;
        accessNotes.push('Process status unreadable');
      }

      let executablePath: string | null = null;
      try {
        executablePath = sanitizeDisplayText(await fs.readlink(path.join(pidDir, 'exe')), 260);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'EACCES' || code === 'EPERM') {
          exeDeniedCount += 1;
          accessLimited = true;
          accessNotes.push('Executable path restricted by permissions');
        }
      }

      let commandLine = stat.comm;
      let redactedArgumentsCount = 0;
      try {
        const cmdRaw = await fs.readFile(path.join(pidDir, 'cmdline'));
        if (cmdRaw.length > 0) {
          const parts = cmdRaw
            .toString('utf8')
            .split('\0')
            .filter(Boolean)
            .map((p) => sanitizeDisplayText(p, 512));
          if (parts.length > 0) {
            const redacted = redactCommandLine(parts);
            commandLine = sanitizeDisplayText(redacted.commandLine, 600);
            redactedArgumentsCount = redacted.redactedCount;
          }
        }
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'EACCES' || code === 'EPERM') {
          accessLimited = true;
          accessNotes.push('Command line restricted by permissions');
        }
      }

      let systemdUnit: string | null = null;
      let cgroupPath: string | null = null;
      try {
        const cgRaw = await fs.readFile(path.join(pidDir, 'cgroup'), 'utf8');
        const cg = extractSystemdUnitFromCgroup(cgRaw);
        systemdUnit = cg.unit;
        cgroupPath = cg.cgroupPath;
      } catch {
        // Optional on some kernels/containers
      }

      const fdResult = await readSocketInodesForPid(pidDir);
      if (fdResult.denied) {
        fdDeniedCount += 1;
        accessLimited = true;
        accessNotes.push('Open socket file descriptors restricted (/proc/<pid>/fd)');
      }

      const procElapsedSec = Math.max(1, uptimeSeconds - stat.startTimeTicks / clkTck);
      const totalCpuSec = (stat.utimeTicks + stat.stimeTicks) / clkTck;
      const cpuPercent = Number.isFinite(totalCpuSec / procElapsedSec)
        ? Number(Math.min(100 * (os.cpus().length || 1), (totalCpuSec / procElapsedSec) * 100).toFixed(2))
        : null;

      const startTimeIso =
        stat.startTimeTicks > 0
          ? new Date(bootTimeMs + (stat.startTimeTicks / clkTck) * 1000).toISOString()
          : null;

      const user = uid >= 0 ? passwdUsers.get(uid) ?? `uid:${uid}` : 'unknown';
      const memPercent =
        totalMemoryBytes > 0 ? Number(((vmRssBytes / totalMemoryBytes) * 100).toFixed(2)) : 0;

      return {
        pid,
        ppid: stat.ppid,
        name: statusName ?? stat.comm,
        state: stat.state,
        executablePath,
        commandLine,
        redactedArgumentsCount,
        user,
        uid,
        cpuPercent,
        memoryRssBytes: vmRssBytes,
        memoryPercent: memPercent,
        startTimeIso,
        threads: stat.threads,
        systemdUnit,
        cgroupPath,
        childPids: [],
        socketInodes: fdResult.inodes,
        accessLimited,
        accessNotes,
      };
    })
  );

  const processes = discovered.filter((p): p is ProcessInfo => p !== null);

  // Populate parent -> child links from observed PPID fields
  const byPid = new Map<number, ProcessInfo>();
  for (const proc of processes) {
    byPid.set(proc.pid, proc);
  }
  for (const proc of processes) {
    const parent = byPid.get(proc.ppid);
    if (parent && parent.pid !== proc.pid) {
      parent.childPids.push(proc.pid);
    }
  }

  if (fdDeniedCount > 0) {
    errors.push({
      module: 'processes',
      code: 'PERMISSION_DENIED',
      message: `Unable to read /proc/<pid>/fd socket ownership for ${fdDeniedCount} process(es) owned by other users. Running with CAP_DAC_READ_SEARCH or elevated privileges exposes full PID-to-port attribution.`,
      target: '/proc/<pid>/fd',
      timestamp,
    });
  }

  if (exeDeniedCount > 0) {
    errors.push({
      module: 'processes',
      code: 'PERMISSION_DENIED',
      message: `Executable symlink (/proc/<pid>/exe) restricted for ${exeDeniedCount} process(es) under current user permissions.`,
      target: '/proc/<pid>/exe',
      timestamp,
    });
  }

  return { processes, errors, fdDeniedCount, exeDeniedCount };
}
