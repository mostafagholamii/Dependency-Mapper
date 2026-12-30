import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSnapshots } from '../storage/diff';
import type { SnapshotRecord } from '../types';

function makeSnapshot(id: string, overrides: Partial<SnapshotRecord['data']> = {}): SnapshotRecord {
  return {
    id,
    label: `Snap ${id}`,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    hostname: 'srv-01',
    processCount: 1,
    serviceCount: 1,
    portCount: 1,
    interfaceCount: 1,
    edgeCount: 1,
    storageEngine: 'sqlite',
    data: {
      system: {
        hostname: 'srv-01',
        osName: 'Debian 12',
        kernel: 'Linux 6.1',
        systemdAvailable: true,
      },
      processes: [
        { pid: 10, ppid: 1, name: 'nginx', user: 'root', systemdUnit: 'nginx.service', commandLine: 'nginx' },
      ],
      services: [
        { unitName: 'nginx.service', activeState: 'active', subState: 'running', mainPid: 10 },
      ],
      ports: [
        {
          id: 'port:tcp:ipv4:0.0.0.0:80',
          protocol: 'TCP',
          ipVersion: 'IPv4',
          localAddress: '0.0.0.0',
          localPort: 80,
          bindScope: 'wildcard_v4',
          owningPid: 10,
          processName: 'nginx',
        },
      ],
      interfaces: [
        {
          name: 'eth0',
          operState: 'UP',
          addresses: [{ family: 'IPv4', address: '10.0.0.2', prefixLen: 24, scope: 'global' }],
        },
      ],
      edges: [
        { id: 'edge:OWNS:proc:10->port:80', source: 'proc:10', target: 'port:80', type: 'OWNS', evidence: 'OBSERVED' },
      ],
      ...overrides,
    },
  };
}

test('detects added/stopped processes, ports, service state transitions, and edges', () => {
  const base = makeSnapshot('a');
  const target = makeSnapshot('b', {
    processes: [
      { pid: 20, ppid: 1, name: 'node', user: 'appuser', systemdUnit: null, commandLine: 'node app.js' },
    ],
    services: [
      { unitName: 'nginx.service', activeState: 'failed', subState: 'dead', mainPid: null },
    ],
    ports: [
      {
        id: 'port:tcp:ipv4:127.0.0.1:3000',
        protocol: 'TCP',
        ipVersion: 'IPv4',
        localAddress: '127.0.0.1',
        localPort: 3000,
        bindScope: 'loopback_v4',
        owningPid: 20,
        processName: 'node',
      },
    ],
    edges: [
      { id: 'edge:OWNS:proc:20->port:3000', source: 'proc:20', target: 'port:3000', type: 'OWNS', evidence: 'OBSERVED' },
    ],
  });

  const diff = compareSnapshots(base, target);
  assert.equal(diff.summary.hasChanges, true);
  assert.equal(diff.addedProcesses.length, 1);
  assert.equal(diff.stoppedProcesses.length, 1);
  assert.equal(diff.addedPorts.length, 1);
  assert.equal(diff.removedPorts.length, 1);
  assert.equal(diff.serviceStateChanges.length, 1);
  assert.equal(diff.serviceStateChanges[0]?.currentState, 'failed');
  assert.equal(diff.addedEdges.length, 1);
  assert.equal(diff.removedEdges.length, 1);
});

test('reports no changes for identical snapshots', () => {
  const base = makeSnapshot('a');
  const target = makeSnapshot('b');
  const diff = compareSnapshots(base, target);
  assert.equal(diff.summary.hasChanges, false);
  assert.equal(diff.summary.totalChanges, 0);
});
