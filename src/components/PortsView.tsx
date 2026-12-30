import { useMemo, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import type { PortInfo } from '../types/topology';
import { bindScopeShortLabel, evidenceColorClass } from '../utils/format';

interface PortsViewProps {
  ports: PortInfo[];
  onInspectInGraph: (nodeId: string, hostName?: string) => void;
}

export function PortsView({ ports, onInspectInGraph }: PortsViewProps) {
  const [search, setSearch] = useState('');
  const [protocol, setProtocol] = useState<'ALL' | 'TCP' | 'UDP'>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'wildcard' | 'loopback' | 'interface'>('ALL');
  const hasHosts = useMemo(() => ports.some((p) => Boolean(p.hostName)), [ports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ports.filter((p) => {
      if (protocol !== 'ALL' && p.protocol !== protocol) return false;
      if (scopeFilter === 'wildcard' && !p.bindScope.startsWith('wildcard')) return false;
      if (scopeFilter === 'loopback' && !p.bindScope.startsWith('loopback')) return false;
      if (
        scopeFilter === 'interface' &&
        !p.bindScope.startsWith('interface') &&
        p.bindScope !== 'ipv4_mapped_v6'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.localPort).includes(q) ||
        p.localAddress.toLowerCase().includes(q) ||
        (p.processName ?? '').toLowerCase().includes(q) ||
        (p.hostName ?? '').toLowerCase().includes(q) ||
        (p.serviceLabel ?? '').toLowerCase().includes(q) ||
        String(p.owningPid ?? '').includes(q)
      );
    });
  }, [ports, search, protocol, scopeFilter]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2.5 rounded-md border border-[#3E3019] bg-[#19150E] px-3.5 py-2.5 text-[12px] text-[#E7C27D]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
        <p>
          A socket bound to <span className="font-mono">0.0.0.0</span> or <span className="font-mono">::</span> listens on all host interfaces, but this does <strong>not</strong> prove public Internet exposure. Always verify iptables/nftables, NAT, reverse proxies, and cloud firewall policies.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <label className="relative min-w-[210px] flex-1 max-w-md">
            <span className="sr-only">Filter ports</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E8197]" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search port, address, PID, or process…"
              className="w-full rounded-md border border-[#222E3D] bg-[#0F151D] py-1.5 pl-8 pr-3 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
            />
          </label>
          <select
            aria-label="Filter ports by protocol"
            value={protocol}
            onChange={(e) => setProtocol(e.target.value as 'ALL' | 'TCP' | 'UDP')}
            className="rounded-md border border-[#222E3D] bg-[#0F151D] px-2.5 py-1.5 text-[12px] text-[#E6EDF5]"
          >
            <option value="ALL">All protocols</option>
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>
          <select
            aria-label="Filter ports by bind scope"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value as typeof scopeFilter)}
            className="rounded-md border border-[#222E3D] bg-[#0F151D] px-2.5 py-1.5 text-[12px] text-[#E6EDF5]"
          >
            <option value="ALL">All bind scopes</option>
            <option value="wildcard">Wildcard (0.0.0.0 / ::)</option>
            <option value="loopback">Loopback only</option>
            <option value="interface">Specific interface</option>
          </select>
        </div>
        <span className="font-mono text-[12px] text-[#8FA2B6]">
          {filtered.length} listening socket(s)
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
        <table className="w-full min-w-[780px] border-collapse text-left text-[12px]">
          <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
            <tr>
              {hasHosts && <th className="px-3.5 py-2.5">Host</th>}
              <th className="px-3.5 py-2.5">Protocol</th>
              <th className="px-3.5 py-2.5">Port</th>
              <th className="px-3.5 py-2.5">Local Address</th>
              <th className="px-3.5 py-2.5">Bind Classification</th>
              <th className="px-3.5 py-2.5">Owning Process</th>
              <th className="px-3.5 py-2.5">Evidence</th>
              <th className="px-3.5 py-2.5 text-right">Inode</th>
              <th className="px-3.5 py-2.5 text-right">Graph</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1C2633]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={hasHosts ? 9 : 8} className="px-4 py-8 text-center text-[#8FA2B6]">
                  No listening sockets match your current filters.
                </td>
              </tr>
            ) : (
              filtered.map((port) => (
                <tr key={port.id} className="transition-colors hover:bg-[#141D28]">
                  {hasHosts && (
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#60A5FA] whitespace-nowrap">
                      {port.hostName ?? '—'}
                    </td>
                  )}
                  <td className="px-3.5 py-2 font-mono text-[#CBD5E1]">
                    {port.protocol} · {port.ipVersion}
                  </td>
                  <td className="px-3.5 py-2 font-mono font-semibold text-[#F59E0B]">
                    :{port.localPort}
                  </td>
                  <td className="px-3.5 py-2 font-mono text-[#E6EDF5]">{port.localAddress}</td>
                  <td className="px-3.5 py-2 text-[#CBD5E1]">
                    {bindScopeShortLabel(port.bindScope)}
                  </td>
                  <td className="px-3.5 py-2 font-mono">
                    {port.owningPid ? (
                      <span className="text-[#60A5FA]">
                        {port.processName} ({port.owningPid})
                      </span>
                    ) : (
                      <span className="text-[#F87171]">Hidden by permissions</span>
                    )}
                  </td>
                  <td className={`px-3.5 py-2 font-mono text-[11px] ${evidenceColorClass(port.evidence)}`}>
                    {port.evidence}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono text-[#7E92A8]">
                    {port.inode}
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectInGraph(port.id, port.hostName)}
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
