import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEsxiLabDiscovery } from '../discovery/esxiLab';
import { computeNodeImpact, computeSinglePointsOfFailure } from '../graph/impact';

test('ESXi lab model builds complete virtualized inventory tagged as simulated', () => {
  const discovery = buildEsxiLabDiscovery();
  assert.equal(discovery.sourceMode, 'esxi');
  assert.equal(discovery.isSimulated, true);
  assert.ok(discovery.hypervisor, 'hypervisor details should be populated');

  const vms = discovery.hypervisor.vms;
  const windowsVms = vms.filter((v) => v.osFamily === 'windows');
  const linuxVms = vms.filter((v) => v.osFamily === 'linux');

  assert.ok(windowsVms.length >= 3, 'should include at least 3 Windows Server VMs');
  assert.equal(windowsVms.length, 4);
  assert.ok(vms.some((v) => v.id === 'vm:zbx01' && v.displayRole.includes('Zabbix')));
  assert.ok(linuxVms.length >= 3, 'should include Zabbix and Linux server VMs');
  assert.equal(discovery.hypervisor.datastores.length, 2);
  assert.equal(discovery.hypervisor.vswitches.length, 2);

  // Zero dangling edge endpoints
  const nodeIds = new Set(discovery.graph.nodes.map((n) => n.id));
  for (const edge of discovery.graph.edges) {
    assert.ok(nodeIds.has(edge.source), `missing edge source: ${edge.source}`);
    assert.ok(nodeIds.has(edge.target), `missing edge target: ${edge.target}`);
  }
});

test('ESXi SPOF detection and reverse-dependency impact analysis work accurately', () => {
  const discovery = buildEsxiLabDiscovery();
  const spofs = computeSinglePointsOfFailure(discovery.graph);
  assert.ok(spofs.length > 0);
  assert.equal(spofs[0]?.nodeId, 'hyp:esxi-dc1-01');
  assert.equal(spofs[0]?.riskLevel, 'critical');

  // Outage on DC01 must propagate backward to AD clients
  const dcImpact = computeNodeImpact(discovery.graph, 'vm:dc01');
  const dcImpactedIds = new Set(dcImpact.downstreamNodes.map((d) => d.node.id));
  assert.ok(dcImpactedIds.has('vm:sql01'));
  assert.ok(dcImpactedIds.has('vm:app01'));
  assert.ok(dcImpactedIds.has('vm:backup01'));
  assert.ok(dcImpactedIds.has('vm:zbx01'));

  // Outage on ESXi hypervisor must impact all 8 hosted VMs
  const hypImpact = computeNodeImpact(discovery.graph, 'hyp:esxi-dc1-01');
  const impactedVms = hypImpact.downstreamNodes.filter((d) => d.node.type === 'vm');
  assert.equal(impactedVms.length, 8);
});
