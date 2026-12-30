export type EvidenceLevel = 'OBSERVED' | 'INFERRED' | 'UNKNOWN';

export type NodeType =
  | 'hypervisor'
  | 'server'
  | 'vm'
  | 'datastore'
  | 'switch'
  | 'interface'
  | 'ip'
  | 'port'
  | 'process'
  | 'service';

export type EdgeType =
  | 'VIRTUALIZES'
  | 'STORES_ON'
  | 'CONNECTED_TO_NET'
  | 'MONITORS'
  | 'AUTHENTICATES_WITH'
  | 'BACKS_UP'
  | 'PROXIES_TO'
  | 'QUERIES_DB'
  | 'HOSTS'
  | 'OWNS'
  | 'BINDS'
  | 'RUNS_AS'
  | 'PARENT_OF'
  | 'CONNECTS_TO'
  | 'BELONGS_TO';

export type BindScope =
  | 'loopback_v4'
  | 'loopback_v6'
  | 'wildcard_v4'
  | 'wildcard_v6'
  | 'interface_v4'
  | 'interface_v6'
  | 'ipv4_mapped_v6';

export type ConnectionKind =
  | 'listening'
  | 'loopback'
  | 'outbound'
  | 'established'
  | 'other';

export type DataSourceMode = 'live' | 'esxi';

export type OsFamily = 'windows' | 'linux' | 'esxi' | 'appliance';

export interface DiscoveryError {
  module: string;
  code: string;
  message: string;
  target?: string;
  timestamp: string;
}

export interface SystemInfo {
  hostname: string;
  osName: string;
  kernel: string;
  architecture: string;
  uptimeSeconds: number;
  loadAverage: [number, number, number];
  memoryTotalBytes: number;
  memoryAvailableBytes: number;
  memoryUsedBytes: number;
  cpuCount: number;
  currentUser: string;
  currentUid: number;
  isPrivileged: boolean;
  systemdAvailable: boolean;
  systemdReason: string;
  bindHost: string;
  port: number;
  collectedAt: string;
}

export interface VirtualMachineInfo {
  id: string;
  name: string;
  displayRole: string;
  osFamily: OsFamily;
  osName: string;
  powerState: 'poweredOn' | 'poweredOff' | 'suspended';
  vcpu: number;
  memoryGb: number;
  diskGb: number;
  datastore: string;
  portGroup: string;
  vlanId: number;
  ipAddress: string;
  guestTools: 'running' | 'notInstalled' | 'outdated';
  monitoredByZabbix: boolean;
  backupProtected: boolean;
  backupJobName: string | null;
  criticality: 'critical' | 'high' | 'medium' | 'low';
  notes: string;
}

export interface DatastoreInfo {
  id: string;
  name: string;
  type: 'VMFS-6' | 'iSCSI' | 'NFS';
  capacityGb: number;
  usedGb: number;
  freeGb: number;
  vmCount: number;
  tier: string;
}

export interface VirtualSwitchInfo {
  id: string;
  name: string;
  uplinks: string[];
  mtu: number;
  portGroups: Array<{
    name: string;
    vlanId: number;
    subnet: string;
    purpose: string;
  }>;
}

export interface HypervisorInfo {
  id: string;
  hostname: string;
  product: string;
  version: string;
  build: string;
  hardwareModel: string;
  cpuModel: string;
  physicalCores: number;
  logicalThreads: number;
  allocatedVcpu: number;
  memoryTotalGb: number;
  memoryAllocatedGb: number;
  managementIp: string;
  clusterName: string;
  datacenter: string;
  uptimeSeconds: number;
  physicalNics: Array<{
    name: string;
    speedMbps: number;
    state: 'UP' | 'DOWN';
    vswitch: string;
  }>;
  datastores: DatastoreInfo[];
  vswitches: VirtualSwitchInfo[];
  vms: VirtualMachineInfo[];
}

export interface ProcessInfo {
  pid: number;
  ppid: number;
  name: string;
  state: string;
  executablePath: string | null;
  commandLine: string;
  redactedArgumentsCount: number;
  user: string;
  uid: number;
  cpuPercent: number | null;
  memoryRssBytes: number;
  memoryPercent: number;
  startTimeIso: string | null;
  threads: number;
  systemdUnit: string | null;
  cgroupPath: string | null;
  hostName?: string;
  childPids: number[];
  socketInodes: string[];
  accessLimited: boolean;
  accessNotes: string[];
}

export interface ServiceInfo {
  unitName: string;
  description: string;
  loadState: string;
  activeState: string;
  subState: string;
  mainPid: number | null;
  unitType: string;
  fragmentPath: string | null;
  hostName?: string;
  osFamily?: OsFamily;
  relatedPids: number[];
  evidence: EvidenceLevel;
  evidenceSource: string;
}

export interface PortInfo {
  id: string;
  protocol: 'TCP' | 'UDP';
  ipVersion: 'IPv4' | 'IPv6';
  localAddress: string;
  localPort: number;
  bindScope: BindScope;
  bindLabel: string;
  exposureNote: string;
  inode: string;
  uid: number;
  owningPid: number | null;
  processName: string | null;
  systemdUnit: string | null;
  hostName?: string;
  serviceLabel?: string;
  evidence: EvidenceLevel;
  evidenceSource: string;
}

export interface InterfaceAddress {
  family: 'IPv4' | 'IPv6';
  address: string;
  prefixLen: number;
  scope: string;
}

export interface NetworkInterfaceInfo {
  name: string;
  operState: string;
  macAddress: string | null;
  mtu: number | null;
  interfaceType: string;
  hostName?: string;
  flags: string[];
  addresses: InterfaceAddress[];
}

