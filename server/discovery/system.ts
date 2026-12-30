import fs from 'node:fs/promises';
import os from 'node:os';
import type { DiscoveryError, SystemInfo } from '../types';

async function readTextSafe(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

export function parseOsRelease(content: string | null): string {
  if (!content) return `${os.type()} ${os.release()}`;
  const match = content.match(/^PRETTY_NAME=(?:"([^"]+)"|'([^']+)'|(.+))$/m);
  if (match) {
    return (match[1] ?? match[2] ?? match[3] ?? '').trim();
  }
  return `${os.type()} ${os.release()}`;
}

export function parseMemInfo(content: string | null): { totalBytes: number; availableBytes: number } {
  if (!content) {
    return {
      totalBytes: os.totalmem(),
      availableBytes: os.freemem(),
    };
  }
  const totalMatch = content.match(/^MemTotal:\s+(\d+)\s+kB$/m);
  const availMatch = content.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
  const freeMatch = content.match(/^MemFree:\s+(\d+)\s+kB$/m);
  const totalBytes = totalMatch ? Number(totalMatch[1]) * 1024 : os.totalmem();
  const availableBytes = availMatch
    ? Number(availMatch[1]) * 1024
    : freeMatch
      ? Number(freeMatch[1]) * 1024
      : os.freemem();
  return { totalBytes, availableBytes };
}

export async function discoverSystem(
  bindHost: string,
  port: number,
  systemdStatus: { available: boolean; reason: string }
): Promise<{ system: SystemInfo; errors: DiscoveryError[] }> {
  const errors: DiscoveryError[] = [];
  const collectedAt = new Date().toISOString();

  const [osReleaseRaw, memInfoRaw, uptimeRaw, loadAvgRaw] = await Promise.all([
    readTextSafe('/etc/os-release'),
    readTextSafe('/proc/meminfo'),
    readTextSafe('/proc/uptime'),
    readTextSafe('/proc/loadavg'),
  ]);

  const { totalBytes, availableBytes } = parseMemInfo(memInfoRaw);

  let uptimeSeconds = os.uptime();
  if (uptimeRaw) {
    const parsed = Number.parseFloat(uptimeRaw.trim().split(/\s+/)[0] ?? '');
    if (Number.isFinite(parsed)) uptimeSeconds = parsed;
  }

  let loadAverage: [number, number, number] = os.loadavg() as [number, number, number];
  if (loadAvgRaw) {
    const parts = loadAvgRaw.trim().split(/\s+/);
    const l1 = Number.parseFloat(parts[0] ?? '');
    const l5 = Number.parseFloat(parts[1] ?? '');
    const l15 = Number.parseFloat(parts[2] ?? '');
    if (Number.isFinite(l1) && Number.isFinite(l5) && Number.isFinite(l15)) {
      loadAverage = [l1, l5, l15];
    }
  }

  const userInfo = (() => {
    try {
      return os.userInfo();
    } catch {
      return { username: 'unknown', uid: -1 };
    }
  })();

  const currentUid = typeof process.getuid === 'function' ? process.getuid() : userInfo.uid;
  const isPrivileged = currentUid === 0;

  return {
    system: {
      hostname: os.hostname(),
      osName: parseOsRelease(osReleaseRaw),
      kernel: `${os.type()} ${os.release()}`,
      architecture: os.arch(),
      uptimeSeconds,
      loadAverage,
      memoryTotalBytes: totalBytes,
      memoryAvailableBytes: availableBytes,
      memoryUsedBytes: Math.max(0, totalBytes - availableBytes),
      cpuCount: os.cpus().length || 1,
      currentUser: userInfo.username,
      currentUid,
      isPrivileged,
      systemdAvailable: systemdStatus.available,
      systemdReason: systemdStatus.reason,
      bindHost,
      port,
      collectedAt,
    },
    errors,
  };
}
