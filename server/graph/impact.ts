import type { DependencyGraph, GraphEdgeData, GraphNodeData, SinglePointOfFailure } from '../types';

export interface ImpactReport {
  nodeId: string;
  downstreamNodes: Array<{
    node: GraphNodeData;
    relationship: GraphEdgeData['type'];
    evidence: GraphEdgeData['evidence'];
    depth: number;
  }>;
  upstreamNodes: Array<{
    node: GraphNodeData;
    relationship: GraphEdgeData['type'];
    evidence: GraphEdgeData['evidence'];
  }>;
  summary: string;
}

/**
 * Computes direct upstream dependencies and downstream blast radius for a selected node
 * using only edges present in the graph. Also traverses reverse dependency edges for
 * infrastructure anchors (AD DC, databases, hypervisors, datastores, virtual switches).
 */
export function computeNodeImpact(graph: DependencyGraph, nodeId: string): ImpactReport {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const outgoing = new Map<string, GraphEdgeData[]>();
  const incoming = new Map<string, GraphEdgeData[]>();

  // Edges where if TARGET stops, SOURCE is impacted (e.g., APP -> QUERIES_DB -> SQL01)
  const reverseImpactEdgeTypes = new Set<GraphEdgeData['type']>([
    'AUTHENTICATES_WITH',
    'QUERIES_DB',
    'PROXIES_TO',
    'STORES_ON',
    'CONNECTED_TO_NET',
  ]);

  for (const edge of graph.edges) {
    const out = outgoing.get(edge.source) ?? [];
    out.push(edge);
    outgoing.set(edge.source, out);

    const inc = incoming.get(edge.target) ?? [];
    inc.push(edge);
    incoming.set(edge.target, inc);
  }

  const visited = new Set<string>([nodeId]);
  const queue: Array<{ id: string; depth: number }> = [{ id: nodeId, depth: 0 }];
  const downstreamNodes: ImpactReport['downstreamNodes'] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= 3) continue;

    // 1. Standard outgoing propagation (ESXi -> VM, Process -> Port, Zabbix -> Monitored host)
    for (const edge of outgoing.get(current.id) ?? []) {
      if (visited.has(edge.target)) continue;
      const targetNode = nodeMap.get(edge.target);
      if (!targetNode) continue;
      visited.add(edge.target);
      downstreamNodes.push({
        node: targetNode,
        relationship: edge.type,
        evidence: edge.evidence,
        depth: current.depth + 1,
      });
      queue.push({ id: edge.target, depth: current.depth + 1 });
    }

    // 2. Reverse-dependency impact propagation (if DC01 / SQL01 / datastore stops, dependents break!)
    for (const edge of incoming.get(current.id) ?? []) {
      if (!reverseImpactEdgeTypes.has(edge.type)) continue;
      if (visited.has(edge.source)) continue;
      const dependentNode = nodeMap.get(edge.source);
      if (!dependentNode) continue;
      visited.add(edge.source);
      downstreamNodes.push({
        node: dependentNode,
        relationship: edge.type,
        evidence: edge.evidence,
        depth: current.depth + 1,
      });
      queue.push({ id: edge.source, depth: current.depth + 1 });
    }
  }

  const upstreamNodes: ImpactReport['upstreamNodes'] = [];
  for (const edge of incoming.get(nodeId) ?? []) {
    const srcNode = nodeMap.get(edge.source);
    if (!srcNode) continue;
    upstreamNodes.push({
      node: srcNode,
      relationship: edge.type,
      evidence: edge.evidence,
    });
  }

  const vmCount = downstreamNodes.filter((d) => d.node.type === 'vm').length;
  const portCount = downstreamNodes.filter((d) => d.node.type === 'port').length;
  const procCount = downstreamNodes.filter((d) => d.node.type === 'process').length;

  const parts: string[] = [];
  if (vmCount > 0) parts.push(`${vmCount} VM(s)`);
  if (procCount > 0) parts.push(`${procCount} process(es)`);
  if (portCount > 0) parts.push(`${portCount} port(s)`);

  const summary =
    downstreamNodes.length === 0
      ? 'No downstream dependents were observed in the current discovery graph.'
      : `An outage affecting this entity could impact ${downstreamNodes.length} linked resource(s)${
          parts.length > 0 ? ` (${parts.join(', ')})` : ''
        }.`;

  return {
    nodeId,
    downstreamNodes,
    upstreamNodes,
    summary,
  };
}

/**
 * Identifies infrastructure single points of failure by counting how many distinct
 * VMs/hosts depend directly on each hypervisor, datastore, vSwitch, or core VM.
 */
export function computeSinglePointsOfFailure(
  graph: DependencyGraph
): SinglePointOfFailure[] {
  const candidates = graph.nodes.filter((n) =>
    ['hypervisor', 'datastore', 'switch', 'vm'].includes(n.type)
  );

  const results: SinglePointOfFailure[] = [];
  for (const node of candidates) {
    const incomingCritical = graph.edges.filter(
      (e) =>
        e.target === node.id &&
        ['AUTHENTICATES_WITH', 'QUERIES_DB', 'PROXIES_TO', 'STORES_ON', 'CONNECTED_TO_NET'].includes(e.type)
    );
    const outgoingHosted = graph.edges.filter(
      (e) => e.source === node.id && ['VIRTUALIZES', 'MONITORS', 'BACKS_UP'].includes(e.type)
    );

    const uniqueNeighbors = new Set<string>([
      ...incomingCritical.map((e) => e.source),
      ...outgoingHosted.map((e) => e.target),
    ]);

    const dependentCount = uniqueNeighbors.size;
    if (dependentCount < 3) continue;

    const riskLevel: SinglePointOfFailure['riskLevel'] =
      node.type === 'hypervisor' || dependentCount >= 6
        ? 'critical'
        : dependentCount >= 4
          ? 'high'
          : 'medium';

    const reason =
      node.type === 'hypervisor'
        ? `Single ESXi host running ${outgoingHosted.filter((e) => e.type === 'VIRTUALIZES').length} production VMs with no failover host.`
        : node.type === 'datastore'
          ? `${incomingCritical.length} VM(s) store disks on this datastore.`
          : node.type === 'switch'
            ? `${incomingCritical.length} VM(s) route traffic through this virtual switch.`
            : `${incomingCritical.length} dependent(s) and ${outgoingHosted.length} managed link(s) rely on ${node.label}.`;

    results.push({
      nodeId: node.id,
      label: node.label,
      nodeType: node.type,
      dependentCount,
      riskLevel,
      reason,
    });
  }

  return results
    .sort((a, b) => b.dependentCount - a.dependentCount)
    .slice(0, 6);
}
