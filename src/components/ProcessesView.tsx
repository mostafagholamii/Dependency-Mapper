import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ProcessInfo } from '../types/topology';
import { formatBytes } from '../utils/format';

interface ProcessesViewProps {
  processes: ProcessInfo[];
  onInspectInGraph: (nodeId: string, hostName?: string) => void;
}

export function ProcessesView({ processes, onInspectInGraph }: ProcessesViewProps) {
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'ALL' | 'managed' | 'unmanaged' | 'limited'>('ALL');
  const hasHosts = useMemo(() => processes.some((p) => Boolean(p.hostName)), [processes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return processes.filter((p) => {
      if (scope === 'managed' && !p.systemdUnit) return false;
      if (scope === 'unmanaged' && p.systemdUnit) return false;
      if (scope === 'limited' && !p.accessLimited) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.pid).includes(q) ||
        String(p.ppid).includes(q) ||
        p.user.toLowerCase().includes(q) ||
        p.commandLine.toLowerCase().includes(q) ||
        (p.systemdUnit ?? '').toLowerCase().includes(q) ||
        (p.hostName ?? '').toLowerCase().includes(q)
      );
    });
  }, [processes, search, scope]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <label className="relative min-w-[220px] flex-1 max-w-md">
            <span className="sr-only">Filter processes</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E8197]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search PID, name, user, or command…"
              className="w-full rounded-md border border-[#222E3D] bg-[#0F151D] py-1.5 pl-8 pr-3 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>
          <div className="flex items-center gap-1 rounded-md border border-[#222E3D] bg-[#0F151D] p-1">
            {(
              [
                ['ALL', 'All'],
                ['managed', 'Systemd'],
                ['unmanaged', 'Unmanaged'],
                ['limited', 'Restricted'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setScope(val)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  scope === val
                    ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                    : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <span className="font-mono text-[12px] text-[#8FA2B6]">
          {filtered.length} of {processes.length} processes
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
        <table className="w-full min-w-[820px] border-collapse text-left text-[12px]">
          <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
            <tr>
              {hasHosts && <th className="px-3.5 py-2.5">Host</th>}
              <th className="px-3.5 py-2.5">PID</th>
              <th className="px-3.5 py-2.5">PPID</th>
              <th className="px-3.5 py-2.5">Name</th>
              <th className="px-3.5 py-2.5">User</th>
              <th className="px-3.5 py-2.5">Unit / Management</th>
              <th className="px-3.5 py-2.5 text-right">RSS</th>
              <th className="px-3.5 py-2.5 text-right">Sockets</th>
              <th className="px-3.5 py-2.5">Command line (redacted)</th>
              <th className="px-3.5 py-2.5 text-right">Graph</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1C2633]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={hasHosts ? 10 : 9} className="px-4 py-8 text-center text-[#8FA2B6]">
                  No processes match your current search criteria.
                </td>
              </tr>
            ) : (
              filtered.map((proc) => (
                <tr key={`${proc.hostName ?? 'local'}-${proc.pid}`} className="transition-colors hover:bg-[#141D28]">
                  {hasHosts && (
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#60A5FA] whitespace-nowrap">
                      {proc.hostName ?? '—'}
                    </td>
                  )}
                  <td className="px-3.5 py-2 font-mono text-[#E6EDF5]">{proc.pid}</td>
                  <td className="px-3.5 py-2 font-mono text-[#8FA2B6]">{proc.ppid}</td>
                  <td className="px-3.5 py-2 font-mono font-medium text-[#E6EDF5]">
                    {proc.name}
                    {proc.accessLimited && (
                      <span className="ml-2 text-[10px] font-normal text-[#F59E0B]">
                        limited
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[#96A7BA]">{proc.user}</td>
                  <td className="px-3.5 py-2 text-[#96A7BA]">
                    {proc.systemdUnit ? (
                      <span className="font-mono text-[#34D399]">{proc.systemdUnit}</span>
                    ) : (
                      <span className="text-[#7E92A8]">Unmanaged</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono text-[#CBD5E1]">
                    {formatBytes(proc.memoryRssBytes)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono text-[#96A7BA]">
                    {proc.socketInodes.length}
                  </td>
                  <td className="max-w-[300px] truncate px-3.5 py-2 font-mono text-[11px] text-[#96A7BA]" title={proc.commandLine}>
                    {proc.commandLine}
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectInGraph(`proc:${proc.pid}`, proc.hostName)}
                      className="rounded border border-[#2A394C] px-2 py-1 text-[11px] text-[#93C5FD] transition-colors hover:bg-[#182536] whitespace-nowrap"
                    >
                      Locate
                    </button>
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
