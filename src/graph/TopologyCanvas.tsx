import { useCallback, useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import type { DependencyGraph, GraphEdgeData, GraphFilters, GraphNodeData } from '../types/topology';
import {
  computeSimulatedOutage,
  filterDependencyGraph,
  getNeighborhood,
  layoutGraphNodes,
} from '../utils/layout';
import { edgeStrokeColor } from '../utils/format';
import { nodeTypes, type TopologyNodeCustomData } from './CustomNodes';

interface TopologyCanvasProps {
  graph: DependencyGraph;
  filters: GraphFilters;
  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  outageNodeId: string | null;
  onSelectNode: (node: GraphNodeData | null) => void;
  onSelectEdge: (edge: GraphEdgeData | null) => void;
  onClearOutage: () => void;
}

function minimapNodeColor(node: Node): string {
  const custom = node.data as unknown as TopologyNodeCustomData | undefined;
  if (custom?.outageOrigin) return '#EF4444';
  if (custom?.outageImpacted) return '#F59E0B';
  switch (custom?.raw?.type) {
    case 'hypervisor':
      return '#818CF8';
    case 'server':
      return '#E2E8F0';
    case 'vm':
      return custom.raw.meta.osFamily === 'windows' ? '#60A5FA' : '#2DD4BF';
    case 'datastore':
      return '#CBD5E1';
    case 'switch':
      return '#22D3EE';
    case 'service':
      return '#34D399';
    case 'process':
      return '#60A5FA';
    case 'port':
      return '#F59E0B';
    case 'interface':
      return '#22D3EE';
    case 'ip':
      return '#94A3B8';
    default:
      return '#475569';
  }
}

function InnerTopologyCanvas({
  graph,
  filters,
  selectedNodeId,
  selectedEdgeId,
  outageNodeId,
  onSelectNode,
  onSelectEdge,
  onClearOutage,
}: TopologyCanvasProps) {
  const { fitView } = useReactFlow();

  const filtered = useMemo(
    () => filterDependencyGraph(graph, filters),
    [graph, filters]
  );

  const neighborhood = useMemo(
    () => getNeighborhood(filtered.edges, selectedNodeId),
    [filtered.edges, selectedNodeId]
  );

  const outage = useMemo(
    () => computeSimulatedOutage(filtered.edges, outageNodeId),
    [filtered.edges, outageNodeId]
  );

  const laidOut = useMemo(
    () => layoutGraphNodes(filtered.nodes, filtered.edges),
    [filtered.nodes, filtered.edges]
  );

  const rfNodes = useMemo<Node[]>(() => {
    const hasOutage = Boolean(outageNodeId);
    const hasSelection = Boolean(selectedNodeId || selectedEdgeId);
    const selectedEdge = selectedEdgeId
      ? filtered.edges.find((e) => e.id === selectedEdgeId) ?? null
      : null;

    return laidOut.map((item) => {
      const inSelectedEdge =
        selectedEdge !== null &&
        (item.data.id === selectedEdge.source || item.data.id === selectedEdge.target);
      const isOutageOrigin = item.data.id === outageNodeId;
      const isOutageImpacted = hasOutage && !isOutageOrigin && outage.impactedNodeIds.has(item.data.id);
      const isHighlighted = neighborhood.nodeIds.has(item.data.id) || inSelectedEdge;
      const isDimmed = hasOutage
        ? !outage.impactedNodeIds.has(item.data.id)
        : hasSelection && !isHighlighted;

      return {
        id: item.data.id,
        type: 'topology',
        position: { x: item.x, y: item.y },
        width: item.width,
        height: item.height,
        draggable: true,
        selectable: true,
        data: {
          raw: item.data,
          highlighted: isHighlighted,
          dimmed: isDimmed,
          selectedNode: item.data.id === selectedNodeId,
          matched: filtered.matchedNodeIds.has(item.data.id),
          outageOrigin: isOutageOrigin,
          outageImpacted: isOutageImpacted,
        } satisfies TopologyNodeCustomData,
      };
    });
  }, [
    laidOut,
    neighborhood.nodeIds,
    selectedNodeId,
    selectedEdgeId,
    filtered.edges,
    filtered.matchedNodeIds,
    outageNodeId,
    outage.impactedNodeIds,
  ]);

  const rfEdges = useMemo<Edge[]>(() => {
    const hasOutage = Boolean(outageNodeId);
    const hasSelection = Boolean(selectedNodeId || selectedEdgeId);

    return filtered.edges.map((edge) => {
      const isSelected = edge.id === selectedEdgeId;
      const isAdjacent = neighborhood.edgeIds.has(edge.id);
      const isImpactedEdge = hasOutage && outage.impactedEdgeIds.has(edge.id);
      const active = isSelected || isAdjacent || isImpactedEdge;

      const baseColor = edgeStrokeColor(edge.type, edge.evidence);
      const stroke = isImpactedEdge
        ? '#EF4444'
        : isSelected
          ? '#EDF2F8'
          : baseColor;

      const showLabel =
        active ||
        isImpactedEdge ||
        edge.evidence === 'UNKNOWN' ||
        (filters.preset !== 'all' &&
          ['AUTHENTICATES_WITH', 'QUERIES_DB', 'PROXIES_TO', 'BACKS_UP'].includes(edge.type));

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'smoothstep',
        label: showLabel
          ? isImpactedEdge
            ? `IMPACTED · ${edge.type}`
            : active
              ? `${edge.type}${edge.port ? ` :${edge.port}` : ''}`
              : edge.type
          : undefined,
        animated: isImpactedEdge || (isSelected && ['CONNECTS_TO', 'PROXIES_TO', 'QUERIES_DB'].includes(edge.type)),
        style: {
          stroke,
          strokeWidth: isImpactedEdge ? 2.5 : isSelected ? 2.4 : active ? 2 : 1.4,
          strokeDasharray:
            edge.evidence === 'INFERRED'
              ? '5 4'
              : edge.evidence === 'UNKNOWN'
                ? '3 3'
                : edge.type === 'MONITORS'
                  ? '4 3'
                  : undefined,
          opacity: hasOutage
            ? isImpactedEdge
              ? 1
              : 0.1
            : hasSelection && !active
              ? 0.14
              : 0.9,
        },
        labelStyle: {
          fill: isImpactedEdge
            ? '#FCA5A5'
            : active
              ? '#EDF2F8'
              : edge.evidence === 'UNKNOWN'
                ? '#F87171'
                : '#8FA2B6',
          fontSize: 9.5,
          fontFamily: '"JetBrains Mono", monospace',
          fontWeight: active || isImpactedEdge ? 600 : 500,
        },
        labelBgStyle: {
          fill: '#0B1016',
          fillOpacity: 0.92,
        },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 3,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 13,
          height: 13,
        },
        data: { raw: edge },
      };
    });
  }, [
    filtered.edges,
    neighborhood.edgeIds,
    selectedNodeId,
    selectedEdgeId,
    outageNodeId,
    outage.impactedEdgeIds,
    filters.preset,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(rfNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(rfEdges);

  useEffect(() => {
    setNodes(rfNodes);
  }, [rfNodes, setNodes]);

  useEffect(() => {
    setEdges(rfEdges);
  }, [rfEdges, setEdges]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fitView({ padding: 0.16, duration: 220 });
    }, 120);
    return () => window.clearTimeout(id);
  }, [
    graph.generatedAt,
    filters.preset,
    filters.showDetailNodes,
    filters.osFilter,
    filters.collapsedGroups.length,
    outageNodeId,
    fitView,
  ]);

  const handleNodeClick = useCallback(
    (_evt: React.MouseEvent, node: Node) => {
      const custom = node.data as unknown as TopologyNodeCustomData;
      onSelectEdge(null);
      onSelectNode(custom.raw);
    },
    [onSelectNode, onSelectEdge]
  );

  const handleEdgeClick = useCallback(
    (_evt: React.MouseEvent, edge: Edge) => {
      const edgeData = (edge.data as { raw?: GraphEdgeData } | undefined)?.raw ?? null;
      onSelectNode(null);
      onSelectEdge(edgeData);
    },
    [onSelectNode, onSelectEdge]
  );

  const handlePaneClick = useCallback(() => {
    onSelectNode(null);
    onSelectEdge(null);
  }, [onSelectNode, onSelectEdge]);

  if (filtered.nodes.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center rounded-md border border-[#222E3D] bg-[#0B1016] px-6 text-center">
        <p className="text-sm font-medium text-[#E6EDF5]">No topology entities match your current filters</p>
        <p className="mt-1 max-w-md text-xs text-[#8FA2B6]">
          Clear your search query or adjust the focus preset and OS filters to restore the graph.
        </p>
      </div>
    );
  }

  const outageNode = outageNodeId
    ? graph.nodes.find((n) => n.id === outageNodeId) ?? null
    : null;

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-md border border-[#222E3D] bg-[#0B1016]"
      data-testid="topology-canvas"
      data-node-count={filtered.nodes.length}
      data-edge-count={filtered.edges.length}
    >
      {outageNode && (
        <div className="absolute left-3 right-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#7F1D1D] bg-[#241012]/95 px-3.5 py-2 text-[12px] text-[#FECACA]">
          <span>
            Outage simulation active for <strong className="font-mono text-white">{outageNode.label}</strong> ·{' '}
            {Math.max(0, outage.impactedNodeIds.size - 1)} downstream resource(s) impacted
          </span>
          <button
            type="button"
            onClick={onClearOutage}
            className="rounded border border-[#991B1B] bg-[#3B1519] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#521C22]"
          >
            Exit Simulation
          </button>
        </div>
      )}

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.18}
        maxZoom={2}
        proOptions={{ hideAttribution: false }}
        nodesConnectable={false}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#1D2735" />
        <Controls showInteractive={false} />
        <MiniMap
          style={{ width: 132, height: 78, opacity: 0.88 }}
          nodeColor={minimapNodeColor}
          maskColor="rgba(11, 16, 22, 0.72)"
          pannable
          zoomable
        />
      </ReactFlow>

      {/* Bottom-left relationship legend */}
      <div className="pointer-events-none absolute bottom-3 left-14 z-10 hidden flex-wrap items-center gap-3 rounded-md border border-[#222E3D] bg-[#0F151D]/92 px-3 py-1.5 text-[10.5px] text-[#96A7BA] sm:flex">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 bg-[#10B981]" aria-hidden="true" />
          Monitors
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 bg-[#F59E0B]" aria-hidden="true" />
          Auth / AD
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 bg-[#EAB308]" aria-hidden="true" />
          DB Query
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 bg-[#60A5FA]" aria-hidden="true" />
          Proxy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 bg-[#38BDF8]" aria-hidden="true" />
          Backup
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-3.5 border-t-2 border-dotted border-[#DC2626]" aria-hidden="true" />
          Unknown
        </span>
        <span className="text-[#536375]">·</span>
        <span className="font-mono text-[#CBD5E1]">
          {filtered.nodes.length} nodes · {filtered.edges.length} edges
        </span>
      </div>
    </div>
  );
}

export function TopologyCanvas(props: TopologyCanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerTopologyCanvas {...props} />
    </ReactFlowProvider>
  );
}
