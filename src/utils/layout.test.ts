import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_NODE_TYPES,
  computeSimulatedOutage,
  filterDependencyGraph,
  getNeighborhood,
  layoutGraphNodes,
} from './layout';
import { formatBytes, formatUptime } from './format';
import type { DependencyGraph } from '../types/topology';

const sampleGraph: DependencyGraph = {
  generatedAt: '2026-01-01T00:00:00.000Z',
  stats: { nodeCount: 4, edgeCount: 2, observedEdges: 1, inferredEdges: 1, unknownEdges: 0 },
  nodes: [
    { id: 'server:host1', type: 'server', label: 'host1', subtitle: 'Debian', meta: {} },
    { id: 'proc:42', type: 'process', label: 'node', subtitle: 'PID 42', meta: { systemdUnit: null } },
    { id: 'port:3000', type: 'port', label: 'TCP :3000', subtitle: '0.0.0.0', meta: { protocol: 'TCP', localPort: 3000 } },
    { id: 'port:53', type: 'port', label: 'UDP :53', subtitle: '127.0.0.1', meta: { protocol: 'UDP', localPort: 53 } },
  ],
  edges: [
    {
      id: 'e1',
      source: 'server:host1',
      target: 'proc:42',
      type: 'HOSTS',
      evidence: 'OBSERVED',
      evidenceSource: 'stat',
      confidence: 1,
      description: 'hosts',
      timestamp: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'e2',
      source: 'proc:42',
      target: 'port:3000',
      type: 'OWNS',
      evidence: 'INFERRED',
      evidenceSource: 'fd',
      confidence: 0.8,
      description: 'owns',
      timestamp: '2026-01-01T00:00:00.000Z',
    },
  ],
};

const esxiSampleGraph: DependencyGraph = {
  generatedAt: '2026-01-01T00:00:00.000Z',
  stats: { nodeCount: 6, edgeCount: 5, observedEdges: 4, inferredEdges: 1, unknownEdges: 0 },
  nodes: [
    { id: 'hyp:esxi', type: 'hypervisor', label: 'esxi-01', subtitle: 'ESXi 8', meta: {} },
    { id: 'vm:dc01', type: 'vm', label: 'DC01', subtitle: 'AD', meta: { osFamily: 'windows' } },
    { id: 'vm:sql01', type: 'vm', label: 'SQL01', subtitle: 'MSSQL', meta: { osFamily: 'windows' } },
    { id: 'vm:zbx01', type: 'vm', label: 'ZBX01', subtitle: 'Zabbix', meta: { osFamily: 'linux' } },
    { id: 'vm:lnx-db01', type: 'vm', label: 'LNX-DB01', subtitle: 'PG16', meta: { osFamily: 'linux' } },
    { id: 'port:dc01:88', type: 'port', label: 'TCP :88', subtitle: 'Kerberos', meta: { osFamily: 'windows', protocol: 'TCP', isDetailNode: true } },
  ],
  edges: [
    { id: 'ex1', source: 'hyp:esxi', target: 'vm:dc01', type: 'VIRTUALIZES', evidence: 'OBSERVED', evidenceSource: 'esxi', confidence: 1, description: '', timestamp: '' },
    { id: 'ex2', source: 'vm:sql01', target: 'vm:dc01', type: 'AUTHENTICATES_WITH', evidence: 'OBSERVED', evidenceSource: 'ad', confidence: 0.98, description: '', timestamp: '' },
    { id: 'ex3', source: 'vm:zbx01', target: 'vm:dc01', type: 'MONITORS', evidence: 'OBSERVED', evidenceSource: 'zbx', confidence: 0.96, description: '', timestamp: '' },
    { id: 'ex4', source: 'vm:zbx01', target: 'vm:lnx-db01', type: 'QUERIES_DB', evidence: 'OBSERVED', evidenceSource: 'pg', confidence: 0.99, description: '', timestamp: '' },
    { id: 'ex5', source: 'vm:dc01', target: 'port:dc01:88', type: 'OWNS', evidence: 'INFERRED', evidenceSource: 'tbl', confidence: 0.9, description: '', timestamp: '' },
  ],
};

