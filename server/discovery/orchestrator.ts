import crypto from 'node:crypto';
import type { DiscoveryError, DiscoveryResult } from '../types';
import { discoverInterfaces } from './interfaces';
import { discoverProcesses } from './processes';
import { discoverServices } from './services';
import { discoverSockets } from './sockets';
import { discoverSystem } from './system';
import { buildDependencyGraph } from '../graph/builder';

let latestDiscovery: DiscoveryResult | null = null;
let inFlightDiscovery: Promise<DiscoveryResult> | null = null;

export async function runDiscovery(options?: {
  bindHost?: string;
  port?: number;
}): Promise<DiscoveryResult> {
  if (inFlightDiscovery) {
    return inFlightDiscovery;
  }

  const bindHost = options?.bindHost ?? process.env.BIND_HOST ?? '0.0.0.0';
  const port = options?.port ?? Number.parseInt(process.env.PORT ?? '3000', 10);

  inFlightDiscovery = (async () => {
    const startedAt = Date.now();
    const errors: DiscoveryError[] = [];
    const warnings: string[] = [];

    // Phase 1: Discover interfaces & processes concurrently (with initial mem guess refined below)
    const [ifacesRes, prelimSys] = await Promise.all([
      discoverInterfaces(),
      discoverSystem(bindHost, port, { available: false, reason: 'Checking systemd status…' }),
    ]);

    errors.push(...ifacesRes.errors);

    const localAddresses = new Set<string>(['127.0.0.1', '::1']);
    for (const iface of ifacesRes.interfaces) {
      for (const addr of iface.addresses) {
        localAddresses.add(addr.address);
      }
    }

    const procRes = await discoverProcesses(prelimSys.system.memoryTotalBytes);
    errors.push(...procRes.errors);

    // Phase 2: Services & sockets depend on discovered processes
    const [svcRes, sockRes] = await Promise.all([
      discoverServices(procRes.processes),
      discoverSockets(procRes.processes, localAddresses),
    ]);

    errors.push(...svcRes.errors, ...sockRes.errors);

    const system = {
      ...prelimSys.system,
      systemdAvailable: svcRes.systemdAvailable,
      systemdReason: svcRes.systemdReason,
      collectedAt: new Date().toISOString(),
    };

    if (!system.isPrivileged) {
      warnings.push(
        `Running as unprivileged user "${system.currentUser}" (UID ${system.currentUid}). Processes owned by other users may have restricted executable paths or missing port attribution.`
      );
    }

    if (!system.systemdAvailable) {
      warnings.push(system.systemdReason);
    }

    const unattributedPorts = sockRes.ports.filter((p) => p.owningPid === null).length;
    if (unattributedPorts > 0) {
      warnings.push(
        `${unattributedPorts} listening port(s) could not be linked to an owning PID due to read permissions on /proc/<pid>/fd.`
      );
    }

    const timestamp = new Date().toISOString();
    const graph = buildDependencyGraph({
      system,
      interfaces: ifacesRes.interfaces,
      processes: procRes.processes,
      services: svcRes.services,
      ports: sockRes.ports,
      connections: sockRes.connections,
      timestamp,
    });

    const runningServices = svcRes.services.filter((s) => s.activeState === 'active').length;
    const listeningTcpPorts = sockRes.ports.filter((p) => p.protocol === 'TCP').length;
    const listeningUdpPorts = sockRes.ports.filter((p) => p.protocol === 'UDP').length;
    const establishedConnections = sockRes.connections.filter(
      (c) => c.state === 'ESTABLISHED'
    ).length;
    const unmanagedProcesses = procRes.processes.filter((p) => !p.systemdUnit).length;

    const result: DiscoveryResult = {
      discoveryId: crypto.randomUUID(),
      sourceMode: 'live',
      sourceLabel: 'Live Host (/proc)',
      isSimulated: false,
      timestamp,
      durationMs: Date.now() - startedAt,
      system,
      summary: {
        totalProcesses: procRes.processes.length,
        runningServices,
        systemdAvailable: system.systemdAvailable,
        listeningTcpPorts,
        listeningUdpPorts,
        networkInterfaces: ifacesRes.interfaces.length,
        establishedConnections,
        unmanagedProcesses,
        unattributedPorts,
        discoveryErrors: errors.length,
        permissionWarnings: errors.filter((e) => e.code === 'PERMISSION_DENIED').length,
      },
      processes: procRes.processes,
      services: svcRes.services,
      ports: sockRes.ports,
      interfaces: ifacesRes.interfaces,
      connections: sockRes.connections,
      graph,
      errors,
      warnings,
    };

    latestDiscovery = result;
    return result;
  })();

  try {
    return await inFlightDiscovery;
  } finally {
    inFlightDiscovery = null;
  }
}

export async function getOrRunDiscovery(options?: {
  bindHost?: string;
  port?: number;
}): Promise<DiscoveryResult> {
  if (latestDiscovery) return latestDiscovery;
  return runDiscovery(options);
}
