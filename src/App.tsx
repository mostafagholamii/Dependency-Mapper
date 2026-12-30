import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Info, RefreshCw } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { DependencyMatrixView } from './components/DependencyMatrixView';
import { FilterBar } from './components/FilterBar';
import { InfrastructureView } from './components/InfrastructureView';
import { InspectorDrawer } from './components/InspectorDrawer';
import { NetworkView } from './components/NetworkView';
import { OverviewStrip } from './components/OverviewStrip';
import { PortsView } from './components/PortsView';
import { ProcessesView } from './components/ProcessesView';
import { SecurityView } from './components/SecurityView';
import { ServicesView } from './components/ServicesView';
import { SnapshotsView } from './components/SnapshotsView';
import { TopologyCanvas } from './graph/TopologyCanvas';
import { fetchFullDiscovery, refreshDiscovery } from './services/api';
import type {
  AppView,
  DataSourceMode,
  DiscoveryResult,
  GraphEdgeData,
  GraphFilters,
  GraphNodeData,
  NodeType,
} from './types/topology';
import { triggerFileDownload } from './utils/format';
import { ALL_NODE_TYPES } from './utils/layout';

function createInitialFilters(source: DataSourceMode): GraphFilters {
  return {
    search: '',
    nodeTypes: [...ALL_NODE_TYPES],
    protocol: 'ALL',
    evidence: 'ALL',
    serviceState: 'ALL',
    osFilter: 'ALL',
    preset: 'all',
    showDetailNodes: source === 'live',
    collapsedGroups: [],
  };
}

