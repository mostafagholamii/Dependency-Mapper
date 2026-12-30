import fs from 'node:fs/promises';
import type { DiscoveryError, ProcessInfo, ServiceInfo } from '../types';
import { runReadOnlyCommand, sanitizeDisplayText } from '../security/redaction';

interface SystemdUnitRow {
  unit: string;
  load?: string;
  active?: string;
  sub?: string;
  description?: string;
}

export function parseSystemdListUnitsJson(raw: string): SystemdUnitRow[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row): row is SystemdUnitRow => row && typeof row.unit === 'string')
      .filter((row) => row.unit.endsWith('.service'));
  } catch {
    return [];
  }
}

export function parseSystemdListUnitsText(raw: string): SystemdUnitRow[] {
  const rows: SystemdUnitRow[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^(\S+\.service)\s+(\S+)\s+(\S+)\s+(\S+)\s*(.*)$/);
    if (!match) continue;
    rows.push({
      unit: match[1]!,
      load: match[2],
      active: match[3],
      sub: match[4],
      description: match[5] ?? '',
    });
  }
  return rows;
}

export function parseSystemdShowBlock(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    map[key] = val;
  }
  return map;
}

async function isSystemdRuntimePresent(): Promise<{ available: boolean; reason: string }> {
  try {
    await fs.access('/run/systemd/system');
    return { available: true, reason: 'systemd runtime detected at /run/systemd/system' };
  } catch {
    return {
      available: false,
      reason:
        'systemd is not active as PID 1 on this host (common in containers and non-systemd Linux distributions). Falling back to process-level discovery.',
    };
  }
}

export async function discoverServices(processes: ProcessInfo[]): Promise<{
  services: ServiceInfo[];
  systemdAvailable: boolean;
  systemdReason: string;
  errors: DiscoveryError[];
}> {
  const errors: DiscoveryError[] = [];
  const timestamp = new Date().toISOString();
  const status = await isSystemdRuntimePresent();

  // Map processes that carry a systemd unit in /proc/<pid>/cgroup
  const procsByUnit = new Map<string, number[]>();
  for (const proc of processes) {
    if (proc.systemdUnit) {
      const existing = procsByUnit.get(proc.systemdUnit) ?? [];
      existing.push(proc.pid);
      procsByUnit.set(proc.systemdUnit, existing);
    }
  }

  if (!status.available) {
    return {
      services: [],
      systemdAvailable: false,
      systemdReason: status.reason,
      errors,
    };
  }

  let unitRows: SystemdUnitRow[] = [];
  try {
    const { stdout } = await runReadOnlyCommand(
      'systemctl',
      ['list-units', '--type=service', '--all', '--no-pager', '--output=json'],
      4000
    );
    unitRows = parseSystemdListUnitsJson(stdout);
  } catch {
    // Fallback for older systemd versions without --output=json
    try {
      const { stdout } = await runReadOnlyCommand(
        'systemctl',
        ['list-units', '--type=service', '--all', '--no-pager', '--no-legend', '--plain'],
        4000
      );
      unitRows = parseSystemdListUnitsText(stdout);
    } catch (err) {
      errors.push({
        module: 'services',
        code: 'COMMAND_FAILED',
        message: `systemctl read-only query failed: ${(err as Error).message}.`,
        target: 'systemctl',
        timestamp,
      });
      return {
        services: [],
        systemdAvailable: false,
        systemdReason: 'systemctl command failed or is unavailable.',
        errors,
      };
    }
  }

  // Enrich active units with MainPID, Type, FragmentPath via safe read-only `systemctl show`
  const services: ServiceInfo[] = await Promise.all(
    unitRows.slice(0, 200).map(async (row): Promise<ServiceInfo> => {
      const unitName = sanitizeDisplayText(row.unit, 160);
      let mainPid: number | null = null;
      let unitType = 'unknown';
      let fragmentPath: string | null = null;

      if (row.active === 'active' || row.active === 'activating' || row.active === 'reloading') {
        try {
          const { stdout } = await runReadOnlyCommand(
            'systemctl',
            [
              'show',
              '--no-pager',
              '--property=MainPID,Type,FragmentPath',
              '--',
              unitName,
            ],
            2500
          );
          const props = parseSystemdShowBlock(stdout);
          const pidVal = Number.parseInt(props.MainPID ?? '0', 10);
          if (Number.isFinite(pidVal) && pidVal > 0) mainPid = pidVal;
          if (props.Type) unitType = sanitizeDisplayText(props.Type, 40);
          if (props.FragmentPath) fragmentPath = sanitizeDisplayText(props.FragmentPath, 240);
        } catch {
          // Graceful partial metadata
        }
      }

      const relatedPids = Array.from(
        new Set([...(procsByUnit.get(unitName) ?? []), ...(mainPid ? [mainPid] : [])])
      ).sort((a, b) => a - b);

      return {
        unitName,
        description: sanitizeDisplayText(row.description ?? unitName, 220),
        loadState: sanitizeDisplayText(row.load ?? 'unknown', 40),
        activeState: sanitizeDisplayText(row.active ?? 'unknown', 40),
        subState: sanitizeDisplayText(row.sub ?? 'unknown', 40),
        mainPid,
        unitType,
        fragmentPath,
        relatedPids,
        evidence: 'OBSERVED',
        evidenceSource: 'systemctl list-units (read-only)',
      };
    })
  );

  services.sort((a, b) => {
    const activeRank = (s: string) => (s === 'active' ? 0 : s === 'failed' ? 1 : 2);
    return activeRank(a.activeState) - activeRank(b.activeState) || a.unitName.localeCompare(b.unitName);
  });

  return {
    services,
    systemdAvailable: true,
    systemdReason: status.reason,
    errors,
  };
}
