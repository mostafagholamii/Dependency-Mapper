import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Flame, HelpCircle, X } from 'lucide-react';
import type {
  DataSourceMode,
  EvidenceLevel,
  GraphEdgeData,
  GraphNodeData,
  ImpactReport,
} from '../types/topology';
import { fetchNodeImpact } from '../services/api';
import {
  bindScopeShortLabel,
  evidenceColorClass,
  formatBytes,
  formatTimestamp,
  formatUptime,
  nodeTypeLabel,
} from '../utils/format';

interface InspectorDrawerProps {
  sourceMode: DataSourceMode;
  selectedNode: GraphNodeData | null;
  selectedEdge: GraphEdgeData | null;
  outageNodeId: string | null;
  onToggleOutage: (nodeId: string | null) => void;
  onClose: () => void;
  onFocusNode?: (nodeId: string) => void;
}

function EvidenceBadge({ evidence }: { evidence: EvidenceLevel }) {
  const Icon =
    evidence === 'OBSERVED'
      ? CheckCircle2
      : evidence === 'INFERRED'
        ? AlertTriangle
        : HelpCircle;
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-medium ${evidenceColorClass(evidence)}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {evidence}
    </span>
  );
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#1E2936] py-2 text-[12px]">
      <dt className="shrink-0 text-[#7E92A8]">{label}</dt>
      <dd className={`min-w-0 break-all text-right text-[#E6EDF5] ${mono ? 'font-mono text-[11px]' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

export function InspectorDrawer({
  sourceMode,
  selectedNode,
  selectedEdge,
  outageNodeId,
  onToggleOutage,
  onClose,
  onFocusNode,
}: InspectorDrawerProps) {
  const [impact, setImpact] = useState<ImpactReport | null>(null);
  const [loadingImpact, setLoadingImpact] = useState(false);

  useEffect(() => {
    if (!selectedNode) {
      setImpact(null);
      return;
    }
    let cancelled = false;
    setLoadingImpact(true);
    fetchNodeImpact(selectedNode.id, sourceMode)
      .then((res) => {
        if (!cancelled) setImpact(res);
      })
      .catch(() => {
        if (!cancelled) setImpact(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingImpact(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedNode, sourceMode]);

  if (!selectedNode && !selectedEdge) {
    return null;
  }

  const isSimulatingThis = selectedNode !== null && outageNodeId === selectedNode.id;

  return (
    <aside
      aria-label="Entity and evidence inspector"
      className="flex h-full w-full shrink-0 flex-col overflow-hidden rounded-md border border-[#222E3D] bg-[#0F151D] lg:w-[356px]"
    >
      <div className="flex items-center justify-between border-b border-[#222E3D] px-4 py-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-[#7E92A8]">
            {selectedEdge ? 'Relationship Evidence' : nodeTypeLabel(selectedNode!.type)}
          </div>
          <h2 className="truncate font-mono text-[13px] font-semibold text-[#E6EDF5]">
            {selectedEdge ? selectedEdge.type : selectedNode!.label}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector panel"
          className="rounded p-1.5 text-[#8FA2B6] transition-colors hover:bg-[#1A2431] hover:text-[#E6EDF5]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {selectedEdge && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[#1E2936] pb-3">
              <EvidenceBadge evidence={selectedEdge.evidence} />
              <span className="font-mono text-[11px] text-[#96A7BA]">
                Confidence {Math.round(selectedEdge.confidence * 100)}%
              </span>
            </div>

            <p className="text-[12px] leading-relaxed text-[#CBD5E1]">
              {selectedEdge.description}
            </p>

            <dl>
              <DetailRow label="Type" value={selectedEdge.type} mono />
              <DetailRow label="Source" value={selectedEdge.source} mono />
              <DetailRow label="Target" value={selectedEdge.target} mono />
              {selectedEdge.protocol && (
                <DetailRow
                  label="Protocol / Port"
                  value={`${selectedEdge.protocol}${selectedEdge.port ? ` :${selectedEdge.port}` : ''}`}
                  mono
                />
              )}
              {selectedEdge.criticality && (
                <DetailRow label="Criticality" value={selectedEdge.criticality} mono />
              )}
              <DetailRow label="Evidence Source" value={selectedEdge.evidenceSource} mono />
              <DetailRow label="Timestamp" value={formatTimestamp(selectedEdge.timestamp)} mono />
            </dl>

            {onFocusNode && (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onFocusNode(selectedEdge.source)}
                  className="flex-1 rounded-md border border-[#222E3D] bg-[#141C26] px-2.5 py-1.5 text-[11px] font-medium text-[#E6EDF5] hover:bg-[#1B2634]"
                >
                  Inspect Source
                </button>
                <button
                  type="button"
                  onClick={() => onFocusNode(selectedEdge.target)}
                  className="flex-1 rounded-md border border-[#222E3D] bg-[#141C26] px-2.5 py-1.5 text-[11px] font-medium text-[#E6EDF5] hover:bg-[#1B2634]"
                >
                  Inspect Target
                </button>
              </div>
            )}
          </div>
        )}

        {selectedNode && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-[12px] text-[#96A7BA]">{selectedNode.subtitle}</div>
            </div>

            <button
              type="button"
              onClick={() => onToggleOutage(isSimulatingThis ? null : selectedNode.id)}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-[12px] font-medium transition-colors ${
                isSimulatingThis
                  ? 'border-[#991B1B] bg-[#3B1519] text-white hover:bg-[#521C22]'
                  : 'border-[#5B2626] bg-[#1E1113] text-[#FCA5A5] hover:bg-[#2C1619]'
              }`}
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {isSimulatingThis ? 'Clear Outage Simulation' : 'Simulate Outage Blast Radius'}
            </button>

            <dl>
              {selectedNode.type === 'hypervisor' && (
                <>
                  <DetailRow label="Product" value={String(selectedNode.meta.product ?? '')} />
                  <DetailRow label="Hardware" value={String(selectedNode.meta.hardwareModel ?? '')} />
                  <DetailRow label="CPU" value={String(selectedNode.meta.cpuModel ?? '')} />
                  <DetailRow label="vCPU Allocation" value={`${selectedNode.meta.allocatedVcpu} / ${selectedNode.meta.physicalCores} cores`} mono />
                  <DetailRow label="Memory Allocation" value={`${selectedNode.meta.memoryAllocatedGb} / ${selectedNode.meta.memoryTotalGb} GB`} mono />
                  <DetailRow label="Management IP" value={String(selectedNode.meta.managementIp ?? '')} mono />
                  <DetailRow label="Cluster" value={`${selectedNode.meta.datacenter} · ${selectedNode.meta.clusterName}`} />
                  <DetailRow label="Uptime" value={formatUptime(Number(selectedNode.meta.uptimeSeconds ?? 0))} mono />
                </>
              )}

              {selectedNode.type === 'vm' && (
                <>
                  <DetailRow label="Role" value={String(selectedNode.meta.displayRole ?? '')} />
                  <DetailRow label="Operating System" value={String(selectedNode.meta.osName ?? '')} />
                  <DetailRow label="IP Address" value={String(selectedNode.meta.ipAddress ?? '')} mono />
                  <DetailRow label="Port Group" value={`${selectedNode.meta.portGroup} (VLAN ${selectedNode.meta.vlanId})`} mono />
                  <DetailRow label="Sizing" value={`${selectedNode.meta.vcpu} vCPU · ${selectedNode.meta.memoryGb} GB RAM · ${selectedNode.meta.diskGb} GB`} mono />
                  <DetailRow label="Datastore" value={String(selectedNode.meta.datastore ?? '')} mono />
                  <DetailRow label="Zabbix Monitored" value={selectedNode.meta.monitoredByZabbix ? 'Yes (Agent 2)' : 'No'} />
                  <DetailRow label="Backup Job" value={selectedNode.meta.backupProtected ? String(selectedNode.meta.backupJobName) : 'Not configured'} />
                  <DetailRow label="Criticality" value={String(selectedNode.meta.criticality ?? 'medium')} mono />
                </>
              )}

              {selectedNode.type === 'datastore' && (
                <>
                  <DetailRow label="Type" value={String(selectedNode.meta.type ?? '')} mono />
                  <DetailRow label="Used / Total" value={`${selectedNode.meta.usedGb} GB / ${selectedNode.meta.capacityGb} GB (${selectedNode.meta.utilizationPct}%)`} mono />
                  <DetailRow label="Free Space" value={`${selectedNode.meta.freeGb} GB`} mono />
                  <DetailRow label="Storage Tier" value={String(selectedNode.meta.tier ?? '')} />
                </>
              )}

              {selectedNode.type === 'switch' && (
                <>
                  <DetailRow label="Name" value={String(selectedNode.meta.name ?? '')} mono />
                  <DetailRow label="MTU" value={String(selectedNode.meta.mtu ?? '')} mono />
                  <DetailRow label="Uplinks" value={Array.isArray(selectedNode.meta.uplinks) ? selectedNode.meta.uplinks.join(', ') : ''} mono />
                  <DetailRow label="Port Groups" value={Array.isArray(selectedNode.meta.portGroups) ? selectedNode.meta.portGroups.join(', ') : ''} />
                </>
              )}

              {selectedNode.type === 'server' && (
                <>
                  <DetailRow label="Hostname" value={String(selectedNode.meta.hostname ?? '')} mono />
                  <DetailRow label="OS" value={String(selectedNode.meta.osName ?? '')} />
                  <DetailRow label="Kernel" value={String(selectedNode.meta.kernel ?? '')} mono />
                  <DetailRow label="Architecture" value={String(selectedNode.meta.architecture ?? '')} mono />
                  <DetailRow label="CPUs" value={String(selectedNode.meta.cpuCount ?? '')} mono />
                  <DetailRow label="Memory Used" value={`${formatBytes(Number(selectedNode.meta.memoryUsedBytes ?? 0))} / ${formatBytes(Number(selectedNode.meta.memoryTotalBytes ?? 0))}`} mono />
                  <DetailRow label="Uptime" value={formatUptime(Number(selectedNode.meta.uptimeSeconds ?? 0))} mono />
                  <DetailRow label="Systemd" value={selectedNode.meta.systemdAvailable ? 'Active' : 'Unavailable'} />
                </>
              )}

              {selectedNode.type === 'process' && (
                <>
                  <DetailRow label="PID / PPID" value={`${selectedNode.meta.pid} / ${selectedNode.meta.ppid}`} mono />
                  <DetailRow label="User" value={`${selectedNode.meta.user} (UID ${selectedNode.meta.uid})`} mono />
                  <DetailRow label="State" value={String(selectedNode.meta.state ?? '—')} mono />
                  <DetailRow label="Service Unit" value={String(selectedNode.meta.systemdUnit ?? 'Unmanaged process')} mono />
                  <DetailRow label="Memory RSS" value={`${formatBytes(Number(selectedNode.meta.memoryRssBytes ?? 0))} (${selectedNode.meta.memoryPercent}%)`} mono />
                  <DetailRow label="Executable" value={String(selectedNode.meta.executablePath ?? 'Restricted by permissions')} mono />
                </>
              )}

              {selectedNode.type === 'service' && (
                <>
                  <DetailRow label="Unit" value={String(selectedNode.meta.unitName ?? '')} mono />
                  <DetailRow label="Active State" value={`${selectedNode.meta.activeState} (${selectedNode.meta.subState})`} mono />
                  <DetailRow label="Main PID" value={String(selectedNode.meta.mainPid ?? '—')} mono />
                  <DetailRow label="Unit Type" value={String(selectedNode.meta.unitType ?? '—')} mono />
                </>
              )}

              {selectedNode.type === 'port' && (
                <>
                  <DetailRow label="Protocol" value={`${selectedNode.meta.protocol} (${selectedNode.meta.ipVersion})`} mono />
                  <DetailRow label="Local Address" value={`${selectedNode.meta.localAddress}:${selectedNode.meta.localPort}`} mono />
                  <DetailRow label="Bind Scope" value={bindScopeShortLabel(selectedNode.meta.bindScope as Parameters<typeof bindScopeShortLabel>[0])} />
                  <DetailRow label="Owning PID" value={selectedNode.meta.owningPid ? `${selectedNode.meta.processName} (PID ${selectedNode.meta.owningPid})` : 'Unknown (restricted)'} mono />
                  <DetailRow label="Socket Inode" value={String(selectedNode.meta.inode ?? '—')} mono />
                </>
              )}

              {selectedNode.type === 'interface' && (
                <>
                  <DetailRow label="Interface" value={String(selectedNode.meta.name ?? '')} mono />
                  <DetailRow label="State" value={String(selectedNode.meta.operState ?? '')} mono />
                  <DetailRow label="Type" value={String(selectedNode.meta.interfaceType ?? '')} />
                  <DetailRow label="MAC Address" value={String(selectedNode.meta.macAddress ?? 'None')} mono />
                  <DetailRow label="MTU" value={String(selectedNode.meta.mtu ?? '—')} mono />
                </>
              )}

              {selectedNode.type === 'ip' && (
                <>
                  <DetailRow label="Address" value={String(selectedNode.meta.address ?? '')} mono />
                  <DetailRow label="Family" value={String(selectedNode.meta.family ?? '')} mono />
                  <DetailRow label="Scope" value={String(selectedNode.meta.scope ?? '')} mono />
                </>
              )}
            </dl>

            {selectedNode.type === 'vm' && selectedNode.meta.notes && (
              <p className="rounded border border-[#1E2936] bg-[#0B1016] p-2.5 text-[11.5px] leading-relaxed text-[#CBD5E1]">
                {String(selectedNode.meta.notes)}
              </p>
            )}

            {selectedNode.type === 'process' && (
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#7E92A8]">
                  <span>Command line</span>
                  {Number(selectedNode.meta.redactedArgumentsCount ?? 0) > 0 && (
                    <span className="font-mono text-[#F59E0B]">
                      {String(selectedNode.meta.redactedArgumentsCount)} secret(s) redacted
                    </span>
                  )}
                </div>
                <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded border border-[#222E3D] bg-[#0B1016] p-2.5 font-mono text-[11px] text-[#C5D3E2]">
                  {String(selectedNode.meta.commandLine ?? '')}
                </pre>
              </div>
            )}

            {selectedNode.type === 'port' && selectedNode.meta.exposureNote && (
              <div className="rounded border border-[#3E3019] bg-[#1E180E] p-2.5 text-[11px] leading-relaxed text-[#E7C27D]">
                {String(selectedNode.meta.exposureNote)}
              </div>
            )}

            {/* Impact / Blast Radius */}
            <div className="border-t border-[#1E2936] pt-3">
              <h3 className="text-[12px] font-semibold text-[#E6EDF5]">
                Dependency impact
              </h3>
              {loadingImpact ? (
                <p className="mt-1.5 text-[11px] text-[#7E92A8]">Analyzing graph edges…</p>
              ) : impact ? (
                <div className="mt-1.5 space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-[#96A7BA]">
                    {impact.summary}
                  </p>
                  {impact.upstreamNodes.length > 0 && (
                    <div>
                      <div className="mb-1 text-[11px] text-[#7E92A8]">
                        Upstream ({impact.upstreamNodes.length})
                      </div>
                      <div className="space-y-1">
                        {impact.upstreamNodes.slice(0, 8).map((item) => (
                          <button
                            key={`up-${item.node.id}-${item.relationship}`}
                            type="button"
                            onClick={() => onFocusNode?.(item.node.id)}
                            className="flex w-full items-center justify-between gap-2 rounded border border-[#1E2936] bg-[#0B1016] px-2 py-1.5 text-left text-[11px] hover:border-[#33465E]"
                          >
                            <span className="truncate font-mono text-[#E6EDF5]">
                              {item.node.label}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-[#7E92A8]">
                              {item.relationship}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {impact.downstreamNodes.length > 0 && (
                    <div>
                      <div className="mb-1 text-[11px] text-[#7E92A8]">
                        Impacted downstream ({impact.downstreamNodes.length})
                      </div>
                      <div className="space-y-1">
                        {impact.downstreamNodes.slice(0, 10).map((item) => (
                          <button
                            key={`down-${item.node.id}-${item.relationship}`}
                            type="button"
                            onClick={() => onFocusNode?.(item.node.id)}
                            className="flex w-full items-center justify-between gap-2 rounded border border-[#1E2936] bg-[#0B1016] px-2 py-1.5 text-left text-[11px] hover:border-[#33465E]"
                          >
                            <span className="truncate font-mono text-[#E6EDF5]">
                              {item.node.label}
                            </span>
                            <span className={`shrink-0 font-mono text-[10px] ${evidenceColorClass(item.evidence)}`}>
                              {item.relationship}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
