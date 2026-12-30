import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { DependencyGraph, EdgeType, EvidenceLevel } from '../types/topology';
import { evidenceColorClass, triggerFileDownload } from '../utils/format';

interface DependencyMatrixViewProps {
  graph: DependencyGraph;
  hostname: string;
  onInspectNode: (nodeId: string) => void;
}

export function DependencyMatrixView({
  graph,
  hostname,
  onInspectNode,
}: DependencyMatrixViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | EdgeType>('ALL');
  const [evidenceFilter, setEvidenceFilter] = useState<'ALL' | EvidenceLevel>('ALL');

  const nodeLabelMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n.label])),
    [graph.nodes]
  );

  const edgeTypes = useMemo(
    () => Array.from(new Set(graph.edges.map((e) => e.type))).sort(),
    [graph.edges]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graph.edges.filter((e) => {
      if (typeFilter !== 'ALL' && e.type !== typeFilter) return false;
      if (evidenceFilter !== 'ALL' && e.evidence !== evidenceFilter) return false;
      if (!q) return true;
      const srcLabel = nodeLabelMap.get(e.source) ?? e.source;
      const tgtLabel = nodeLabelMap.get(e.target) ?? e.target;
      return (
        srcLabel.toLowerCase().includes(q) ||
        tgtLabel.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.evidenceSource.toLowerCase().includes(q)
      );
    });
  }, [graph.edges, search, typeFilter, evidenceFilter, nodeLabelMap]);

  const exportCsv = () => {
    const header = ['Source', 'Relationship', 'Target', 'Protocol', 'Port', 'Evidence', 'Confidence', 'Criticality', 'EvidenceSource'];
    const rows = filtered.map((e) => [
      nodeLabelMap.get(e.source) ?? e.source,
      e.type,
      nodeLabelMap.get(e.target) ?? e.target,
      e.protocol ?? '',
      e.port ? String(e.port) : '',
      e.evidence,
      `${Math.round(e.confidence * 100)}%`,
      e.criticality ?? '',
      e.evidenceSource,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    triggerFileDownload(`${hostname}-dependencies.csv`, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <label className="relative min-w-[220px] flex-1 max-w-md">
            <span className="sr-only">Filter dependencies</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E8197]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search source, target, relationship, or evidence…"
              className="w-full rounded-md border border-[#222E3D] bg-[#0F151D] py-1.5 pl-8 pr-3 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>
          <select
            aria-label="Filter by relationship type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | EdgeType)}
            className="rounded-md border border-[#222E3D] bg-[#0F151D] px-2.5 py-1.5 text-[12px] text-[#E6EDF5]"
          >
            <option value="ALL">All relationships</option>
            {edgeTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by evidence level"
            value={evidenceFilter}
            onChange={(e) => setEvidenceFilter(e.target.value as 'ALL' | EvidenceLevel)}
            className="rounded-md border border-[#222E3D] bg-[#0F151D] px-2.5 py-1.5 text-[12px] text-[#E6EDF5]"
          >
            <option value="ALL">All evidence</option>
            <option value="OBSERVED">Observed</option>
            <option value="INFERRED">Inferred</option>
            <option value="UNKNOWN">Unknown</option>
          </select>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#2A394C] bg-[#141C26] px-3 py-1.5 text-[12px] font-medium text-[#CBD5E1] hover:bg-[#1B2634]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
        <table className="w-full min-w-[920px] border-collapse text-left text-[12px]">
          <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
            <tr>
              <th className="px-3.5 py-2.5">Source</th>
              <th className="px-3.5 py-2.5">Relationship</th>
              <th className="px-3.5 py-2.5">Target</th>
              <th className="px-3.5 py-2.5">Protocol / Port</th>
              <th className="px-3.5 py-2.5">Criticality</th>
              <th className="px-3.5 py-2.5">Evidence</th>
              <th className="px-3.5 py-2.5">Source Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1C2633]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#8FA2B6]">
                  No relationships match your current filters.
                </td>
              </tr>
            ) : (
              filtered.map((edge) => (
                <tr key={edge.id} className="hover:bg-[#141D28]">
                  <td className="px-3.5 py-2 font-mono">
                    <button
                      type="button"
                      onClick={() => onInspectNode(edge.source)}
                      className="text-left text-[#60A5FA] hover:underline"
                    >
                      {nodeLabelMap.get(edge.source) ?? edge.source}
                    </button>
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#CBD5E1]">
                    {edge.type}
                  </td>
                  <td className="px-3.5 py-2 font-mono">
                    <button
                      type="button"
                      onClick={() => onInspectNode(edge.target)}
                      className="text-left text-[#E6EDF5] hover:underline"
                    >
                      {nodeLabelMap.get(edge.target) ?? edge.target}
                    </button>
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#96A7BA]">
                    {edge.protocol ? `${edge.protocol}${edge.port ? ` :${edge.port}` : ''}` : '—'}
                  </td>
                  <td
                    className={`px-3.5 py-2 font-mono text-[11px] uppercase ${
                      edge.criticality === 'critical'
                        ? 'text-[#F87171]'
                        : edge.criticality === 'high'
                          ? 'text-[#F59E0B]'
                          : 'text-[#8FA2B6]'
                    }`}
                  >
                    {edge.criticality ?? '—'}
                  </td>
                  <td className={`px-3.5 py-2 font-mono text-[11px] ${evidenceColorClass(edge.evidence)}`}>
                    {edge.evidence} ({Math.round(edge.confidence * 100)}%)
                  </td>
                  <td className="max-w-[280px] truncate px-3.5 py-2 text-[11px] text-[#8FA2B6]" title={edge.evidenceSource}>
                    {edge.evidenceSource}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
