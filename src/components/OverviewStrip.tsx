import type { AppView, DataSourceMode, DiscoverySummary } from '../types/topology';

interface OverviewStripProps {
  summary: DiscoverySummary;
  sourceMode: DataSourceMode;
  onQuickNavigate?: (view: AppView) => void;
}

export function OverviewStrip({ summary, sourceMode, onQuickNavigate }: OverviewStripProps) {
  const items: Array<{
    label: string;
    value: string;
    detail: string;
    view: AppView;
    tone?: 'normal' | 'warning';
  }> =
    sourceMode === 'esxi'
      ? [
          {
            label: 'ESXi Virtual Machines',
            value: String(summary.vmCount ?? 0),
            detail: `${summary.windowsVmCount ?? 0} Win · ${summary.linuxVmCount ?? 0} Linux`,
            view: 'infrastructure',
          },
          {
            label: 'Zabbix Coverage',
            value: `${summary.monitoredByZabbixCount ?? 0}/${summary.vmCount ?? 0}`,
            detail: 'agents + VMware API',
            view: 'infrastructure',
          },
          {
            label: 'Backup Protected',
            value: `${summary.backupProtectedCount ?? 0}/${summary.vmCount ?? 0}`,
            detail:
              (summary.backupProtectedCount ?? 0) < (summary.vmCount ?? 0)
                ? `${(summary.vmCount ?? 0) - (summary.backupProtectedCount ?? 0)} unprotected`
                : 'all covered',
            view: 'infrastructure',
            tone:
              (summary.backupProtectedCount ?? 0) < (summary.vmCount ?? 0)
                ? 'warning'
                : 'normal',
          },
          {
            label: 'Services Tracked',
            value: String(summary.runningServices),
            detail: 'Win SCM + systemd',
            view: 'services',
          },
          {
            label: 'Exposed Ports',
            value: String(summary.listeningTcpPorts + summary.listeningUdpPorts),
            detail: `${summary.listeningTcpPorts} TCP · ${summary.listeningUdpPorts} UDP`,
            view: 'ports',
          },
          {
            label: 'Cross-VM Flows',
            value: String(summary.establishedConnections),
            detail: `${summary.networkInterfaces} vNICs/NICs`,
            view: 'dependencies',
          },
        ]
      : [
          {
            label: 'Processes',
            value: String(summary.totalProcesses),
            detail: `${summary.unmanagedProcesses} unmanaged`,
            view: 'processes',
          },
          {
            label: 'Systemd Services',
            value: summary.systemdAvailable ? String(summary.runningServices) : 'N/A',
            detail: summary.systemdAvailable ? 'active units' : 'no systemd',
            view: 'services',
            tone: summary.systemdAvailable ? 'normal' : 'warning',
          },
          {
            label: 'Listening TCP',
            value: String(summary.listeningTcpPorts),
            detail: `${summary.unattributedPorts} PID hidden`,
            view: 'ports',
            tone: summary.unattributedPorts > 0 ? 'warning' : 'normal',
          },
          {
            label: 'Listening UDP',
            value: String(summary.listeningUdpPorts),
            detail: 'IPv4 & IPv6',
            view: 'ports',
          },
          {
            label: 'Interfaces',
            value: String(summary.networkInterfaces),
            detail: `${summary.establishedConnections} est. conn`,
            view: 'network',
          },
          {
            label: 'Discovery Errors',
            value: String(summary.discoveryErrors),
            detail: `${summary.permissionWarnings} perm limits`,
            view: 'security',
            tone: summary.discoveryErrors > 0 ? 'warning' : 'normal',
          },
        ];

  return (
    <section
      aria-label="Infrastructure discovery summary"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#222E3D] bg-[#222E3D] sm:grid-cols-3 lg:grid-cols-6"
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={() => onQuickNavigate?.(item.view)}
          className="flex flex-col justify-between bg-[#111822] px-3.5 py-2.5 text-left transition-colors hover:bg-[#161F2C]"
        >
          <span className="truncate text-[11px] font-medium text-[#8FA2B6]">
            {item.label}
          </span>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={`font-mono text-[20px] font-semibold leading-none tabular-nums ${
                item.tone === 'warning' ? 'text-[#F59E0B]' : 'text-[#E6EDF5]'
              }`}
            >
              {item.value}
            </span>
            <span className="truncate font-mono text-[10px] text-[#7E92A8]">
              {item.detail}
            </span>
          </div>
        </button>
      ))}
    </section>
  );
}