export default function App() {
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('esxi');
  const [activeView, setActiveView] = useState<AppView>('topology');
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [filters, setFilters] = useState<GraphFilters>(() => createInitialFilters('esxi'));
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdgeData | null>(null);
  const [outageNodeId, setOutageNodeId] = useState<string | null>(null);

  const loadSource = useCallback(async (mode: DataSourceMode) => {
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    setSelectedEdge(null);
    setOutageNodeId(null);
    try {
      const data = await fetchFullDiscovery(mode);
      setDiscovery(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSource(sourceMode);
  }, [sourceMode, loadSource]);

  const handleChangeSource = useCallback(
    (nextMode: DataSourceMode) => {
      if (nextMode === sourceMode) return;
      setSelectedNode(null);
      setSelectedEdge(null);
      setOutageNodeId(null);
      setSourceMode(nextMode);
      setFilters(createInitialFilters(nextMode));
      if (nextMode === 'live' && activeView === 'infrastructure') {
        setActiveView('topology');
      }
    },
    [sourceMode, activeView]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const fresh = await refreshDiscovery(sourceMode);
      setDiscovery(fresh);
      if (selectedNode) {
        setSelectedNode(fresh.graph.nodes.find((n) => n.id === selectedNode.id) ?? null);
      }
      if (selectedEdge) {
        setSelectedEdge(fresh.graph.edges.find((e) => e.id === selectedEdge.id) ?? null);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRefreshing(false);
    }
  }, [sourceMode, selectedNode, selectedEdge]);

  const handleFocusNode = useCallback(
    (nodeId: string, fallbackHostName?: string) => {
      if (!discovery) return;
      const found =
        discovery.graph.nodes.find((n) => n.id === nodeId) ??
        (fallbackHostName
          ? discovery.graph.nodes.find(
              (n) =>
                (n.type === 'vm' || n.type === 'hypervisor') &&
                n.label === fallbackHostName
            )
          : undefined);
      if (found) {
        setActiveView('topology');
        setFilters((prev) => ({
          ...prev,
          preset: 'all',
          osFilter: 'ALL',
          showDetailNodes: found.meta.isDetailNode ? true : prev.showDetailNodes,
          collapsedGroups: prev.collapsedGroups.filter((t) => t !== found.type),
        }));
        setSelectedEdge(null);
        setSelectedNode(found);
      }
    },
    [discovery]
  );

  const handleSimulateOutage = useCallback(
    (nodeId: string) => {
      handleFocusNode(nodeId);
      setOutageNodeId(nodeId);
    },
    [handleFocusNode]
  );

  const handleExportJson = useCallback(() => {
    if (!discovery) return;
    triggerFileDownload(
      `${discovery.system.hostname}-${discovery.sourceMode}-topology.json`,
      JSON.stringify(discovery, null, 2),
      'application/json'
    );
  }, [discovery]);

  const nodeCounts = useMemo<Record<NodeType, number>>(() => {
    const counts: Record<NodeType, number> = {
      hypervisor: 0,
      server: 0,
      vm: 0,
      datastore: 0,
      switch: 0,
      service: 0,
      process: 0,
      port: 0,
      interface: 0,
      ip: 0,
    };
    if (!discovery) return counts;
    for (const n of discovery.graph.nodes) {
      counts[n.type] += 1;
    }
    return counts;
  }, [discovery]);

  return (
    <AppShell
      activeView={activeView}
      onSelectView={setActiveView}
      sourceMode={sourceMode}
      onChangeSource={handleChangeSource}
      system={discovery?.system ?? null}
      lastUpdated={discovery?.timestamp ?? null}
      refreshing={refreshing}
      onRefresh={() => void handleRefresh()}
      onExportJson={handleExportJson}
      mobileNavOpen={mobileNavOpen}
      onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
    >
      {loading && (
        <div className="flex flex-1 flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-16 animate-pulse rounded-md border border-[#222E3D] bg-[#111822]"
              />
            ))}
          </div>
          <div className="min-h-[500px] flex-1 animate-pulse rounded-md border border-[#222E3D] bg-[#0F151D]" />
        </div>
      )}

      {!loading && error && !discovery && (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-md border border-[#5B2626] bg-[#1A1010] px-6 py-12 text-center"
        >
          <AlertTriangle className="h-6 w-6 text-[#F87171]" aria-hidden="true" />
          <h2 className="mt-3 text-[15px] font-semibold text-[#E6EDF5]">
            Unable to load discovery data
          </h2>
          <p className="mt-1 max-w-md text-[12px] text-[#FCA5A5]">{error}</p>
          <button
            type="button"
            onClick={() => void loadSource(sourceMode)}
            className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-[12px] font-medium text-white hover:bg-[#1D4ED8]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!loading && discovery && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#5B2626] bg-[#211111] px-3.5 py-2 text-[12px] text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {/* Compact KPI Strip */}
          <OverviewStrip
            summary={discovery.summary}
            sourceMode={sourceMode}
            onQuickNavigate={(view) => setActiveView(view)}
          />

          {/* Honest Mode Banner */}
          {discovery.isSimulated ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#283B55] bg-[#101A26] px-3.5 py-2 text-[12px] text-[#BFDBFE]">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                <span>
                  Viewing the <strong>ESXi 8 Reference Lab</strong> (4 Windows Servers, Zabbix 7, 3 Linux VMs, vSwitches &amp; datastores). Simulated architectural model.
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleChangeSource('live')}
                className="font-medium text-[#93C5FD] underline underline-offset-2 hover:text-white whitespace-nowrap"
              >
                Switch to Live Host (/proc)
              </button>
            </div>
          ) : (
            discovery.summary.permissionWarnings > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3E3019] bg-[#18140D] px-3.5 py-2 text-[12px] text-[#E7C27D]">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                  <span>
                    Partial visibility as <span className="font-mono">{discovery.system.currentUser}</span>
                    {discovery.summary.unattributedPorts > 0
                      ? ` · ${discovery.summary.unattributedPorts} listening port(s) have hidden PID ownership`
                      : ''}
                    {!discovery.system.systemdAvailable ? ' · systemd unavailable on this host' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('security')}
                  className="font-medium text-[#FCD34D] underline underline-offset-2 hover:text-white whitespace-nowrap"
                >
                  View details
                </button>
              </div>
            )
          )}

          {activeView === 'topology' && (
            <div className="flex min-h-0 flex-1 flex-col gap-2.5">
              <FilterBar
                sourceMode={sourceMode}
                filters={filters}
                onChange={setFilters}
                nodeCounts={nodeCounts}
              />

              <div className="flex h-[calc(100vh-300px)] min-h-[430px] flex-col gap-3 lg:flex-row">
                <div className="h-full min-h-[400px] flex-1">
                  <TopologyCanvas
                    graph={discovery.graph}
                    filters={filters}
                    selectedNodeId={selectedNode?.id ?? null}
                    selectedEdgeId={selectedEdge?.id ?? null}
                    outageNodeId={outageNodeId}
                    onSelectNode={setSelectedNode}
                    onSelectEdge={setSelectedEdge}
                    onClearOutage={() => setOutageNodeId(null)}
                  />
                </div>
                {(selectedNode || selectedEdge) && (
                  <InspectorDrawer
                    sourceMode={sourceMode}
                    selectedNode={selectedNode}
                    selectedEdge={selectedEdge}
                    outageNodeId={outageNodeId}
                    onToggleOutage={setOutageNodeId}
                    onClose={() => {
                      setSelectedNode(null);
                      setSelectedEdge(null);
                    }}
                    onFocusNode={handleFocusNode}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1C2633] pt-1.5 text-[11px] text-[#7E92A8]">
                <div className="flex flex-wrap items-center gap-2 font-mono">
                  <span className="text-[#34D399]">
                    {discovery.graph.stats.observedEdges} observed
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F59E0B]">
                    {discovery.graph.stats.inferredEdges} inferred
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F87171]">
                    {discovery.graph.stats.unknownEdges} unknown
                  </span>
                </div>
                <span className="font-mono">
                  {discovery.system.osName} · {discovery.sourceLabel} · {discovery.durationMs}ms
                </span>
              </div>
            </div>
          )}

          {activeView === 'infrastructure' && discovery.hypervisor && (
            <InfrastructureView
              hypervisor={discovery.hypervisor}
              singlePointsOfFailure={discovery.singlePointsOfFailure ?? []}
              onLocateNode={handleFocusNode}
              onSimulateOutage={handleSimulateOutage}
            />
          )}

          {activeView === 'dependencies' && (
            <DependencyMatrixView
              graph={discovery.graph}
              hostname={discovery.system.hostname}
              onInspectNode={handleFocusNode}
            />
          )}

          {activeView === 'processes' && (
            <ProcessesView
              processes={discovery.processes}
              onInspectInGraph={handleFocusNode}
            />
          )}

          {activeView === 'ports' && (
            <PortsView
              ports={discovery.ports}
              onInspectInGraph={handleFocusNode}
            />
          )}

          {activeView === 'services' && (
            <ServicesView
              services={discovery.services}
              systemdAvailable={discovery.system.systemdAvailable}
              systemdReason={discovery.system.systemdReason}
              onInspectInGraph={handleFocusNode}
            />
          )}

          {activeView === 'network' && (
            <NetworkView
              interfaces={discovery.interfaces}
              connections={discovery.connections}
            />
          )}

          {activeView === 'snapshots' && <SnapshotsView sourceMode={sourceMode} />}

          {activeView === 'security' && (
            <SecurityView
              system={discovery.system}
              errors={discovery.errors}
              warnings={discovery.warnings}
            />
          )}
        </div>
      )}
    </AppShell>
  );
}
