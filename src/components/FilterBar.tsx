import { RotateCcw, Search } from 'lucide-react';
import type {
  DataSourceMode,
  EvidenceLevel,
  GraphFilters,
  NodeType,
  TopologyPreset,
} from '../types/topology';
import { ALL_NODE_TYPES } from '../utils/layout';
import { nodeTypeLabel } from '../utils/format';

interface FilterBarProps {
  sourceMode: DataSourceMode;
  filters: GraphFilters;
  onChange: (next: GraphFilters) => void;
  nodeCounts: Record<NodeType, number>;
}

const ESXI_PRESETS: Array<{ id: TopologyPreset; label: string }> = [
  { id: 'all', label: 'Full Topology' },
  { id: 'esxi', label: 'ESXi & Storage' },
  { id: 'windows_ad_sql', label: 'Windows AD & SQL' },
  { id: 'zabbix', label: 'Zabbix Monitoring' },
  { id: 'linux_proxy', label: 'Linux & Proxy' },
];

export function FilterBar({ sourceMode, filters, onChange, nodeCounts }: FilterBarProps) {
  const toggleGroup = (type: NodeType) => {
    const isCollapsed = filters.collapsedGroups.includes(type);
    const nextCollapsed = isCollapsed
      ? filters.collapsedGroups.filter((t) => t !== type)
      : [...filters.collapsedGroups, type];
    onChange({ ...filters, collapsedGroups: nextCollapsed });
  };

  const resetFilters = () => {
    onChange({
      search: '',
      nodeTypes: [...ALL_NODE_TYPES],
      protocol: 'ALL',
      evidence: 'ALL',
      serviceState: 'ALL',
      osFilter: 'ALL',
      preset: 'all',
      showDetailNodes: sourceMode === 'live',
      collapsedGroups: [],
    });
  };

  const hasCustomFilter =
    filters.search.trim().length > 0 ||
    filters.protocol !== 'ALL' ||
    filters.evidence !== 'ALL' ||
    filters.serviceState !== 'ALL' ||
    filters.osFilter !== 'ALL' ||
    filters.preset !== 'all' ||
    filters.collapsedGroups.length > 0;

  const visibleEntityTypes = ALL_NODE_TYPES.filter((t) => nodeCounts[t] > 0);

  return (
    <div className="flex flex-col gap-2 rounded-md border border-[#222E3D] bg-[#0F151D] px-3 py-2">
      {/* Row 1: Presets / Search / Select Filters / Listening Ports toggle */}
      <div className="flex flex-wrap items-center gap-2">
        {sourceMode === 'esxi' && (
          <div className="flex flex-wrap items-center gap-0.5 rounded-md border border-[#222E3D] bg-[#0B1016] p-0.5">
            {ESXI_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ ...filters, preset: p.id })}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  filters.preset === p.id
                    ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                    : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <label className="relative min-w-[180px] flex-1">
          <span className="sr-only">Search nodes</span>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E8197]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder={
              sourceMode === 'esxi'
                ? 'Search VM, ESXi, Windows, Zabbix, IP…'
                : 'Search process, PID, port, IP, or unit…'
            }
            className="w-full rounded-md border border-[#222E3D] bg-[#0B1016] py-1 pl-8 pr-2.5 text-[11.5px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
          />
        </label>

        {sourceMode === 'esxi' && (
          <select
            aria-label="Filter by OS family"
            value={filters.osFilter}
            onChange={(e) =>
              onChange({ ...filters, osFilter: e.target.value as GraphFilters['osFilter'] })
            }
            className="rounded-md border border-[#222E3D] bg-[#0B1016] px-2 py-1 text-[11.5px] text-[#E6EDF5]"
          >
            <option value="ALL">All OS</option>
            <option value="windows">Windows Server</option>
            <option value="linux">Linux Server</option>
            <option value="esxi">ESXi &amp; Fabric</option>
          </select>
        )}

        <select
          aria-label="Filter by protocol"
          value={filters.protocol}
          onChange={(e) =>
            onChange({ ...filters, protocol: e.target.value as GraphFilters['protocol'] })
          }
          className="rounded-md border border-[#222E3D] bg-[#0B1016] px-2 py-1 text-[11.5px] text-[#E6EDF5]"
        >
          <option value="ALL">All protocols</option>
          <option value="TCP">TCP only</option>
          <option value="UDP">UDP only</option>
        </select>

        <select
          aria-label="Filter by evidence level"
          value={filters.evidence}
          onChange={(e) =>
            onChange({ ...filters, evidence: e.target.value as 'ALL' | EvidenceLevel })
          }
          className="rounded-md border border-[#222E3D] bg-[#0B1016] px-2 py-1 text-[11.5px] text-[#E6EDF5]"
        >
          <option value="ALL">All evidence</option>
          <option value="OBSERVED">Observed</option>
          <option value="INFERRED">Inferred</option>
          <option value="UNKNOWN">Unknown</option>
        </select>

        {hasCustomFilter && (
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 rounded-md border border-[#222E3D] bg-[#141C26] px-2 py-1 text-[11px] font-medium text-[#C5D3E2] transition-colors hover:bg-[#1B2634] whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Row 2: Entity Group Toggles + Show/Hide Listening Ports */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1B2431] pt-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[10.5px] text-[#7E92A8]">Entities:</span>
          {visibleEntityTypes.map((type) => {
            const visible = !filters.collapsedGroups.includes(type);
            const count = nodeCounts[type] ?? 0;
            return (
              <button
                key={type}
                type="button"
                onClick={() => toggleGroup(type)}
                aria-pressed={visible}
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                  visible
                    ? 'border-[#33465E] bg-[#16202D] text-[#E6EDF5]'
                    : 'border-[#222E3D] bg-[#0B1016] text-[#66798F] line-through'
                }`}
              >
                <span>{nodeTypeLabel(type)}</span>
                <span className="font-mono text-[10px] text-[#8FA2B6]">{count}</span>
              </button>
            );
          })}
        </div>

        {sourceMode === 'esxi' && (
          <button
            type="button"
            onClick={() =>
              onChange({ ...filters, showDetailNodes: !filters.showDetailNodes })
            }
            aria-pressed={filters.showDetailNodes}
            className={`rounded border px-2.5 py-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
              filters.showDetailNodes
                ? 'border-[#3B82F6] bg-[#16273D] text-[#BFDBFE]'
                : 'border-[#2A394C] bg-[#141C26] text-[#CBD5E1] hover:bg-[#1B2634]'
            }`}
          >
            {filters.showDetailNodes ? 'Hide Listening Ports' : 'Show Listening Ports'}
          </button>
        )}
      </div>
    </div>
  );
}
