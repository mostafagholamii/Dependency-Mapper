import dagre from '@dagrejs/dagre';
import type {
  DependencyGraph,
  GraphEdgeData,
  GraphFilters,
  GraphNodeData,
  NodeType,
} from '../types/topology';

export interface PositionedGraphNode {
  data: GraphNodeData;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FilteredGraphResult {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  matchedNodeIds: Set<string>;
}

export const ALL_NODE_TYPES: NodeType[] = [
  'hypervisor',
  'server',
  'vm',
  'datastore',
  'switch',
  'service',
  'process',
  'port',
  'interface',
  'ip',
];

const NODE_DIMENSIONS: Record<NodeType, { width: number; height: number }> = {
  hypervisor: { width: 256, height: 80 },
  server: { width: 224, height: 74 },
  vm: { width: 238, height: 76 },
  datastore: { width: 214, height: 68 },
  switch: { width: 204, height: 68 },
  service: { width: 214, height: 68 },
  process: { width: 204, height: 68 },
  port: { width: 196, height: 66 },
  interface: { width: 188, height: 66 },
  ip: { width: 204, height: 64 },
};

/**
 * Computes which node IDs belong to a quick focus preset for large multi-tier ESXi graphs.
 */
function matchesPreset(
  node: GraphNodeData,
  preset: GraphFilters['preset'],
  allEdges: GraphEdgeData[]
): boolean {
  if (preset === 'all') return true;
  if (preset === 'esxi') {
    return (
      node.type === 'hypervisor' ||
      node.type === 'datastore' ||
      node.type === 'switch' ||
      node.type === 'vm'
    );
  }
  if (preset === 'windows_ad_sql') {
    if (node.type === 'hypervisor') return true;
    if (node.type === 'vm') return node.meta.osFamily === 'windows';
    if (node.type === 'port') return node.meta.osFamily === 'windows';
    return false;
  }
  if (preset === 'zabbix') {
    if (node.id === 'vm:zbx01' || node.id === 'vm:lnx-db01') return true;
    return allEdges.some(
      (e) =>
        e.type === 'MONITORS' &&
        (e.source === node.id || e.target === node.id)
    );
  }
  if (preset === 'linux_proxy') {
    if (node.type === 'vm' && node.meta.osFamily === 'linux') return true;
    if (node.id === 'vm:app01' || node.type === 'switch') return true;
    if (node.type === 'port' && node.meta.osFamily === 'linux') return true;
    return false;
  }
  return true;
}

/**
 * Pure graph filtering engine supporting entity type toggles, OS filter,
 * focus presets, compact vs detailed socket mode, protocol, evidence, and search.
 */
export function filterDependencyGraph(
  graph: DependencyGraph,
  filters: GraphFilters
): FilteredGraphResult {
  const activeTypes = new Set(
    filters.nodeTypes.filter((t) => !filters.collapsedGroups.includes(t))
  );
  const query = filters.search.trim().toLowerCase();

  let candidateNodes = graph.nodes.filter((n) => activeTypes.has(n.type));

  // Hide detail socket/port nodes in compact ESXi mode unless user expands them
  if (!filters.showDetailNodes) {
    candidateNodes = candidateNodes.filter((n) => !n.meta.isDetailNode);
  }

  // Preset filter
  if (filters.preset !== 'all') {
    candidateNodes = candidateNodes.filter((n) =>
      matchesPreset(n, filters.preset, graph.edges)
    );
  }

  // OS family filter
  if (filters.osFilter !== 'ALL') {
    candidateNodes = candidateNodes.filter((n) => {
      if (n.type === 'hypervisor') return filters.osFilter === 'esxi' || true;
      if (n.type === 'vm') return n.meta.osFamily === filters.osFilter;
      if (n.type === 'port' && n.meta.osFamily) return n.meta.osFamily === filters.osFilter;
      if (n.type === 'datastore' || n.type === 'switch') return filters.osFilter === 'esxi';
      return true;
    });
  }

  // Protocol filter narrows port nodes
  if (filters.protocol !== 'ALL') {
    candidateNodes = candidateNodes.filter((n) => {
      if (n.type !== 'port') return true;
      return n.meta.protocol === filters.protocol;
    });
  }

  // Service state filter narrows service and process nodes
  if (filters.serviceState !== 'ALL') {
    candidateNodes = candidateNodes.filter((n) => {
      if (filters.serviceState === 'unmanaged') {
        if (n.type === 'process') return !n.meta.systemdUnit;
        if (n.type === 'service') return false;
        return true;
      }
      if (n.type === 'service') return n.meta.activeState === filters.serviceState;
      return true;
    });
  }

  const candidateIds = new Set(candidateNodes.map((n) => n.id));

  let candidateEdges = graph.edges.filter(
    (e) => candidateIds.has(e.source) && candidateIds.has(e.target)
  );
  if (filters.evidence !== 'ALL') {
    candidateEdges = candidateEdges.filter((e) => e.evidence === filters.evidence);
  }
  if (filters.protocol !== 'ALL') {
    candidateEdges = candidateEdges.filter(
      (e) => !e.protocol || e.protocol === filters.protocol
    );
  }

  // Search highlights matched nodes and retains direct neighbors for context
  const matchedNodeIds = new Set<string>();
  if (query.length > 0) {
    for (const node of candidateNodes) {
      const haystack = [
        node.label,
        node.subtitle,
        node.type,
        node.id,
        String(node.meta.commandLine ?? ''),
        String(node.meta.user ?? ''),
        String(node.meta.localAddress ?? ''),
        String(node.meta.localPort ?? ''),
        String(node.meta.ipAddress ?? ''),
        String(node.meta.osName ?? ''),
        String(node.meta.displayRole ?? ''),
        String(node.meta.systemdUnit ?? ''),
      ]
        .join(' ')
        .toLowerCase();
      if (haystack.includes(query)) {
        matchedNodeIds.add(node.id);
      }
    }

    const keepIds = new Set<string>(matchedNodeIds);
    for (const edge of candidateEdges) {
      if (matchedNodeIds.has(edge.source)) keepIds.add(edge.target);
      if (matchedNodeIds.has(edge.target)) keepIds.add(edge.source);
    }

    candidateNodes = candidateNodes.filter((n) => keepIds.has(n.id));
    candidateEdges = candidateEdges.filter(
      (e) => keepIds.has(e.source) && keepIds.has(e.target)
    );
  }

  return {
    nodes: candidateNodes,
    edges: candidateEdges,
    matchedNodeIds,
  };
}

/**
 * Computes deterministic left-to-right hierarchical coordinates via dagre.
 */
export function layoutGraphNodes(
  nodes: GraphNodeData[],
  edges: GraphEdgeData[]
): PositionedGraphNode[] {
  if (nodes.length === 0) return [];

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'LR',
    nodesep: 32,
    ranksep: 110,
    marginx: 36,
    marginy: 36,
  });

  for (const node of nodes) {
    const dim = NODE_DIMENSIONS[node.type];
    g.setNode(node.id, { width: dim.width, height: dim.height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  return nodes.map((node) => {
    const dim = NODE_DIMENSIONS[node.type];
    const positioned = g.node(node.id) as { x: number; y: number } | undefined;
    return {
      data: node,
      x: (positioned?.x ?? 0) - dim.width / 2,
      y: (positioned?.y ?? 0) - dim.height / 2,
      width: dim.width,
      height: dim.height,
    };
  });
}

/**
 * Returns adjacent nodes and edges for highlighting a selected node.
 */
export function getNeighborhood(
  edges: GraphEdgeData[],
  selectedNodeId: string | null
): { nodeIds: Set<string>; edgeIds: Set<string> } {
  const nodeIds = new Set<string>();
  const edgeIds = new Set<string>();
  if (!selectedNodeId) return { nodeIds, edgeIds };

  nodeIds.add(selectedNodeId);
  for (const edge of edges) {
    if (edge.source === selectedNodeId || edge.target === selectedNodeId) {
      edgeIds.add(edge.id);
      nodeIds.add(edge.source);
      nodeIds.add(edge.target);
    }
  }
  return { nodeIds, edgeIds };
}

/**
 * Computes impacted node and edge IDs for Outage Blast-Radius simulation on the frontend canvas.
 */
export function computeSimulatedOutage(
  edges: GraphEdgeData[],
  rootNodeId: string | null
): { impactedNodeIds: Set<string>; impactedEdgeIds: Set<string> } {
  const impactedNodeIds = new Set<string>();
  const impactedEdgeIds = new Set<string>();
  if (!rootNodeId) return { impactedNodeIds, impactedEdgeIds };

  const reverseTypes = new Set([
    'AUTHENTICATES_WITH',
    'QUERIES_DB',
    'PROXIES_TO',
    'STORES_ON',
    'CONNECTED_TO_NET',
  ]);

  const queue: Array<{ id: string; depth: number }> = [{ id: rootNodeId, depth: 0 }];
  impactedNodeIds.add(rootNodeId);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.depth >= 3) continue;

    for (const edge of edges) {
      if (edge.source === curr.id && !impactedNodeIds.has(edge.target)) {
        impactedNodeIds.add(edge.target);
        impactedEdgeIds.add(edge.id);
        queue.push({ id: edge.target, depth: curr.depth + 1 });
      }
      if (
        reverseTypes.has(edge.type) &&
        edge.target === curr.id &&
        !impactedNodeIds.has(edge.source)
      ) {
        impactedNodeIds.add(edge.source);
        impactedEdgeIds.add(edge.id);
        queue.push({ id: edge.source, depth: curr.depth + 1 });
      }
    }
  }

  return { impactedNodeIds, impactedEdgeIds };
}
