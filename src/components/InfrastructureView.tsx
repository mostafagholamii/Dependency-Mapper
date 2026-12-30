import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Flame, HardDrive, Network, ServerCog } from 'lucide-react';
import type { HypervisorInfo, SinglePointOfFailure } from '../types/topology';
import { formatUptime, triggerFileDownload } from '../utils/format';

interface InfrastructureViewProps {
  hypervisor: HypervisorInfo;
  singlePointsOfFailure: SinglePointOfFailure[];
  onLocateNode: (nodeId: string) => void;
  onSimulateOutage: (nodeId: string) => void;
}

export function InfrastructureView({
  hypervisor,
  singlePointsOfFailure,
  onLocateNode,
  onSimulateOutage,
}: InfrastructureViewProps) {
  const [osFilter, setOsFilter] = useState<'ALL' | 'windows' | 'linux'>('ALL');

  const filteredVms = useMemo(() => {
    if (osFilter === 'ALL') return hypervisor.vms;
    return hypervisor.vms.filter((v) => v.osFamily === osFilter);
  }, [hypervisor.vms, osFilter]);

  const cpuPct = Math.round((hypervisor.allocatedVcpu / hypervisor.physicalCores) * 100);
  const ramPct = Math.round((hypervisor.memoryAllocatedGb / hypervisor.memoryTotalGb) * 100);

  const exportCsv = () => {
    const header = [
      'Name',
      'OS',
      'Role',
      'IP',
      'PortGroup',
      'VLAN',
      'vCPU',
      'RAM_GB',
      'Disk_GB',
      'Datastore',
      'Zabbix',
      'Backup',
      'Criticality',
    ];
    const rows = hypervisor.vms.map((v) => [
      v.name,
      v.osName,
      v.displayRole,
      v.ipAddress,
      v.portGroup,
      String(v.vlanId),
      String(v.vcpu),
      String(v.memoryGb),
      String(v.diskGb),
      v.datastore,
      v.monitoredByZabbix ? 'Yes' : 'No',
      v.backupProtected ? v.backupJobName ?? 'Yes' : 'No',
      v.criticality,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');
    triggerFileDownload(`${hypervisor.hostname}-vms.csv`, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Hypervisor Hardware Summary */}
      <section className="rounded-md border border-[#222E3D] bg-[#0F151D] p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#1F2438] text-[#A5B4FC]">
              <ServerCog className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-mono text-[15px] font-semibold text-[#E6EDF5]">
                {hypervisor.hostname}
              </h2>
              <p className="mt-0.5 text-[12px] text-[#96A7BA]">
                {hypervisor.product} {hypervisor.version} (Build {hypervisor.build}) ·{' '}
                {hypervisor.hardwareModel} · {hypervisor.datacenter} / {hypervisor.clusterName}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#7E92A8]">
                Mgmt IP {hypervisor.managementIp} · {hypervisor.cpuModel} · Uptime{' '}
                {formatUptime(hypervisor.uptimeSeconds)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onLocateNode(hypervisor.id)}
              className="rounded-md border border-[#2A394C] bg-[#141C26] px-3 py-1.5 text-[12px] font-medium text-[#CBD5E1] hover:bg-[#1B2634]"
            >
              Locate Host
            </button>
            <button
              type="button"
              onClick={() => onSimulateOutage(hypervisor.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#5B2626] bg-[#1E1113] px-3 py-1.5 text-[12px] font-medium text-[#FCA5A5] hover:bg-[#2C1619]"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Simulate Host Failure
            </button>
          </div>
        </div>

        {/* Capacity Bars */}
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <CapacityMeter
            label="vCPU Allocation"
            value={`${hypervisor.allocatedVcpu} / ${hypervisor.physicalCores} cores`}
            pct={cpuPct}
          />
          <CapacityMeter
            label="Memory Allocation"
            value={`${hypervisor.memoryAllocatedGb} / ${hypervisor.memoryTotalGb} GB`}
            pct={ramPct}
          />
          {hypervisor.datastores.map((ds) => {
            const pct = Math.round((ds.usedGb / ds.capacityGb) * 100);
            return (
              <CapacityMeter
                key={ds.id}
                label={`${ds.name} (${ds.type})`}
                value={`${ds.usedGb} / ${ds.capacityGb} GB`}
                pct={pct}
              />
            );
          })}
        </div>
      </section>

      {/* Single Points of Failure */}
      {singlePointsOfFailure.length > 0 && (
        <section aria-labelledby="spof-heading">
          <h2
            id="spof-heading"
            className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-[#E6EDF5]"
          >
            <AlertTriangle className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            Single points of failure &amp; high-dependency nodes
          </h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {singlePointsOfFailure.map((item) => (
              <div
                key={item.nodeId}
                className="flex flex-col justify-between rounded-md border border-[#222E3D] bg-[#0F151D] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[13px] font-semibold text-[#E6EDF5]">
                      {item.label}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold uppercase ${
                        item.riskLevel === 'critical'
                          ? 'text-[#F87171]'
                          : item.riskLevel === 'high'
                            ? 'text-[#F59E0B]'
                            : 'text-[#60A5FA]'
                      }`}
                    >
                      {item.riskLevel}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#96A7BA]">
                    {item.reason}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[#1C2633] pt-2.5 text-[11px]">
                  <span className="font-mono text-[#7E92A8]">
                    {item.dependentCount} linked node(s)
                  </span>
                  <button
                    type="button"
                    onClick={() => onSimulateOutage(item.nodeId)}
                    className="font-medium text-[#FCA5A5] hover:text-white"
                  >
                    Simulate outage
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Virtual Machine Inventory */}
      <section aria-labelledby="vm-inventory-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 id="vm-inventory-heading" className="text-[14px] font-semibold text-[#E6EDF5]">
              Virtual machines ({filteredVms.length})
            </h2>
            <div className="flex items-center gap-1 rounded-md border border-[#222E3D] bg-[#0F151D] p-1">
              {(
                [
                  ['ALL', 'All VMs'],
                  ['windows', 'Windows'],
                  ['linux', 'Linux'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setOsFilter(val)}
                  className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    osFilter === val
                      ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                      : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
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
          <table className="w-full min-w-[960px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                <th className="px-3.5 py-2.5">VM Name</th>
                <th className="px-3.5 py-2.5">Operating System</th>
                <th className="px-3.5 py-2.5">Role</th>
                <th className="px-3.5 py-2.5">IP / VLAN</th>
                <th className="px-3.5 py-2.5 text-right">Sizing</th>
                <th className="px-3.5 py-2.5">Datastore</th>
                <th className="px-3.5 py-2.5">Zabbix</th>
                <th className="px-3.5 py-2.5">Backup</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              {filteredVms.map((vm) => (
                <tr key={vm.id} className="hover:bg-[#141D28]">
                  <td className="px-3.5 py-2.5">
                    <div className="font-mono font-semibold text-[#E6EDF5]">{vm.name}</div>
                    <div className="text-[10.5px] uppercase text-[#7E92A8]">
                      {vm.criticality}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={
                        vm.osFamily === 'windows' ? 'text-[#60A5FA]' : 'text-[#2DD4BF]'
                      }
                    >
                      {vm.osName}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-[#CBD5E1]">{vm.displayRole}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px]">
                    <div className="text-[#E6EDF5]">{vm.ipAddress}</div>
                    <div className="text-[#7E92A8]">
                      {vm.portGroup} (VLAN {vm.vlanId})
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono text-[11px] text-[#CBD5E1] whitespace-nowrap">
                    {vm.vcpu}C · {vm.memoryGb}G · {vm.diskGb}G
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#96A7BA] whitespace-nowrap">
                    {vm.datastore}
                  </td>
                  <td
                    className={`px-3.5 py-2.5 font-mono text-[11px] whitespace-nowrap ${
                      vm.monitoredByZabbix ? 'text-[#34D399]' : 'text-[#F87171]'
                    }`}
                  >
                    {vm.monitoredByZabbix ? 'Monitored' : 'Missing'}
                  </td>
                  <td className="px-3.5 py-2.5 text-[11px] whitespace-nowrap">
                    {vm.backupProtected ? (
                      <span className="font-mono text-[#38BDF8]">{vm.backupJobName}</span>
                    ) : (
                      <span className="font-mono text-[#F59E0B]">Not backed up</span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onLocateNode(vm.id)}
                        className="rounded border border-[#2A394C] px-2 py-1 text-[11px] text-[#93C5FD] hover:bg-[#182536]"
                      >
                        Locate
                      </button>
                      <button
                        type="button"
                        onClick={() => onSimulateOutage(vm.id)}
                        className="rounded border border-[#5B2626] px-2 py-1 text-[11px] text-[#FCA5A5] hover:bg-[#2C1619]"
                      >
                        Outage
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Virtual Switches & Storage */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-[#222E3D] bg-[#0F151D] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[#E6EDF5]">
            <Network className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
            Virtual switches &amp; port groups
          </h3>
          <div className="space-y-3">
            {hypervisor.vswitches.map((vsw) => (
              <div key={vsw.id} className="rounded border border-[#1E2936] bg-[#0B1016] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-mono font-semibold text-[#E6EDF5]">{vsw.name}</span>
                  <span className="font-mono text-[11px] text-[#7E92A8]">
                    MTU {vsw.mtu} · {vsw.uplinks.join(', ')}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-[11px] text-[#96A7BA]">
                  {vsw.portGroups.map((pg) => (
                    <li key={pg.name} className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[#CBD5E1]">
                        {pg.name} (VLAN {pg.vlanId})
                      </span>
                      <span className="truncate font-mono text-[#7E92A8]">{pg.subnet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-[#222E3D] bg-[#0F151D] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[#E6EDF5]">
            <HardDrive className="h-4 w-4 text-[#CBD5E1]" aria-hidden="true" />
            Datastores &amp; physical uplinks
          </h3>
          <div className="space-y-3">
            {hypervisor.datastores.map((ds) => (
              <div key={ds.id} className="rounded border border-[#1E2936] bg-[#0B1016] p-3">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-mono font-semibold text-[#E6EDF5]">{ds.name}</span>
                  <span className="font-mono text-[11px] text-[#96A7BA]">{ds.type}</span>
                </div>
                <div className="mt-1 text-[11px] text-[#8FA2B6]">{ds.tier}</div>
                <div className="mt-1 font-mono text-[11px] text-[#CBD5E1]">
                  {ds.freeGb} GB free of {ds.capacityGb} GB · {ds.vmCount} VM disk(s)
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2 pt-1">
              {hypervisor.physicalNics.map((nic) => (
                <div
                  key={nic.name}
                  className="flex items-center justify-between rounded border border-[#1E2936] bg-[#0B1016] px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="text-[#E6EDF5]">{nic.name}</span>
                  <span className="text-[#34D399]">
                    {nic.speedMbps / 1000}GbE {nic.state}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function CapacityMeter({ label, value, pct }: { label: string; value: string; pct: number }) {
  const barColor = pct >= 85 ? 'bg-[#EF4444]' : pct >= 70 ? 'bg-[#F59E0B]' : 'bg-[#3B82F6]';
  return (
    <div className="rounded border border-[#1E2936] bg-[#0B1016] p-3">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="truncate font-medium text-[#CBD5E1]">{label}</span>
        <span className="font-mono text-[#8FA2B6]">{pct}%</span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1D2735]">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <div className="mt-1.5 font-mono text-[10.5px] text-[#7E92A8]">{value}</div>
    </div>
  );
}
