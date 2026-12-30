import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDependencyGraph } from '../graph/builder';
import { computeNodeImpact } from '../graph/impact';
import type { SystemInfo } from '../types';

const baseSystem: SystemInfo = {
  hostname: 'srv-prod-01',
  osName: 'Debian GNU/Linux 12',
  kernel: 'Linux 6.1.0',
  architecture: 'x64',
  uptimeSeconds: 3600,
  loadAverage: [0.1, 0.2, 0.15],
  memoryTotalBytes: 8 * 1024 ** 3,
  memoryAvailableBytes: 6 * 1024 ** 3,
  memoryUsedBytes: 2 * 1024 ** 3,
  cpuCount: 4,
  currentUser: 'appuser',
  currentUid: 1000,
  isPrivileged: false,
  systemdAvailable: true,
  systemdReason: 'active',
  bindHost: '127.0.0.1',
  port: 3000,
  collectedAt: '2026-01-01T00:00:00.000Z',
};

test('builds graph with accurate OBSERVED, INFERRED, and UNKNOWN evidence classifications', () => {
  const graph = buildDependencyGraph({
    system: baseSystem,
    interfaces: [
      {
        name: 'lo',
        operState: 'UP',
        macAddress: null,
        mtu: 65536,
        interfaceType: 'loopback',
        flags: ['UP', 'LOOPBACK'],
        addresses: [{ family: 'IPv4', address: '127.0.0.1', prefixLen: 8, scope: 'host' }],
      },
    ],
    services: [
      {
        unitName: 'api.service',
        description: 'API server',
        loadState: 'loaded',
        activeState: 'active',
        subState: 'running',
        mainPid: 100,
        unitType: 'simple',
        fragmentPath: '/etc/systemd/system/api.service',
        relatedPids: [100],
        evidence: 'OBSERVED',
        evidenceSource: 'systemctl list-units',
      },
    ],
    processes: [
      {
        pid: 100,
        ppid: 1,
        name: 'node',
        state: 'S',
        executablePath: '/usr/bin/node',
        commandLine: 'node server.js',
        redactedArgumentsCount: 0,
        user: 'appuser',
        uid: 1000,
        cpuPercent: 1.2,
        memoryRssBytes: 64 * 1024 * 1024,
        memoryPercent: 0.8,
        startTimeIso: '2026-01-01T00:00:00.000Z',
        threads: 4,
        systemdUnit: 'api.service',
        cgroupPath: '/system.slice/api.service',
        childPids: [],
        socketInodes: ['1001'],
        accessLimited: false,
        accessNotes: [],
      },
    ],
    ports: [
      {
        id: 'port:tcp:ipv4:127.0.0.1:3000',
        protocol: 'TCP',
        ipVersion: 'IPv4',
        localAddress: '127.0.0.1',
        localPort: 3000,
        bindScope: 'loopback_v4',
        bindLabel: 'Loopback (IPv4)',
        exposureNote: 'Localhost only',
        inode: '1001',
        uid: 1000,
        owningPid: 100,
        processName: 'node',
        systemdUnit: 'api.service',
        evidence: 'OBSERVED',
        evidenceSource: 'matched fd',
      },
      {
        id: 'port:tcp:ipv4:0.0.0.0:80',
        protocol: 'TCP',
        ipVersion: 'IPv4',
        localAddress: '0.0.0.0',
        localPort: 80,
        bindScope: 'wildcard_v4',
        bindLabel: 'All IPv4',
        exposureNote: 'All interfaces',
        inode: '2002',
        uid: 0,
        owningPid: null,
        processName: null,
        systemdUnit: null,
        evidence: 'UNKNOWN',
        evidenceSource: 'PID hidden',
      },
    ],
    connections: [
      {
        id: 'conn:1',
        protocol: 'TCP',
        ipVersion: 'IPv4',
        state: 'ESTABLISHED',
        kind: 'outbound',
        localAddress: '10.0.0.1',
        localPort: 45000,
        remoteAddress: '1.1.1.1',
        remotePort: 443,
        inode: '3003',
        uid: 1000,
        localPid: 100,
        localProcessName: 'node',
        remotePid: null,
        remoteProcessName: null,
        evidence: 'INFERRED',
        evidenceSource: 'peer unknown',
      },
    ],
    timestamp: '2026-01-01T00:00:00.000Z',
  });

  // Unattributed port must produce an UNKNOWN edge from server -> port
  const unknownEdge = graph.edges.find(
    (e) => e.target === 'port:tcp:ipv4:0.0.0.0:80' && e.type === 'OWNS'
  );
  assert.ok(unknownEdge);
  assert.equal(unknownEdge.evidence, 'UNKNOWN');

  // Wildcard IP binds to lo as INFERRED
  const inferredWildcard = graph.edges.find(
    (e) => e.source === 'iface:lo' && e.target === 'ip:wildcard:ipv4'
  );
  assert.ok(inferredWildcard);
  assert.equal(inferredWildcard.evidence, 'INFERRED');

  // Outbound connection with unknown peer PID must NOT fabricate a CONNECTS_TO edge
  const fabricatedConn = graph.edges.find((e) => e.type === 'CONNECTS_TO');
  assert.equal(fabricatedConn, undefined);

  // Downstream impact of node PID 100 includes owned port 3000 and loopback IP
  const impact = computeNodeImpact(graph, 'proc:100');
  assert.ok(impact.downstreamNodes.some((d) => d.node.id === 'port:tcp:ipv4:127.0.0.1:3000'));
  assert.ok(impact.downstreamNodes.some((d) => d.node.id === 'ip:127.0.0.1'));
});
