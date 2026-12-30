import { useMemo, useState } from 'react';
import type { ConnectionInfo, ConnectionKind, NetworkInterfaceInfo } from '../types/topology';
import { evidenceColorClass } from '../utils/format';

interface NetworkViewProps {
  interfaces: NetworkInterfaceInfo[];
  connections: ConnectionInfo[];
}

export function NetworkView({ interfaces, connections }: NetworkViewProps) {
  const [kindFilter, setKindFilter] = useState<'ALL' | ConnectionKind>('ALL');
  const hasIfaceHosts = useMemo(() => interfaces.some((i) => Boolean(i.hostName)), [interfaces]);

  const filteredConnections = useMemo(() => {
    if (kindFilter === 'ALL') return connections;
    return connections.filter((c) => c.kind === kindFilter);
  }, [connections, kindFilter]);

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="interfaces-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="interfaces-heading" className="text-[14px] font-semibold text-[#E6EDF5]">
            Network interfaces
          </h2>
          <span className="font-mono text-[12px] text-[#8FA2B6]">
            {interfaces.length} discovered
          </span>
        </div>

        <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
          <table className="w-full min-w-[720px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                {hasIfaceHosts && <th className="px-3.5 py-2.5">Host</th>}
                <th className="px-3.5 py-2.5">Interface</th>
                <th className="px-3.5 py-2.5">State</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">MAC Address</th>
                <th className="px-3.5 py-2.5 text-right">MTU</th>
                <th className="px-3.5 py-2.5">Assigned IP Addresses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              {interfaces.map((iface) => (
                <tr key={iface.name} className="hover:bg-[#141D28]">
                  {hasIfaceHosts && (
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#60A5FA] whitespace-nowrap">
                      {iface.hostName ?? '—'}
                    </td>
                  )}
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-[#22D3EE]">
                    {iface.name}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 font-mono ${
                      iface.operState === 'UP' ? 'text-[#34D399]' : 'text-[#8FA2B6]'
                    }`}
                  >
                    {iface.operState}
                  </td>
                  <td className="px-3.5 py-2.5 text-[#CBD5E1]">{iface.interfaceType}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[#96A7BA]">
                    {iface.macAddress ?? '—'}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-[#96A7BA]">
                    {iface.mtu ?? '—'}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#E6EDF5]">
                    {iface.addresses.length === 0 ? (
                      <span className="text-[#7E92A8]">None</span>
                    ) : (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {iface.addresses.map((a) => (
                          <span key={`${iface.name}-${a.address}`}>
                            {a.address}/{a.prefixLen}{' '}
                            <span className="text-[#7E92A8]">({a.scope})</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="connections-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="connections-heading" className="text-[14px] font-semibold text-[#E6EDF5]">
            Socket connections
          </h2>
          <div className="flex items-center gap-1 rounded-md border border-[#222E3D] bg-[#0F151D] p-1">
            {(
              [
                ['ALL', 'All'],
                ['loopback', 'Loopback'],
                ['outbound', 'Outbound'],
                ['established', 'Established'],
                ['other', 'Other'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setKindFilter(val)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  kindFilter === val
                    ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                    : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
          <table className="w-full min-w-[820px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                <th className="px-3.5 py-2.5">Protocol</th>
                <th className="px-3.5 py-2.5">Kind</th>
                <th className="px-3.5 py-2.5">State</th>
                <th className="px-3.5 py-2.5">Local Endpoint</th>
                <th className="px-3.5 py-2.5">Remote Endpoint</th>
                <th className="px-3.5 py-2.5">Local Owner</th>
                <th className="px-3.5 py-2.5">Peer Owner</th>
                <th className="px-3.5 py-2.5">Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              {filteredConnections.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#8FA2B6]">
                    No connections match this category.
                  </td>
                </tr>
              ) : (
                filteredConnections.map((conn) => (
                  <tr key={conn.id} className="hover:bg-[#141D28]">
                    <td className="px-3.5 py-2 font-mono text-[#CBD5E1]">
                      {conn.protocol} · {conn.ipVersion}
                    </td>
                    <td className="px-3.5 py-2 capitalize text-[#CBD5E1]">{conn.kind}</td>
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#96A7BA]">
                      {conn.state}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[#E6EDF5]">
                      {conn.localHost && (
                        <div className="text-[10px] text-[#60A5FA]">{conn.localHost}</div>
                      )}
                      {conn.localAddress}:{conn.localPort}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[#CBD5E1]">
                      {conn.remoteHost && (
                        <div className="text-[10px] text-[#60A5FA]">{conn.remoteHost}</div>
                      )}
                      {conn.remoteAddress}:{conn.remotePort}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[11px]">
                      {conn.localPid ? (
                        <span className="text-[#60A5FA]">
                          {conn.localProcessName} ({conn.localPid})
                        </span>
                      ) : (
                        <span className="text-[#7E92A8]">Hidden</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 font-mono text-[11px]">
                      {conn.remotePid ? (
                        <span className="text-[#60A5FA]">
                          {conn.remoteProcessName} ({conn.remotePid})
                        </span>
                      ) : conn.remoteProcessName ? (
                        <span className="text-[#CBD5E1]">{conn.remoteProcessName}</span>
                      ) : (
                        <span className="text-[#7E92A8]">External / Hidden</span>
                      )}
                    </td>
                    <td className={`px-3.5 py-2 font-mono text-[11px] ${evidenceColorClass(conn.evidence)}`}>
                      {conn.evidence}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
