import crypto from 'node:crypto';
import type {
  ConnectionInfo,
  DiscoveryError,
  DiscoveryResult,
  GraphEdgeData,
  GraphNodeData,
  HypervisorInfo,
  NetworkInterfaceInfo,
  PortInfo,
  ProcessInfo,
  ServiceInfo,
  SystemInfo,
} from '../types';
import { computeSinglePointsOfFailure } from '../graph/impact';

function makeEdge(
  source: string,
  target: string,
  type: GraphEdgeData['type'],
  evidence: GraphEdgeData['evidence'],
  evidenceSource: string,
  confidence: number,
  description: string,
  timestamp: string,
  extras?: { protocol?: string; port?: number; criticality?: GraphEdgeData['criticality'] }
): GraphEdgeData {
  return {
    id: `edge:${type}:${source}->${target}`,
    source,
    target,
    type,
    evidence,
    evidenceSource,
    confidence,
    description,
    timestamp,
    ...extras,
  };
}

/**
 * Generates a realistic, deterministic enterprise VMware ESXi 8 datacenter reference topology
 * containing 4 Windows Servers (AD/DC, SQL, IIS/ERP, Veeam Backup), a Zabbix 7 monitoring VM,
 * and 3 Linux server VMs (HAProxy/VPN Gateway, Nginx/Node Web, PostgreSQL/Redis DB).
 *
 * Explicitly tagged as `isSimulated: true` so it is never conflated with live host /proc scans.
 */