test('filters graph by protocol, evidence, collapsed group, and search', () => {
  const tcpOnly = filterDependencyGraph(sampleGraph, {
    search: '',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'TCP',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'all',
    showDetailNodes: true,
    collapsedGroups: [],
  });
  assert.ok(tcpOnly.nodes.some((n) => n.id === 'port:3000'));
  assert.ok(!tcpOnly.nodes.some((n) => n.id === 'port:53'));

  const inferredOnly = filterDependencyGraph(sampleGraph, {
    search: '',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'ALL',
    evidence: 'INFERRED',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'all',
    showDetailNodes: true,
    collapsedGroups: [],
  });
  assert.equal(inferredOnly.edges.length, 1);
  assert.equal(inferredOnly.edges[0]?.id, 'e2');

  const searched = filterDependencyGraph(sampleGraph, {
    search: '3000',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'ALL',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'all',
    showDetailNodes: true,
    collapsedGroups: [],
  });
  assert.ok(searched.matchedNodeIds.has('port:3000'));
  assert.ok(searched.nodes.some((n) => n.id === 'proc:42'));
});

test('filters ESXi presets and compact detail node toggle', () => {
  const compact = filterDependencyGraph(esxiSampleGraph, {
    search: '',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'ALL',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'all',
    showDetailNodes: false,
    collapsedGroups: [],
  });
  assert.ok(!compact.nodes.some((n) => n.id === 'port:dc01:88'));

  const winOnly = filterDependencyGraph(esxiSampleGraph, {
    search: '',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'ALL',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'windows_ad_sql',
    showDetailNodes: true,
    collapsedGroups: [],
  });
  assert.ok(winOnly.nodes.some((n) => n.id === 'vm:dc01'));
  assert.ok(winOnly.nodes.some((n) => n.id === 'vm:sql01'));
  assert.ok(!winOnly.nodes.some((n) => n.id === 'vm:lnx-db01'));

  const zabbixOnly = filterDependencyGraph(esxiSampleGraph, {
    search: '',
    nodeTypes: ALL_NODE_TYPES,
    protocol: 'ALL',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'zabbix',
    showDetailNodes: false,
    collapsedGroups: [],
  });
  assert.ok(zabbixOnly.nodes.some((n) => n.id === 'vm:zbx01'));
  assert.ok(zabbixOnly.nodes.some((n) => n.id === 'vm:dc01'));
  assert.ok(zabbixOnly.nodes.some((n) => n.id === 'vm:lnx-db01'));
});

test('computes simulated outage blast radius across reverse dependencies', () => {
  const outage = computeSimulatedOutage(esxiSampleGraph.edges, 'vm:dc01');
  assert.ok(outage.impactedNodeIds.has('vm:dc01'));
  assert.ok(outage.impactedNodeIds.has('vm:sql01'));
  assert.ok(outage.impactedNodeIds.has('port:dc01:88'));
  assert.ok(outage.impactedEdgeIds.has('ex2'));
});

test('computes neighborhood and dagre layout positions', () => {
  const nb = getNeighborhood(sampleGraph.edges, 'proc:42');
  assert.ok(nb.nodeIds.has('server:host1'));
  assert.ok(nb.nodeIds.has('port:3000'));
  assert.equal(nb.edgeIds.size, 2);

  const positioned = layoutGraphNodes(sampleGraph.nodes, sampleGraph.edges);
  assert.equal(positioned.length, 4);
  for (const item of positioned) {
    assert.ok(Number.isFinite(item.x));
    assert.ok(Number.isFinite(item.y));
  }
});

test('formats bytes and uptime cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatUptime(45), '45s');
  assert.equal(formatUptime(3661), '1h 1m');
});