export interface ConnectionInfo {
  id: string;
  protocol: 'TCP' | 'UDP';
  ipVersion: 'IPv4' | 'IPv6';
  state: string;
  kind: ConnectionKind;
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number;
  inode: string;
  uid: number;
  localPid: number | null;
  localProcessName: string | null;
  remotePid: number | null;
  remoteProcessName: string | null;
  localHost?: string;
  remoteHost?: string;
  purpose?: string;
  evidence: EvidenceLevel;
  evidenceSource: string;
}

export interface GraphNodeData {
  id: string;
  type: NodeType;
  label: string;
  subtitle: string;
  status?: string;
  meta: Record<string, string | number | boolean | null | string[]>;
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
  type: EdgeType;
  evidence: EvidenceLevel;
  evidenceSource: string;
  confidence: number;
  description: string;
  protocol?: string;
  port?: number;
  criticality?: 'critical' | 'high' | 'medium' | 'low';
  timestamp: string;
}

export interface DependencyGraph {
  nodes: GraphNodeData[];
  edges: GraphEdgeData[];
  generatedAt: string;
  stats: {
    nodeCount: number;
    edgeCount: number;
    observedEdges: number;
    inferredEdges: number;
    unknownEdges: number;
  };
}

export interface DiscoverySummary {
  totalProcesses: number;
  runningServices: number;
  systemdAvailable: boolean;
  listeningTcpPorts: number;
  listeningUdpPorts: number;
  networkInterfaces: number;
  establishedConnections: number;
  unmanagedProcesses: number;
  unattributedPorts: number;
  discoveryErrors: number;
  permissionWarnings: number;
  vmCount?: number;
  windowsVmCount?: number;
  linuxVmCount?: number;
  monitoredByZabbixCount?: number;
  backupProtectedCount?: number;
}

export interface SinglePointOfFailure {
  nodeId: string;
  label: string;
  nodeType: NodeType;
  dependentCount: number;
  riskLevel: 'critical' | 'high' | 'medium';
  reason: string;
}

export interface DiscoveryResult {
  discoveryId: string;
  sourceMode: DataSourceMode;
  sourceLabel: string;
  isSimulated: boolean;
  timestamp: string;
  durationMs: number;
  system: SystemInfo;
  hypervisor?: HypervisorInfo;
  singlePointsOfFailure?: SinglePointOfFailure[];
  summary: DiscoverySummary;
  processes: ProcessInfo[];
  services: ServiceInfo[];
  ports: PortInfo[];
  interfaces: NetworkInterfaceInfo[];
  connections: ConnectionInfo[];
  graph: DependencyGraph;
  errors: DiscoveryError[];
  warnings: string[];
}

export interface ImpactReport {
  nodeId: string;
  downstreamNodes: Array<{
    node: GraphNodeData;
    relationship: EdgeType;
    evidence: EvidenceLevel;
    depth: number;
  }>;
  upstreamNodes: Array<{
    node: GraphNodeData;
    relationship: EdgeType;
    evidence: EvidenceLevel;
  }>;
  summary: string;
}

export interface SnapshotMetadata {
  id: string;
  label: string;
  notes: string;
  createdAt: string;
  hostname: string;
  processCount: number;
  serviceCount: number;
  portCount: number;
  interfaceCount: number;
  edgeCount: number;
  storageEngine: 'sqlite' | 'json';
}

export interface SnapshotDiff {
  baseSnapshot: SnapshotMetadata;
  targetSnapshot: SnapshotMetadata;
  comparedAt: string;
  addedProcesses: Array<{ pid: number; ppid: number; name: string; user: string; systemdUnit: string | null; commandLine: string }>;
  stoppedProcesses: Array<{ pid: number; ppid: number; name: string; user: string; systemdUnit: string | null; commandLine: string }>;
  addedPorts: Array<{ id: string; protocol: 'TCP' | 'UDP'; ipVersion: 'IPv4' | 'IPv6'; localAddress: string; localPort: number; bindScope: BindScope; owningPid: number | null; processName: string | null }>;
  removedPorts: Array<{ id: string; protocol: 'TCP' | 'UDP'; ipVersion: 'IPv4' | 'IPv6'; localAddress: string; localPort: number; bindScope: BindScope; owningPid: number | null; processName: string | null }>;
  serviceStateChanges: Array<{ unitName: string; previousState: string; currentState: string; previousSubState: string; currentSubState: string }>;
  addedInterfaces: Array<{ name: string; operState: string; addresses: InterfaceAddress[] }>;
  removedInterfaces: Array<{ name: string; operState: string; addresses: InterfaceAddress[] }>;
  addedEdges: Array<{ id: string; source: string; target: string; type: EdgeType; evidence: EvidenceLevel }>;
  removedEdges: Array<{ id: string; source: string; target: string; type: EdgeType; evidence: EvidenceLevel }>;
  summary: {
    totalChanges: number;
    hasChanges: boolean;
  };
}

export type TopologyPreset =
  | 'all'
  | 'esxi'
  | 'windows_ad_sql'
  | 'zabbix'
  | 'linux_proxy';

export interface GraphFilters {
  search: string;
  nodeTypes: NodeType[];
  protocol: 'ALL' | 'TCP' | 'UDP';
  evidence: 'ALL' | EvidenceLevel;
  serviceState: 'ALL' | 'active' | 'failed' | 'unmanaged';
  osFilter: 'ALL' | 'windows' | 'linux' | 'esxi';
  preset: TopologyPreset;
  showDetailNodes: boolean;
  collapsedGroups: NodeType[];
}

export type AppView =
  | 'topology'
  | 'infrastructure'
  | 'dependencies'
  | 'processes'
  | 'ports'
  | 'services'
  | 'network'
  | 'snapshots'
  | 'security';