export function buildEsxiLabDiscovery(): DiscoveryResult {
  const timestamp = new Date().toISOString();

  const hypervisor: HypervisorInfo = {
    id: 'hyp:esxi-dc1-01',
    hostname: 'esxi-dc1-01.corp.local',
    product: 'VMware ESXi',
    version: '8.0.2',
    build: '23305546',
    hardwareModel: 'Dell PowerEdge R750',
    cpuModel: '2× Intel Xeon Gold 6338 @ 2.0GHz',
    physicalCores: 64,
    logicalThreads: 128,
    allocatedVcpu: 42,
    memoryTotalGb: 256,
    memoryAllocatedGb: 148,
    managementIp: '10.10.1.10',
    clusterName: 'DC1-Prod-Cluster',
    datacenter: 'Tehran-DC1',
    uptimeSeconds: 86400 * 74 + 14220,
    physicalNics: [
      { name: 'vmnic0', speedMbps: 10000, state: 'UP', vswitch: 'vSwitch0' },
      { name: 'vmnic1', speedMbps: 10000, state: 'UP', vswitch: 'vSwitch0' },
      { name: 'vmnic2', speedMbps: 25000, state: 'UP', vswitch: 'vSwitch1' },
      { name: 'vmnic3', speedMbps: 25000, state: 'UP', vswitch: 'vSwitch1' },
    ],
    datastores: [
      {
        id: 'ds:nvme-01',
        name: 'ds-nvme-01',
        type: 'VMFS-6',
        capacityGb: 4096,
        usedGb: 2380,
        freeGb: 1716,
        vmCount: 7,
        tier: 'NVMe RAID-10 · Production OS & DB',
      },
      {
        id: 'ds:iscsi-01',
        name: 'ds-iscsi-01',
        type: 'iSCSI',
        capacityGb: 12288,
        usedGb: 6420,
        freeGb: 5868,
        vmCount: 2,
        tier: 'SAN iSCSI · Backup Repository & Bulk',
      },
    ],
    vswitches: [
      {
        id: 'vsw:vSwitch0',
        name: 'vSwitch0',
        uplinks: ['vmnic0', 'vmnic1'],
        mtu: 1500,
        portGroups: [
          { name: 'Management Network', vlanId: 10, subnet: '10.10.1.0/24', purpose: 'ESXi mgmt & vCenter API' },
          { name: 'VM-Prod-VLAN10', vlanId: 10, subnet: '10.10.10.0/24', purpose: 'Windows AD, ERP, Backup, Zabbix' },
          { name: 'DMZ-Edge-VLAN20', vlanId: 20, subnet: '10.10.20.0/24', purpose: 'HAProxy gateway & Web proxy' },
        ],
      },
      {
        id: 'vsw:vSwitch1',
        name: 'vSwitch1',
        uplinks: ['vmnic2', 'vmnic3'],
        mtu: 9000,
        portGroups: [
          { name: 'Storage-iSCSI-VLAN30', vlanId: 30, subnet: '10.10.30.0/24', purpose: 'VMFS iSCSI multipath traffic' },
          { name: 'DB-Internal-VLAN40', vlanId: 40, subnet: '10.10.40.0/24', purpose: 'Isolated SQL Server & PostgreSQL' },
        ],
      },
    ],
    vms: [
      {
        id: 'vm:dc01',
        name: 'DC01-WIN2022',
        displayRole: 'Active Directory & DNS',
        osFamily: 'windows',
        osName: 'Windows Server 2022 Datacenter',
        powerState: 'poweredOn',
        vcpu: 4,
        memoryGb: 16,
        diskGb: 160,
        datastore: 'ds-nvme-01',
        portGroup: 'VM-Prod-VLAN10',
        vlanId: 10,
        ipAddress: '10.10.10.10',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Nightly-Core-Infra',
        criticality: 'critical',
        notes: 'Primary domain controller (corp.local), Kerberos KDC, LDAPS, and internal DNS resolver.',
      },
      {
        id: 'vm:sql01',
        name: 'SQL01-WIN2022',
        displayRole: 'Microsoft SQL Server 2022',
        osFamily: 'windows',
        osName: 'Windows Server 2022 Standard',
        powerState: 'poweredOn',
        vcpu: 8,
        memoryGb: 32,
        diskGb: 650,
        datastore: 'ds-nvme-01',
        portGroup: 'DB-Internal-VLAN40',
        vlanId: 40,
        ipAddress: '10.10.40.20',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Hourly-SQL-Log-Backup',
        criticality: 'critical',
        notes: 'Hosts ERP production database (MSSQLSERVER :1433) and SQL Server Reporting Services.',
      },
      {
        id: 'vm:app01',
        name: 'APP01-WIN2019',
        displayRole: 'IIS & .NET ERP Application',
        osFamily: 'windows',
        osName: 'Windows Server 2019 Standard',
        powerState: 'poweredOn',
        vcpu: 6,
        memoryGb: 24,
        diskGb: 320,
        datastore: 'ds-nvme-01',
        portGroup: 'VM-Prod-VLAN10',
        vlanId: 10,
        ipAddress: '10.10.10.30',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Nightly-Core-Infra',
        criticality: 'high',
        notes: 'Runs IIS 10 ERP web API (:8443), SMB document shares (:445), and Windows Auth via DC01.',
      },
      {
        id: 'vm:backup01',
        name: 'BACKUP01-WIN2022',
        displayRole: 'Veeam Backup & Replication',
        osFamily: 'windows',
        osName: 'Windows Server 2022 Standard',
        powerState: 'poweredOn',
        vcpu: 6,
        memoryGb: 24,
        diskGb: 2400,
        datastore: 'ds-iscsi-01',
        portGroup: 'VM-Prod-VLAN10',
        vlanId: 10,
        ipAddress: '10.10.10.40',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: false,
        backupJobName: null,
        criticality: 'high',
        notes: 'Orchestrates ESXi snapshot backups and SQL transaction log truncation to ds-iscsi-01.',
      },
      {
        id: 'vm:zbx01',
        name: 'ZBX01-UBUNTU24',
        displayRole: 'Zabbix 7.0 LTS Monitoring',
        osFamily: 'linux',
        osName: 'Ubuntu Server 24.04 LTS',
        powerState: 'poweredOn',
        vcpu: 4,
        memoryGb: 16,
        diskGb: 400,
        datastore: 'ds-nvme-01',
        portGroup: 'VM-Prod-VLAN10',
        vlanId: 10,
        ipAddress: '10.10.10.50',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Nightly-Linux-Tier',
        criticality: 'high',
        notes: 'Central Zabbix server (:10051), VMware collector polling ESXi API, Nginx/PHP-FPM web UI.',
      },
      {
        id: 'vm:lnx-gw01',
        name: 'LNX-GW01',
        displayRole: 'HAProxy Edge & WireGuard VPN',
        osFamily: 'linux',
        osName: 'Rocky Linux 9.4',
        powerState: 'poweredOn',
        vcpu: 2,
        memoryGb: 8,
        diskGb: 80,
        datastore: 'ds-nvme-01',
        portGroup: 'DMZ-Edge-VLAN20',
        vlanId: 20,
        ipAddress: '10.10.20.10',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Nightly-Linux-Tier',
        criticality: 'critical',
        notes: 'TLS termination with HAProxy (:443), WireGuard admin VPN (UDP :51820), and rsyslog sink.',
      },
      {
        id: 'vm:lnx-web01',
        name: 'LNX-WEB01',
        displayRole: 'Nginx Reverse Proxy & Portal API',
        osFamily: 'linux',
        osName: 'Ubuntu Server 24.04 LTS',
        powerState: 'poweredOn',
        vcpu: 4,
        memoryGb: 8,
        diskGb: 120,
        datastore: 'ds-nvme-01',
        portGroup: 'DMZ-Edge-VLAN20',
        vlanId: 20,
        ipAddress: '10.10.20.20',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Nightly-Linux-Tier',
        criticality: 'high',
        notes: 'Routes external web traffic to Node portal (:3000), Zabbix UI, and internal IIS ERP API.',
      },
      {
        id: 'vm:lnx-db01',
        name: 'LNX-DB01',
        displayRole: 'PostgreSQL 16 & Redis 7',
        osFamily: 'linux',
        osName: 'Debian GNU/Linux 12',
        powerState: 'poweredOn',
        vcpu: 8,
        memoryGb: 16,
        diskGb: 900,
        datastore: 'ds-iscsi-01',
        portGroup: 'DB-Internal-VLAN40',
        vlanId: 40,
        ipAddress: '10.10.40.30',
        guestTools: 'running',
        monitoredByZabbix: true,
        backupProtected: true,
        backupJobName: 'Hourly-PG-BaseBackup',
        criticality: 'critical',
        notes: 'Dedicated PostgreSQL 16 backing Zabbix metrics & portal state plus Redis 7 session cache.',
      },
    ],
  };

  // Build Graph Nodes
  const nodes: GraphNodeData[] = [];
  const edges: GraphEdgeData[] = [];

  nodes.push({
    id: hypervisor.id,
    type: 'hypervisor',
    label: hypervisor.hostname,
    subtitle: `${hypervisor.product} ${hypervisor.version} · ${hypervisor.physicalCores}C / ${hypervisor.memoryTotalGb}GB`,
    status: 'online',
    meta: {
      hostname: hypervisor.hostname,
      product: `${hypervisor.product} ${hypervisor.version} (Build ${hypervisor.build})`,
      hardwareModel: hypervisor.hardwareModel,
      cpuModel: hypervisor.cpuModel,
      physicalCores: hypervisor.physicalCores,
      allocatedVcpu: hypervisor.allocatedVcpu,
      memoryTotalGb: hypervisor.memoryTotalGb,
      memoryAllocatedGb: hypervisor.memoryAllocatedGb,
      managementIp: hypervisor.managementIp,
      clusterName: hypervisor.clusterName,
      datacenter: hypervisor.datacenter,
      uptimeSeconds: hypervisor.uptimeSeconds,
      vmCount: hypervisor.vms.length,
    },
  });

  // Virtual switches
  for (const vsw of hypervisor.vswitches) {
    nodes.push({
      id: vsw.id,
      type: 'switch',
      label: vsw.name,
      subtitle: `${vsw.portGroups.length} port groups · MTU ${vsw.mtu}`,
      status: 'active',
      meta: {
        name: vsw.name,
        mtu: vsw.mtu,
        uplinks: vsw.uplinks,
        portGroups: vsw.portGroups.map((pg) => `${pg.name} (VLAN ${pg.vlanId})`),
      },
    });
    edges.push(
      makeEdge(
        hypervisor.id,
        vsw.id,
        'HOSTS',
        'OBSERVED',
        'ESXi HostSystem networkSystem config (reference)',
        1.0,
        `${hypervisor.hostname} hosts virtual switch ${vsw.name} with uplinks ${vsw.uplinks.join(', ')}.`,
        timestamp,
        { criticality: 'critical' }
      )
    );
  }

  // Datastores
  for (const ds of hypervisor.datastores) {
    const pct = Math.round((ds.usedGb / ds.capacityGb) * 100);
    nodes.push({
      id: ds.id,
      type: 'datastore',
      label: ds.name,
      subtitle: `${ds.type} · ${pct}% used (${ds.freeGb} GB free)`,
      status: pct > 80 ? 'warning' : 'healthy',
      meta: {
        name: ds.name,
        type: ds.type,
        capacityGb: ds.capacityGb,
        usedGb: ds.usedGb,
        freeGb: ds.freeGb,
        utilizationPct: pct,
        tier: ds.tier,
      },
    });
    edges.push(
      makeEdge(
        hypervisor.id,
        ds.id,
        'HOSTS',
        'OBSERVED',
        'ESXi storageSystem datastore mount (reference)',
        1.0,
        `${hypervisor.hostname} mounts ${ds.type} datastore ${ds.name}.`,
        timestamp,
        { criticality: 'critical' }
      )
    );
  }

  // Virtual machines
  for (const vm of hypervisor.vms) {
    nodes.push({
      id: vm.id,
      type: 'vm',
      label: vm.name,
      subtitle: `${vm.displayRole} · ${vm.ipAddress}`,
      status: vm.powerState,
      meta: {
        name: vm.name,
        displayRole: vm.displayRole,
        osFamily: vm.osFamily,
        osName: vm.osName,
        powerState: vm.powerState,
        vcpu: vm.vcpu,
        memoryGb: vm.memoryGb,
        diskGb: vm.diskGb,
        datastore: vm.datastore,
        portGroup: vm.portGroup,
        vlanId: vm.vlanId,
        ipAddress: vm.ipAddress,
        guestTools: vm.guestTools,
        monitoredByZabbix: vm.monitoredByZabbix,
        backupProtected: vm.backupProtected,
        backupJobName: vm.backupJobName,
        criticality: vm.criticality,
        notes: vm.notes,
      },
    });

    edges.push(
      makeEdge(
        hypervisor.id,
        vm.id,
        'VIRTUALIZES',
        'OBSERVED',
        'VMware ESXi vmfs inventory (reference)',
        1.0,
        `${hypervisor.hostname} runs virtual machine ${vm.name} (${vm.osName}).`,
        timestamp,
        { criticality: vm.criticality }
      )
    );

    edges.push(
      makeEdge(
        vm.id,
        `ds:${vm.datastore.replace(/^ds-/, '')}`,
        'STORES_ON',
        'OBSERVED',
        'VMX virtual disk backing path (reference)',
        1.0,
        `${vm.name} stores its VMDK disks on datastore ${vm.datastore}.`,
        timestamp,
        { criticality: vm.criticality }
      )
    );

    const switchId =
      vm.vlanId === 30 || vm.vlanId === 40 ? 'vsw:vSwitch1' : 'vsw:vSwitch0';
    edges.push(
      makeEdge(
        vm.id,
        switchId,
        'CONNECTED_TO_NET',
        'OBSERVED',
        `vNIC attached to ${vm.portGroup} (VLAN ${vm.vlanId})`,
        1.0,
        `${vm.name} attaches to ${switchId.replace('vsw:', '')} via port group ${vm.portGroup}.`,
        timestamp,
        { criticality: 'high' }
      )
    );
  }

  // Services inventory (Windows + Linux + Zabbix)
  const services: ServiceInfo[] = [
    // DC01
    { unitName: 'NTDS (Active Directory)', description: 'Domain Controller & Kerberos KDC', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 712, unitType: 'win-service', fragmentPath: 'C:\\Windows\\System32\\lsass.exe', hostName: 'DC01-WIN2022', osFamily: 'windows', relatedPids: [712], evidence: 'OBSERVED', evidenceSource: 'SCM / Zabbix Windows template (reference)' },
    { unitName: 'DNS Server', description: 'Internal DNS zone corp.local', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1420, unitType: 'win-service', fragmentPath: 'C:\\Windows\\System32\\dns.exe', hostName: 'DC01-WIN2022', osFamily: 'windows', relatedPids: [1420], evidence: 'OBSERVED', evidenceSource: 'SCM / Zabbix Windows template (reference)' },
    { unitName: 'Zabbix Agent 2 (DC01)', description: 'Host & AD metrics agent', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 2104, unitType: 'win-service', fragmentPath: 'C:\\Program Files\\Zabbix Agent 2\\zabbix_agent2.exe', hostName: 'DC01-WIN2022', osFamily: 'windows', relatedPids: [2104], evidence: 'OBSERVED', evidenceSource: 'SCM service state (reference)' },
    // SQL01
    { unitName: 'MSSQLSERVER', description: 'Microsoft SQL Server 2022 Engine', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 2480, unitType: 'win-service', fragmentPath: 'C:\\Program Files\\Microsoft SQL Server\\MSSQL16\\sqlservr.exe', hostName: 'SQL01-WIN2022', osFamily: 'windows', relatedPids: [2480], evidence: 'OBSERVED', evidenceSource: 'SCM / SQL DMV discovery (reference)' },
    { unitName: 'SQLServerReportingServices', description: 'SSRS Financial Reports', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 3110, unitType: 'win-service', fragmentPath: 'C:\\Program Files\\Microsoft SQL Server Reporting Services', hostName: 'SQL01-WIN2022', osFamily: 'windows', relatedPids: [3110], evidence: 'OBSERVED', evidenceSource: 'SCM service state (reference)' },
    // APP01
    { unitName: 'W3SVC (IIS 10)', description: 'ERP .NET Core API & Web Site', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1884, unitType: 'win-service', fragmentPath: 'C:\\Windows\\System32\\inetsrv\\w3wp.exe', hostName: 'APP01-WIN2019', osFamily: 'windows', relatedPids: [1884], evidence: 'OBSERVED', evidenceSource: 'IIS AppPool & SCM (reference)' },
    { unitName: 'LanmanServer (SMB)', description: 'Internal ERP file share', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 4, unitType: 'win-service', fragmentPath: 'System', hostName: 'APP01-WIN2019', osFamily: 'windows', relatedPids: [4], evidence: 'OBSERVED', evidenceSource: 'SCM service state (reference)' },
    // BACKUP01
    { unitName: 'VeeamBackupSvc', description: 'Veeam Backup & Replication Engine', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 4012, unitType: 'win-service', fragmentPath: 'C:\\Program Files\\Veeam\\Backup and Replication\\Veeam.Backup.Service.exe', hostName: 'BACKUP01-WIN2022', osFamily: 'windows', relatedPids: [4012], evidence: 'OBSERVED', evidenceSource: 'SCM service state (reference)' },
    // ZBX01
    { unitName: 'zabbix-server.service', description: 'Zabbix 7.0 LTS Server & VMware Collector', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1120, unitType: 'simple', fragmentPath: '/lib/systemd/system/zabbix-server.service', hostName: 'ZBX01-UBUNTU24', osFamily: 'linux', relatedPids: [1120, 1128], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    { unitName: 'nginx.service (Zabbix UI)', description: 'Zabbix Web Frontend & PHP-FPM', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1290, unitType: 'forking', fragmentPath: '/lib/systemd/system/nginx.service', hostName: 'ZBX01-UBUNTU24', osFamily: 'linux', relatedPids: [1290], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    // LNX-GW01
    { unitName: 'haproxy.service', description: 'HAProxy TLS Edge Load Balancer', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 940, unitType: 'notify', fragmentPath: '/usr/lib/systemd/system/haproxy.service', hostName: 'LNX-GW01', osFamily: 'linux', relatedPids: [940], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    { unitName: 'wg-quick@wg0.service', description: 'WireGuard Administrative VPN', loadState: 'loaded', activeState: 'active', subState: 'exited', mainPid: null, unitType: 'oneshot', fragmentPath: '/usr/lib/systemd/system/wg-quick@.service', hostName: 'LNX-GW01', osFamily: 'linux', relatedPids: [], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    { unitName: 'rsyslog.service', description: 'Centralized Syslog Collector', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1015, unitType: 'notify', fragmentPath: '/usr/lib/systemd/system/rsyslog.service', hostName: 'LNX-GW01', osFamily: 'linux', relatedPids: [1015], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    // LNX-WEB01
    { unitName: 'nginx.service (Edge Proxy)', description: 'Reverse proxy for Portal & ERP', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 890, unitType: 'forking', fragmentPath: '/lib/systemd/system/nginx.service', hostName: 'LNX-WEB01', osFamily: 'linux', relatedPids: [890], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    { unitName: 'node-portal.service', description: 'Customer Portal Node.js API', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1340, unitType: 'simple', fragmentPath: '/etc/systemd/system/node-portal.service', hostName: 'LNX-WEB01', osFamily: 'linux', relatedPids: [1340], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    // LNX-DB01
    { unitName: 'postgresql@16.service', description: 'PostgreSQL 16 Primary Database', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1050, unitType: 'forking', fragmentPath: '/lib/systemd/system/postgresql@.service', hostName: 'LNX-DB01', osFamily: 'linux', relatedPids: [1050, 1062], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
    { unitName: 'redis-server.service', description: 'Redis 7 In-Memory Cache', loadState: 'loaded', activeState: 'active', subState: 'running', mainPid: 1185, unitType: 'notify', fragmentPath: '/lib/systemd/system/redis-server.service', hostName: 'LNX-DB01', osFamily: 'linux', relatedPids: [1185], evidence: 'OBSERVED', evidenceSource: 'systemctl list-units (reference)' },
  ];

  // Key detail service & port nodes (toggled cleanly by showDetailNodes)
  const ports: PortInfo[] = [
    { id: 'port:dc01:53', protocol: 'UDP', ipVersion: 'IPv4', localAddress: '10.10.10.10', localPort: 53, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.10)', exposureNote: 'Internal VLAN 10 DNS resolver.', inode: '10053', uid: 0, owningPid: 1420, processName: 'dns.exe', systemdUnit: 'DNS Server', hostName: 'DC01-WIN2022', serviceLabel: 'Active Directory DNS', evidence: 'OBSERVED', evidenceSource: 'Windows TCP/UDP table (reference)' },
    { id: 'port:dc01:88', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.10', localPort: 88, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.10)', exposureNote: 'Internal Kerberos authentication.', inode: '10088', uid: 0, owningPid: 712, processName: 'lsass.exe', systemdUnit: 'NTDS (Active Directory)', hostName: 'DC01-WIN2022', serviceLabel: 'Kerberos KDC', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:dc01:636', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.10', localPort: 636, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.10)', exposureNote: 'LDAPS encrypted directory queries.', inode: '10636', uid: 0, owningPid: 712, processName: 'lsass.exe', systemdUnit: 'NTDS (Active Directory)', hostName: 'DC01-WIN2022', serviceLabel: 'LDAPS', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:dc01:3389', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.10', localPort: 3389, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.10)', exposureNote: 'Admin RDP restricted to VPN subnet.', inode: '13389', uid: 0, owningPid: 712, processName: 'svchost.exe', systemdUnit: 'TermService', hostName: 'DC01-WIN2022', serviceLabel: 'RDP', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:sql01:1433', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.40.20', localPort: 1433, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.40.20)', exposureNote: 'Isolated DB-Internal VLAN 40 listener.', inode: '21433', uid: 0, owningPid: 2480, processName: 'sqlservr.exe', systemdUnit: 'MSSQLSERVER', hostName: 'SQL01-WIN2022', serviceLabel: 'MS SQL Server', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:app01:8443', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.30', localPort: 8443, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.30)', exposureNote: 'Internal HTTPS endpoint behind Nginx.', inode: '38443', uid: 0, owningPid: 1884, processName: 'w3wp.exe', systemdUnit: 'W3SVC (IIS 10)', hostName: 'APP01-WIN2019', serviceLabel: 'ERP .NET API', evidence: 'OBSERVED', evidenceSource: 'IIS binding table (reference)' },
    { id: 'port:app01:445', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.30', localPort: 445, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.30)', exposureNote: 'SMB share on internal VLAN 10.', inode: '30445', uid: 0, owningPid: 4, processName: 'System', systemdUnit: 'LanmanServer (SMB)', hostName: 'APP01-WIN2019', serviceLabel: 'SMB Share', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:bkp01:9392', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.40', localPort: 9392, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.40)', exposureNote: 'Veeam Backup console API.', inode: '49392', uid: 0, owningPid: 4012, processName: 'Veeam.Backup.Service.exe', systemdUnit: 'VeeamBackupSvc', hostName: 'BACKUP01-WIN2022', serviceLabel: 'Veeam API', evidence: 'OBSERVED', evidenceSource: 'Windows TCP table (reference)' },
    { id: 'port:zbx01:10051', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.50', localPort: 10051, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.50)', exposureNote: 'Zabbix server active check/trapper port.', inode: '51051', uid: 105, owningPid: 1120, processName: 'zabbix_server', systemdUnit: 'zabbix-server.service', hostName: 'ZBX01-UBUNTU24', serviceLabel: 'Zabbix Trapper', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
    { id: 'port:zbx01:443', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.10.50', localPort: 443, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.10.50)', exposureNote: 'Zabbix web frontend HTTPS.', inode: '50443', uid: 0, owningPid: 1290, processName: 'nginx', systemdUnit: 'nginx.service (Zabbix UI)', hostName: 'ZBX01-UBUNTU24', serviceLabel: 'Zabbix Web UI', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
    { id: 'port:gw01:443', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '0.0.0.0', localPort: 443, bindScope: 'wildcard_v4', bindLabel: 'All IPv4 interfaces (0.0.0.0)', exposureNote: 'Listening on all IPv4 interfaces in DMZ. Does NOT confirm public exposure without edge firewall verification.', inode: '60443', uid: 0, owningPid: 940, processName: 'haproxy', systemdUnit: 'haproxy.service', hostName: 'LNX-GW01', serviceLabel: 'HAProxy TLS', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
    { id: 'port:gw01:51820', protocol: 'UDP', ipVersion: 'IPv4', localAddress: '0.0.0.0', localPort: 51820, bindScope: 'wildcard_v4', bindLabel: 'All IPv4 interfaces (0.0.0.0)', exposureNote: 'WireGuard VPN tunnel endpoint. Requires NAT/firewall verification.', inode: '61820', uid: 0, owningPid: null, processName: 'kernel-wg', systemdUnit: 'wg-quick@wg0.service', hostName: 'LNX-GW01', serviceLabel: 'WireGuard VPN', evidence: 'INFERRED', evidenceSource: 'ip link show wg0 (reference)' },
    { id: 'port:gw01:514', protocol: 'UDP', ipVersion: 'IPv4', localAddress: '10.10.20.10', localPort: 514, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.20.10)', exposureNote: 'Internal syslog receiver.', inode: '60514', uid: 0, owningPid: 1015, processName: 'rsyslogd', systemdUnit: 'rsyslog.service', hostName: 'LNX-GW01', serviceLabel: 'Syslog', evidence: 'OBSERVED', evidenceSource: '/proc/net/udp (reference)' },
    { id: 'port:web01:3000', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '127.0.0.1', localPort: 3000, bindScope: 'loopback_v4', bindLabel: 'Loopback (IPv4)', exposureNote: 'Localhost only behind Nginx.', inode: '73000', uid: 1000, owningPid: 1340, processName: 'node', systemdUnit: 'node-portal.service', hostName: 'LNX-WEB01', serviceLabel: 'Portal API', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
    { id: 'port:db01:5432', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '10.10.40.30', localPort: 5432, bindScope: 'interface_v4', bindLabel: 'Specific IPv4 (10.10.40.30)', exposureNote: 'Isolated DB-Internal VLAN 40 listener.', inode: '85432', uid: 108, owningPid: 1050, processName: 'postgres', systemdUnit: 'postgresql@16.service', hostName: 'LNX-DB01', serviceLabel: 'PostgreSQL 16', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
    { id: 'port:db01:6379', protocol: 'TCP', ipVersion: 'IPv4', localAddress: '127.0.0.1', localPort: 6379, bindScope: 'loopback_v4', bindLabel: 'Loopback (IPv4)', exposureNote: 'Localhost Redis cache.', inode: '86379', uid: 112, owningPid: 1185, processName: 'redis-server', systemdUnit: 'redis-server.service', hostName: 'LNX-DB01', serviceLabel: 'Redis 7', evidence: 'OBSERVED', evidenceSource: '/proc/net/tcp (reference)' },
  ];

  // Attach detail port nodes (hidden in compact VM mode, visible when user toggles detailed sockets)
  for (const port of ports) {
    const ownerVm = hypervisor.vms.find((v) => v.name === port.hostName);
    if (!ownerVm) continue;
    nodes.push({
      id: port.id,
      type: 'port',
      label: `${port.protocol} :${port.localPort}`,
      subtitle: `${port.serviceLabel ?? port.processName ?? 'socket'} · ${ownerVm.name}`,
      status: port.owningPid ? 'attributed' : 'unattributed',
      meta: {
        protocol: port.protocol,
        ipVersion: port.ipVersion,
        localAddress: port.localAddress,
        localPort: port.localPort,
        bindScope: port.bindScope,
        bindLabel: port.bindLabel,
        exposureNote: port.exposureNote,
        inode: port.inode,
        uid: port.uid,
        owningPid: port.owningPid,
        processName: port.processName,
        systemdUnit: port.systemdUnit,
        hostName: ownerVm.name,
        osFamily: ownerVm.osFamily,
        isDetailNode: true,
      },
    });
    edges.push(
      makeEdge(
        ownerVm.id,
        port.id,
        'OWNS',
        port.evidence,
        port.evidenceSource,
        port.evidence === 'OBSERVED' ? 1.0 : 0.78,
        `${ownerVm.name} exposes ${port.protocol} ${port.localAddress}:${port.localPort} (${port.serviceLabel ?? port.systemdUnit}).`,
        timestamp,
        { protocol: port.protocol, port: port.localPort, criticality: 'medium' }
      )
    );
  }

  // Cross-VM real-world application, AD, DB, monitoring, proxy, and backup dependencies!
  // Authentication -> DC01
  for (const vmId of ['vm:sql01', 'vm:app01', 'vm:backup01', 'vm:zbx01']) {
    const vm = hypervisor.vms.find((v) => v.id === vmId)!;
    edges.push(
      makeEdge(
        vmId,
        'vm:dc01',
        'AUTHENTICATES_WITH',
        vm.osFamily === 'windows' ? 'OBSERVED' : 'INFERRED',
        vm.osFamily === 'windows'
          ? 'Active Directory domain join & Kerberos TGT traffic (:88 / :636)'
          : 'LDAPS/SSSD bind to DC01-WIN2022 (:636)',
        vm.osFamily === 'windows' ? 0.98 : 0.85,
        `${vm.name} relies on DC01-WIN2022 for DNS (:53), Kerberos (:88), and LDAPS identity (:636).`,
        timestamp,
        { protocol: 'TCP', port: 636, criticality: 'critical' }
      )
    );
  }

  // Application & Reverse Proxy traffic
  edges.push(
    makeEdge('vm:lnx-gw01', 'vm:lnx-web01', 'PROXIES_TO', 'OBSERVED', 'haproxy.cfg backend portal_web (10.10.20.20:443)', 0.99, 'HAProxy terminates TLS and proxies web portal traffic to LNX-WEB01.', timestamp, { protocol: 'TCP', port: 443, criticality: 'critical' }),
    makeEdge('vm:lnx-web01', 'vm:app01', 'PROXIES_TO', 'OBSERVED', 'nginx upstream erp_api (10.10.10.30:8443)', 0.98, 'Nginx reverse proxies ERP API calls to IIS 10 on APP01-WIN2019.', timestamp, { protocol: 'TCP', port: 8443, criticality: 'critical' }),
    makeEdge('vm:lnx-web01', 'vm:zbx01', 'PROXIES_TO', 'OBSERVED', 'nginx location /zabbix -> 10.10.10.50:443', 0.96, 'Nginx exposes the internal Zabbix 7.0 web UI over HTTPS.', timestamp, { protocol: 'TCP', port: 443, criticality: 'medium' }),
  );

  // Database dependencies
  edges.push(
    makeEdge('vm:app01', 'vm:sql01', 'QUERIES_DB', 'OBSERVED', 'ERP .NET connection string -> 10.10.40.20:1433 (redacted)', 0.99, 'APP01-WIN2019 reads and writes ERP transactions to Microsoft SQL Server on SQL01-WIN2022.', timestamp, { protocol: 'TCP', port: 1433, criticality: 'critical' }),
    makeEdge('vm:zbx01', 'vm:lnx-db01', 'QUERIES_DB', 'OBSERVED', 'zabbix_server.conf DBHost=10.10.40.30:5432', 0.99, 'Zabbix Server stores monitoring history and trends in PostgreSQL 16 on LNX-DB01.', timestamp, { protocol: 'TCP', port: 5432, criticality: 'critical' }),
    makeEdge('vm:lnx-web01', 'vm:lnx-db01', 'QUERIES_DB', 'OBSERVED', 'node-portal TCP ESTABLISHED -> 10.10.40.30:5432', 0.97, 'Customer Portal API queries PostgreSQL 16 on LNX-DB01.', timestamp, { protocol: 'TCP', port: 5432, criticality: 'high' }),
  );

  // Zabbix monitoring across ESXi, all 4 Windows Servers, and all 3 Linux VMs
  edges.push(
    makeEdge('vm:zbx01', hypervisor.id, 'MONITORS', 'OBSERVED', 'Zabbix VMware Collector API poll (https://10.10.1.10/sdk)', 0.98, 'Zabbix polls ESXi host hardware, datastore usage, and VM power states via VMware SDK.', timestamp, { protocol: 'TCP', port: 443, criticality: 'high' }),
  );
  for (const vm of hypervisor.vms) {
    if (vm.id === 'vm:zbx01') continue;
    edges.push(
      makeEdge(
        'vm:zbx01',
        vm.id,
        'MONITORS',
        'OBSERVED',
        `Zabbix Agent 2 passive/active checks (${vm.ipAddress}:10050)`,
        0.96,
        `ZBX01-UBUNTU24 monitors ${vm.name} CPU, memory, services, and disk metrics.`,
        timestamp,
        { protocol: 'TCP', port: 10050, criticality: 'medium' }
      )
    );
  }

  // Veeam Backup protection
  edges.push(
    makeEdge('vm:backup01', hypervisor.id, 'BACKS_UP', 'OBSERVED', 'Veeam VMware VDDK snapshot API (:443)', 0.98, 'BACKUP01-WIN2022 triggers ESXi snapshots for nightly VM backups.', timestamp, { protocol: 'TCP', port: 443, criticality: 'high' }),
    makeEdge('vm:backup01', 'vm:sql01', 'BACKS_UP', 'OBSERVED', 'Veeam SQL transaction log job (Hourly-SQL-Log-Backup)', 0.97, 'Application-aware SQL Server backup protecting ERP databases.', timestamp, { protocol: 'TCP', port: 1433, criticality: 'critical' }),
    makeEdge('vm:backup01', 'vm:dc01', 'BACKS_UP', 'OBSERVED', 'Veeam VSS Active Directory job (Nightly-Core-Infra)', 0.95, 'Application-aware Active Directory state backup.', timestamp, { protocol: 'TCP', port: 445, criticality: 'critical' }),
    makeEdge('vm:backup01', 'vm:lnx-db01', 'BACKS_UP', 'INFERRED', 'Scheduled pg_dump/basebackup orchestration (Hourly-PG-BaseBackup)', 0.82, 'Protects PostgreSQL 16 backing Zabbix and portal data.', timestamp, { protocol: 'TCP', port: 22, criticality: 'high' }),
  );

  // Syslog forwarding to LNX-GW01
  edges.push(
    makeEdge('vm:lnx-web01', 'vm:lnx-gw01', 'CONNECTS_TO', 'INFERRED', 'rsyslog forwarding rule -> 10.10.20.10:514/udp', 0.8, 'LNX-WEB01 forwards Nginx access/error logs to rsyslog on LNX-GW01.', timestamp, { protocol: 'UDP', port: 514, criticality: 'low' }),
  );

  // Processes table (representative processes across Windows, Linux, and Zabbix)
  const processes: ProcessInfo[] = [
    { pid: 712, ppid: 500, name: 'lsass.exe', state: 'R', executablePath: 'C:\\Windows\\System32\\lsass.exe', commandLine: 'C:\\Windows\\System32\\lsass.exe', redactedArgumentsCount: 0, user: 'SYSTEM', uid: 0, cpuPercent: 4.2, memoryRssBytes: 1820 * 1024 ** 2, memoryPercent: 11.4, startTimeIso: '2026-10-16T04:12:00Z', threads: 48, systemdUnit: 'NTDS (Active Directory)', cgroupPath: null, hostName: 'DC01-WIN2022', childPids: [], socketInodes: ['10088', '10636'], accessLimited: false, accessNotes: [] },
    { pid: 1420, ppid: 500, name: 'dns.exe', state: 'S', executablePath: 'C:\\Windows\\System32\\dns.exe', commandLine: 'C:\\Windows\\System32\\dns.exe', redactedArgumentsCount: 0, user: 'SYSTEM', uid: 0, cpuPercent: 1.1, memoryRssBytes: 420 * 1024 ** 2, memoryPercent: 2.6, startTimeIso: '2026-10-16T04:12:12Z', threads: 18, systemdUnit: 'DNS Server', cgroupPath: null, hostName: 'DC01-WIN2022', childPids: [], socketInodes: ['10053'], accessLimited: false, accessNotes: [] },
    { pid: 2480, ppid: 500, name: 'sqlservr.exe', state: 'R', executablePath: 'C:\\Program Files\\Microsoft SQL Server\\MSSQL16\\sqlservr.exe', commandLine: 'sqlservr.exe -sMSSQLSERVER -k [REDACTED]', redactedArgumentsCount: 1, user: 'NT Service\\MSSQLSERVER', uid: 0, cpuPercent: 28.4, memoryRssBytes: 18 * 1024 ** 3, memoryPercent: 56.2, startTimeIso: '2026-10-18T02:00:05Z', threads: 112, systemdUnit: 'MSSQLSERVER', cgroupPath: null, hostName: 'SQL01-WIN2022', childPids: [], socketInodes: ['21433'], accessLimited: false, accessNotes: [] },
    { pid: 1884, ppid: 1100, name: 'w3wp.exe', state: 'R', executablePath: 'C:\\Windows\\System32\\inetsrv\\w3wp.exe', commandLine: 'w3wp.exe -ap "ERP-API" -h "C:\\inetpub\\temp\\apppools"', redactedArgumentsCount: 0, user: 'IIS APPPOOL\\ERP-API', uid: 0, cpuPercent: 14.6, memoryRssBytes: 4.8 * 1024 ** 3, memoryPercent: 20.0, startTimeIso: '2026-12-20T06:30:00Z', threads: 64, systemdUnit: 'W3SVC (IIS 10)', cgroupPath: null, hostName: 'APP01-WIN2019', childPids: [], socketInodes: ['38443'], accessLimited: false, accessNotes: [] },
    { pid: 4012, ppid: 500, name: 'Veeam.Backup.Service.exe', state: 'S', executablePath: 'C:\\Program Files\\Veeam\\Backup and Replication\\Veeam.Backup.Service.exe', commandLine: 'Veeam.Backup.Service.exe --db-conn=[REDACTED]', redactedArgumentsCount: 1, user: 'CORP\\svc-veeam', uid: 0, cpuPercent: 6.5, memoryRssBytes: 3.1 * 1024 ** 3, memoryPercent: 12.9, startTimeIso: '2026-11-02T01:00:00Z', threads: 38, systemdUnit: 'VeeamBackupSvc', cgroupPath: null, hostName: 'BACKUP01-WIN2022', childPids: [], socketInodes: ['49392'], accessLimited: false, accessNotes: [] },
    { pid: 1120, ppid: 1, name: 'zabbix_server', state: 'S', executablePath: '/usr/sbin/zabbix_server', commandLine: '/usr/sbin/zabbix_server -c /etc/zabbix/zabbix_server.conf', redactedArgumentsCount: 0, user: 'zabbix', uid: 105, cpuPercent: 9.8, memoryRssBytes: 1.6 * 1024 ** 3, memoryPercent: 10.0, startTimeIso: '2026-11-12T08:00:00Z', threads: 32, systemdUnit: 'zabbix-server.service', cgroupPath: '/system.slice/zabbix-server.service', hostName: 'ZBX01-UBUNTU24', childPids: [1128], socketInodes: ['51051'], accessLimited: false, accessNotes: [] },
    { pid: 1290, ppid: 1, name: 'nginx', state: 'S', executablePath: '/usr/sbin/nginx', commandLine: 'nginx: master process /usr/sbin/nginx -g daemon on;', redactedArgumentsCount: 0, user: 'www-data', uid: 33, cpuPercent: 1.4, memoryRssBytes: 180 * 1024 ** 2, memoryPercent: 1.1, startTimeIso: '2026-11-12T08:00:05Z', threads: 4, systemdUnit: 'nginx.service (Zabbix UI)', cgroupPath: '/system.slice/nginx.service', hostName: 'ZBX01-UBUNTU24', childPids: [], socketInodes: ['50443'], accessLimited: false, accessNotes: [] },
    { pid: 940, ppid: 1, name: 'haproxy', state: 'R', executablePath: '/usr/sbin/haproxy', commandLine: '/usr/sbin/haproxy -Ws -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid', redactedArgumentsCount: 0, user: 'haproxy', uid: 109, cpuPercent: 5.2, memoryRssBytes: 310 * 1024 ** 2, memoryPercent: 3.9, startTimeIso: '2026-10-30T03:15:00Z', threads: 8, systemdUnit: 'haproxy.service', cgroupPath: '/system.slice/haproxy.service', hostName: 'LNX-GW01', childPids: [], socketInodes: ['60443'], accessLimited: false, accessNotes: [] },
    { pid: 890, ppid: 1, name: 'nginx', state: 'S', executablePath: '/usr/sbin/nginx', commandLine: 'nginx: master process /usr/sbin/nginx', redactedArgumentsCount: 0, user: 'www-data', uid: 33, cpuPercent: 2.3, memoryRssBytes: 220 * 1024 ** 2, memoryPercent: 2.8, startTimeIso: '2026-12-01T11:00:00Z', threads: 4, systemdUnit: 'nginx.service (Edge Proxy)', cgroupPath: '/system.slice/nginx.service', hostName: 'LNX-WEB01', childPids: [], socketInodes: [], accessLimited: false, accessNotes: [] },
    { pid: 1340, ppid: 1, name: 'node', state: 'S', executablePath: '/usr/bin/node', commandLine: '/usr/bin/node /opt/portal/server.js --db-url=[REDACTED]', redactedArgumentsCount: 1, user: 'portal', uid: 1000, cpuPercent: 4.9, memoryRssBytes: 540 * 1024 ** 2, memoryPercent: 6.7, startTimeIso: '2026-12-22T09:40:00Z', threads: 11, systemdUnit: 'node-portal.service', cgroupPath: '/system.slice/node-portal.service', hostName: 'LNX-WEB01', childPids: [], socketInodes: ['73000'], accessLimited: false, accessNotes: [] },
    { pid: 1050, ppid: 1, name: 'postgres', state: 'R', executablePath: '/usr/lib/postgresql/16/bin/postgres', commandLine: '/usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main', redactedArgumentsCount: 0, user: 'postgres', uid: 108, cpuPercent: 16.4, memoryRssBytes: 7.4 * 1024 ** 3, memoryPercent: 46.2, startTimeIso: '2026-10-16T04:14:00Z', threads: 22, systemdUnit: 'postgresql@16.service', cgroupPath: '/system.slice/postgresql@16.service', hostName: 'LNX-DB01', childPids: [1062], socketInodes: ['85432'], accessLimited: false, accessNotes: [] },
    { pid: 1185, ppid: 1, name: 'redis-server', state: 'S', executablePath: '/usr/bin/redis-server', commandLine: '/usr/bin/redis-server 127.0.0.1:6379 --requirepass [REDACTED]', redactedArgumentsCount: 1, user: 'redis', uid: 112, cpuPercent: 1.9, memoryRssBytes: 640 * 1024 ** 2, memoryPercent: 4.0, startTimeIso: '2026-10-16T04:14:04Z', threads: 5, systemdUnit: 'redis-server.service', cgroupPath: '/system.slice/redis-server.service', hostName: 'LNX-DB01', childPids: [], socketInodes: ['86379'], accessLimited: false, accessNotes: [] },
  ];

  // Interfaces inventory
  const interfaces: NetworkInterfaceInfo[] = [
    { name: 'vmnic0 (10GbE)', operState: 'UP', macAddress: 'b4:96:91:aa:10:01', mtu: 1500, interfaceType: 'ethernet', hostName: 'esxi-dc1-01', flags: ['UP', 'LOWER_UP'], addresses: [{ family: 'IPv4', address: '10.10.1.10', prefixLen: 24, scope: 'mgmt' }] },
    { name: 'vmnic2 (25GbE)', operState: 'UP', macAddress: 'b4:96:91:aa:20:03', mtu: 9000, interfaceType: 'ethernet', hostName: 'esxi-dc1-01', flags: ['UP', 'LOWER_UP', 'JUMBO'], addresses: [{ family: 'IPv4', address: '10.10.30.10', prefixLen: 24, scope: 'storage' }] },
    ...hypervisor.vms.map((vm): NetworkInterfaceInfo => ({
      name: `${vm.name}:vnic0`,
      operState: 'UP',
      macAddress: `00:50:56:a1:${vm.vlanId.toString(16).padStart(2, '0')}:${vm.ipAddress.split('.').pop()?.padStart(2, '0')}`,
      mtu: vm.vlanId === 40 ? 9000 : 1500,
      interfaceType: 'vmxnet3',
      hostName: vm.name,
      flags: ['UP', `VLAN_${vm.vlanId}`],
      addresses: [{ family: 'IPv4', address: vm.ipAddress, prefixLen: 24, scope: vm.portGroup }],
    })),
  ];

  // Cross-VM Connections inventory
  const connections: ConnectionInfo[] = [
    { id: 'esxi-conn:1', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.20.10', localPort: 48210, remoteAddress: '10.10.20.20', remotePort: 443, inode: '9001', uid: 109, localPid: 940, localProcessName: 'haproxy', remotePid: 890, remoteProcessName: 'nginx', localHost: 'LNX-GW01', remoteHost: 'LNX-WEB01', purpose: 'Edge TLS → Web Proxy', evidence: 'OBSERVED', evidenceSource: 'haproxy.cfg + conntrack (reference)' },
    { id: 'esxi-conn:2', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.20.20', localPort: 51104, remoteAddress: '10.10.10.30', remotePort: 8443, inode: '9002', uid: 33, localPid: 890, localProcessName: 'nginx', remotePid: 1884, remoteProcessName: 'w3wp.exe', localHost: 'LNX-WEB01', remoteHost: 'APP01-WIN2019', purpose: 'Web Proxy → ERP .NET API', evidence: 'OBSERVED', evidenceSource: 'nginx upstream + socket table (reference)' },
    { id: 'esxi-conn:3', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.10.30', localPort: 53422, remoteAddress: '10.10.40.20', remotePort: 1433, inode: '9003', uid: 0, localPid: 1884, localProcessName: 'w3wp.exe', remotePid: 2480, remoteProcessName: 'sqlservr.exe', localHost: 'APP01-WIN2019', remoteHost: 'SQL01-WIN2022', purpose: 'ERP App → SQL Server DB', evidence: 'OBSERVED', evidenceSource: 'Windows socket table (reference)' },
    { id: 'esxi-conn:4', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.10.50', localPort: 41208, remoteAddress: '10.10.40.30', remotePort: 5432, inode: '9004', uid: 105, localPid: 1120, localProcessName: 'zabbix_server', remotePid: 1050, remoteProcessName: 'postgres', localHost: 'ZBX01-UBUNTU24', remoteHost: 'LNX-DB01', purpose: 'Zabbix Server → PostgreSQL 16', evidence: 'OBSERVED', evidenceSource: 'pg_stat_activity (reference)' },
    { id: 'esxi-conn:5', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.20.20', localPort: 42914, remoteAddress: '10.10.40.30', remotePort: 5432, inode: '9005', uid: 1000, localPid: 1340, localProcessName: 'node', remotePid: 1050, remoteProcessName: 'postgres', localHost: 'LNX-WEB01', remoteHost: 'LNX-DB01', purpose: 'Portal API → PostgreSQL 16', evidence: 'OBSERVED', evidenceSource: 'pg_stat_activity (reference)' },
    { id: 'esxi-conn:6', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.10.50', localPort: 56200, remoteAddress: '10.10.1.10', remotePort: 443, inode: '9006', uid: 105, localPid: 1120, localProcessName: 'zabbix_server', remotePid: null, remoteProcessName: 'vpxa/hostd', localHost: 'ZBX01-UBUNTU24', remoteHost: 'esxi-dc1-01', purpose: 'Zabbix VMware Collector → ESXi SDK', evidence: 'OBSERVED', evidenceSource: 'Zabbix VMware collector (reference)' },
    { id: 'esxi-conn:7', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.10.30', localPort: 59011, remoteAddress: '10.10.10.10', remotePort: 88, inode: '9007', uid: 0, localPid: 1884, localProcessName: 'w3wp.exe', remotePid: 712, remoteProcessName: 'lsass.exe', localHost: 'APP01-WIN2019', remoteHost: 'DC01-WIN2022', purpose: 'ERP Kerberos Auth → AD DC01', evidence: 'OBSERVED', evidenceSource: 'Windows Security Event 4769 (reference)' },
    { id: 'esxi-conn:8', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'established', localAddress: '10.10.10.40', localPort: 60120, remoteAddress: '10.10.40.20', remotePort: 1433, inode: '9008', uid: 0, localPid: 4012, localProcessName: 'Veeam.Backup.Service.exe', remotePid: 2480, remoteProcessName: 'sqlservr.exe', localHost: 'BACKUP01-WIN2022', remoteHost: 'SQL01-WIN2022', purpose: 'Veeam Hourly SQL Log Backup', evidence: 'OBSERVED', evidenceSource: 'Veeam job session log (reference)' },
    { id: 'esxi-conn:9', protocol: 'TCP', ipVersion: 'IPv4', state: 'ESTABLISHED', kind: 'loopback', localAddress: '127.0.0.1', localPort: 52110, remoteAddress: '127.0.0.1', remotePort: 6379, inode: '9009', uid: 108, localPid: 1050, localProcessName: 'postgres', remotePid: 1185, remoteProcessName: 'redis-server', localHost: 'LNX-DB01', remoteHost: 'LNX-DB01', purpose: 'Local Session Cache Check', evidence: 'INFERRED', evidenceSource: 'Local loopback socket (reference)' },
  ];

  const observedEdges = edges.filter((e) => e.evidence === 'OBSERVED').length;
  const inferredEdges = edges.filter((e) => e.evidence === 'INFERRED').length;
  const unknownEdges = edges.filter((e) => e.evidence === 'UNKNOWN').length;

  const graph = {
    nodes,
    edges,
    generatedAt: timestamp,
    stats: {
      nodeCount: nodes.length,
      edgeCount: edges.length,
      observedEdges,
      inferredEdges,
      unknownEdges,
    },
  };

  const singlePointsOfFailure = computeSinglePointsOfFailure(graph);

  const system: SystemInfo = {
    hostname: hypervisor.hostname,
    osName: `${hypervisor.product} ${hypervisor.version} (Build ${hypervisor.build})`,
    kernel: `VMkernel 8.0.2 #${hypervisor.build}`,
    architecture: 'x86_64',
    uptimeSeconds: hypervisor.uptimeSeconds,
    loadAverage: [1.42, 1.38, 1.29],
    memoryTotalBytes: hypervisor.memoryTotalGb * 1024 ** 3,
    memoryAvailableBytes: (hypervisor.memoryTotalGb - hypervisor.memoryAllocatedGb) * 1024 ** 3,
    memoryUsedBytes: hypervisor.memoryAllocatedGb * 1024 ** 3,
    cpuCount: hypervisor.physicalCores,
    currentUser: 'readonly-audit',
    currentUid: 1000,
    isPrivileged: false,
    systemdAvailable: true,
    systemdReason: 'Linux guest VMs report active systemd units; Windows VMs report SCM services.',
    bindHost: process.env.BIND_HOST ?? '0.0.0.0',
    port: Number.parseInt(process.env.PORT ?? '3000', 10),
    collectedAt: timestamp,
  };

  const errors: DiscoveryError[] = [];
  const warnings: string[] = [
    'Viewing the ESXi Virtualized Datacenter Reference Lab (simulated model). Switch to "Live Host (/proc)" in the toolbar to inspect this real Linux container.',
    'BACKUP01-WIN2022 has no self-backup job configured. Consider exporting Veeam configuration backups to off-site storage.',
    'Wildcard listeners on LNX-GW01 (0.0.0.0:443 and UDP :51820) require upstream firewall/NAT verification.',
  ];

  const windowsVmCount = hypervisor.vms.filter((v) => v.osFamily === 'windows').length;
  const linuxVmCount = hypervisor.vms.filter((v) => v.osFamily === 'linux').length;

  return {
    discoveryId: crypto.randomUUID(),
    sourceMode: 'esxi',
    sourceLabel: 'ESXi Lab (Reference Model)',
    isSimulated: true,
    timestamp,
    durationMs: 12,
    system,
    hypervisor,
    singlePointsOfFailure,
    summary: {
      totalProcesses: processes.length,
      runningServices: services.filter((s) => s.activeState === 'active').length,
      systemdAvailable: true,
      listeningTcpPorts: ports.filter((p) => p.protocol === 'TCP').length,
      listeningUdpPorts: ports.filter((p) => p.protocol === 'UDP').length,
      networkInterfaces: interfaces.length,
      establishedConnections: connections.filter((c) => c.state === 'ESTABLISHED').length,
      unmanagedProcesses: 0,
      unattributedPorts: 0,
      discoveryErrors: 0,
      permissionWarnings: 0,
      vmCount: hypervisor.vms.length,
      windowsVmCount,
      linuxVmCount,
      monitoredByZabbixCount: hypervisor.vms.filter((v) => v.monitoredByZabbix).length,
      backupProtectedCount: hypervisor.vms.filter((v) => v.backupProtected).length,
    },
    processes,
    services,
    ports,
    interfaces,
    connections,
    graph,
    errors,
    warnings,
  };
}
