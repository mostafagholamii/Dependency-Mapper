import { useMemo, useState } from 'react';
import { Info, Search } from 'lucide-react';
import type { ServiceInfo } from '../types/topology';

interface ServicesViewProps {
  services: ServiceInfo[];
  systemdAvailable: boolean;
  systemdReason: string;
  onInspectInGraph: (nodeId: string, hostName?: string) => void;
}

export function ServicesView({
  services,
  systemdAvailable,
  systemdReason,
  onInspectInGraph,
}: ServicesViewProps) {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<'ALL' | 'active' | 'inactive' | 'failed'>('ALL');
  const hasHosts = useMemo(() => services.some((s) => Boolean(s.hostName)), [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (stateFilter !== 'ALL' && s.activeState !== stateFilter) return false;
      if (!q) return true;
      return (
        s.unitName.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        (s.hostName ?? '').toLowerCase().includes(q)
      );
    });
  }, [services, search, stateFilter]);

  if (!systemdAvailable) {
    return (
      <div className="rounded-md border border-[#222E3D] bg-[#0F151D] p-6">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#60A5FA]" aria-hidden="true" />
          <div className="max-w-2xl">
            <h2 className="text-[15px] font-semibold text-[#E6EDF5]">
              Systemd is unavailable on this host
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#96A7BA]">
              {systemdReason}
            </p>
            <p className="mt-3 text-[12px] text-[#7E92A8]">
              Dependency Mapper does not fabricate systemd units when PID 1 is not systemd (for example inside Docker containers, gVisor sandboxes, Alpine/OpenRC, or BusyBox systems). Inspect running workloads directly in the Processes and Topology Graph views.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <label className="relative min-w-[220px] flex-1 max-w-md">
            <span className="sr-only">Filter systemd services</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E8197]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search unit name or description…"
              className="w-full rounded-md border border-[#222E3D] bg-[#0F151D] py-1.5 pl-8 pr-3 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>
          <select
            aria-label="Filter by service active state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as typeof stateFilter)}
            className="rounded-md border border-[#222E3D] bg-[#0F151D] px-2.5 py-1.5 text-[12px] text-[#E6EDF5]"
          >
            <option value="ALL">All states</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <span className="font-mono text-[12px] text-[#8FA2B6]">
          {filtered.length} of {services.length} units
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
        <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
          <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
            <tr>
              {hasHosts && <th className="px-3.5 py-2.5">Host</th>}
              <th className="px-3.5 py-2.5">Unit / Service</th>
              <th className="px-3.5 py-2.5">State</th>
              <th className="px-3.5 py-2.5">Type</th>
              <th className="px-3.5 py-2.5 text-right">Main PID</th>
              <th className="px-3.5 py-2.5 text-right">PIDs</th>
              <th className="px-3.5 py-2.5">Description</th>
              <th className="px-3.5 py-2.5 text-right">Graph</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1C2633]">
            {filtered.map((svc) => (
              <tr key={`${svc.hostName ?? 'local'}-${svc.unitName}`} className="hover:bg-[#141D28]">
                {hasHosts && (
                  <td className="px-3.5 py-2 font-mono text-[11px] text-[#60A5FA] whitespace-nowrap">
                    {svc.hostName ?? '—'}
                  </td>
                )}
                <td className="px-3.5 py-2 font-mono font-medium text-[#E6EDF5]">
                  {svc.unitName}
                </td>
                <td
                  className={`px-3.5 py-2 font-mono ${
                    svc.activeState === 'active'
                      ? 'text-[#34D399]'
                      : svc.activeState === 'failed'
                        ? 'text-[#F87171]'
                        : 'text-[#8FA2B6]'
                  }`}
                >
                  {svc.activeState} ({svc.subState})
                </td>
                <td className="px-3.5 py-2 font-mono text-[#96A7BA]">{svc.unitType}</td>
                <td className="px-3.5 py-2 text-right font-mono text-[#CBD5E1]">
                  {svc.mainPid ?? '—'}
                </td>
                <td className="px-3.5 py-2 text-right font-mono text-[#96A7BA]">
                  {svc.relatedPids.length}
                </td>
                <td className="max-w-[280px] truncate px-3.5 py-2 text-[#96A7BA]">
                  {svc.description}
                </td>
                <td className="px-3.5 py-2 text-right">
                  <button
                    type="button"
                    onClick={() => onInspectInGraph(`service:${svc.unitName}`, svc.hostName)}
                    className="rounded border border-[#2A394C] px-2 py-1 text-[11px] text-[#93C5FD] hover:bg-[#182536]"
                  >
                    Locate
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
