import type {
  ConnectionInfo,
  DependencyGraph,
  GraphEdgeData,
  GraphNodeData,
  NetworkInterfaceInfo,
  PortInfo,
  ProcessInfo,
  ServiceInfo,
  SystemInfo,
} from '../types';

export interface BuildGraphInput {
  system: SystemInfo;
  interfaces: NetworkInterfaceInfo[];
  processes: ProcessInfo[];
  services: ServiceInfo[];
  ports: PortInfo[];
  connections: ConnectionInfo[];
  timestamp: string;
}

function addEdge(
  edges: GraphEdgeData[],
  edgeSet: Set<string>,
  edge: Omit<GraphEdgeData, 'id'>
): void {
  const id = `edge:${edge.type}:${edge.source}->${edge.target}`;
  if (edgeSet.has(id)) return;
  edgeSet.add(id);
  edges.push({ id, ...edge });
}

/**
 * Constructs an evidence-based infrastructure dependency graph from observed OS data.
 * Never fabricates application dependencies based on port numbers alone.
 */
export function buildDependencyGraph(input: BuildGraphInput): DependencyGraph {
  const { system, interfaces, processes, services, ports, connections, timestamp } = input;
  const nodes: GraphNodeData[] = [];
  const nodeIds = new Set<string>();
  const edges: GraphEdgeData[] = [];
  const edgeSet = new Set<string>();

  const addNode = (node: GraphNodeData) => {
    if (nodeIds.has(node.id)) return;
    nodeIds.add(node.id);
    nodes.push(node);
  };

  // 1. Server root node
  const serverId = `server:${system.hostname}`;
  addNode({
    id: serverId,
    type: 'server',
    label: system.hostname,
    subtitle: `${system.osName} · ${system.architecture}`,
    status: system.systemdAvailable ? 'systemd' : 'no-systemd',
    meta: {
      hostname: system.hostname,
      osName: system.osName,
      kernel: system.kernel,
      architecture: system.architecture,
      cpuCount: system.cpuCount,
      uptimeSeconds: system.uptimeSeconds,
      memoryTotalBytes: system.memoryTotalBytes,
      memoryUsedBytes: system.memoryUsedBytes,
      currentUser: system.currentUser,
      isPrivileged: system.isPrivileged,
      systemdAvailable: system.systemdAvailable,
    },
  });

  // 2. Network Interfaces & IP Addresses
  const ipToNodeId = new Map<string, string>();
  const wildcardIpNodeIds = new Map<'IPv4' | 'IPv6', string>();

  for (const iface of interfaces) {
    const ifaceId = `iface:${iface.name}`;
    addNode({
      id: ifaceId,
      type: 'interface',
      label: iface.name,
      subtitle: `${iface.interfaceType} · ${iface.operState}`,
      status: iface.operState,
      meta: {
        name: iface.name,
        operState: iface.operState,
        macAddress: iface.macAddress,
        mtu: iface.mtu,
        interfaceType: iface.interfaceType,
        flags: iface.flags,
        addressCount: iface.addresses.length,
      },
    });

    addEdge(edges, edgeSet, {
      source: serverId,
      target: ifaceId,
      type: 'HOSTS',
      evidence: 'OBSERVED',
      evidenceSource: 'ip -j addr / os.networkInterfaces()',
      confidence: 1.0,
      description: `Host ${system.hostname} owns network interface ${iface.name}.`,
      timestamp,
    });

    for (const addr of iface.addresses) {
      const ipId = `ip:${addr.address}`;
      ipToNodeId.set(addr.address, ipId);
      addNode({
        id: ipId,
        type: 'ip',
        label: addr.address,
        subtitle: `${addr.family}/${addr.prefixLen} · ${addr.scope}`,
        status: addr.scope,
        meta: {
          address: addr.address,
          family: addr.family,
          prefixLen: addr.prefixLen,
          scope: addr.scope,
          interface: iface.name,
        },
      });

      addEdge(edges, edgeSet, {
        source: ifaceId,
        target: ipId,
        type: 'BINDS',
        evidence: 'OBSERVED',
        evidenceSource: `ip -j addr (${iface.name})`,
        confidence: 1.0,
        description: `Interface ${iface.name} is assigned address ${addr.address}/${addr.prefixLen}.`,
        timestamp,
      });
    }
  }

  // 3. Systemd Services (when available)
  const serviceNodeByUnit = new Map<string, string>();
  for (const svc of services) {
    // Include active/failed/reloading services and services with discovered PIDs
    if (svc.activeState !== 'active' && svc.activeState !== 'failed' && svc.relatedPids.length === 0) {
      continue;
    }
    const svcId = `service:${svc.unitName}`;
    serviceNodeByUnit.set(svc.unitName, svcId);
    addNode({
      id: svcId,
      type: 'service',
      label: svc.unitName,
      subtitle: `${svc.activeState} (${svc.subState})`,
      status: svc.activeState,
      meta: {
        unitName: svc.unitName,
        description: svc.description,
        loadState: svc.loadState,
        activeState: svc.activeState,
        subState: svc.subState,
        mainPid: svc.mainPid,
        unitType: svc.unitType,
        fragmentPath: svc.fragmentPath,
        relatedPidCount: svc.relatedPids.length,
      },
    });

    addEdge(edges, edgeSet, {
      source: serverId,
      target: svcId,
      type: 'HOSTS',
      evidence: svc.evidence,
      evidenceSource: svc.evidenceSource,
      confidence: 1.0,
      description: `Systemd manages unit ${svc.unitName} on ${system.hostname}.`,
      timestamp,
    });
  }

  // 4. Processes
  const processByPid = new Map<number, ProcessInfo>();
  for (const proc of processes) {
    processByPid.set(proc.pid, proc);
  }

  for (const proc of processes) {
    const procId = `proc:${proc.pid}`;
    const managedLabel = proc.systemdUnit ? proc.systemdUnit : 'Unmanaged process';
    addNode({
      id: procId,
      type: 'process',
      label: `${proc.name}`,
      subtitle: `PID ${proc.pid} · ${proc.user}`,
      status: proc.systemdUnit ? 'managed' : proc.accessLimited ? 'restricted' : 'unmanaged',
      meta: {
        pid: proc.pid,
        ppid: proc.ppid,
        name: proc.name,
        user: proc.user,
        uid: proc.uid,
        state: proc.state,
        executablePath: proc.executablePath,
        commandLine: proc.commandLine,
        redactedArgumentsCount: proc.redactedArgumentsCount,
        memoryRssBytes: proc.memoryRssBytes,
        memoryPercent: proc.memoryPercent,
        cpuPercent: proc.cpuPercent,
        threads: proc.threads,
        startTimeIso: proc.startTimeIso,
        systemdUnit: proc.systemdUnit,
        managedLabel,
        accessLimited: proc.accessLimited,
        accessNotes: proc.accessNotes,
        socketCount: proc.socketInodes.length,
      },
    });

    // Link process to systemd unit if observed in cgroup or MainPID
    const svcId = proc.systemdUnit ? serviceNodeByUnit.get(proc.systemdUnit) : undefined;
    if (svcId) {
      addEdge(edges, edgeSet, {
        source: procId,
        target: svcId,
        type: 'RUNS_AS',
        evidence: 'OBSERVED',
        evidenceSource: `/proc/${proc.pid}/cgroup (${proc.systemdUnit})`,
        confidence: 0.98,
        description: `Process ${proc.name} (PID ${proc.pid}) runs inside systemd unit ${proc.systemdUnit}.`,
        timestamp,
      });
    }

    // Link parent-child relationship if parent is present
    const parent = processByPid.get(proc.ppid);
    if (parent && parent.pid !== proc.pid) {
      addEdge(edges, edgeSet, {
        source: `proc:${parent.pid}`,
        target: procId,
        type: 'PARENT_OF',
        evidence: 'OBSERVED',
        evidenceSource: `/proc/${proc.pid}/stat PPID=${proc.ppid}`,
        confidence: 1.0,
        description: `${parent.name} (PID ${parent.pid}) is the parent process of ${proc.name} (PID ${proc.pid}).`,
        timestamp,
      });
    } else if (!svcId) {
      // Root-level unmanaged process connects directly to server host
      addEdge(edges, edgeSet, {
        source: serverId,
        target: procId,
        type: 'HOSTS',
        evidence: 'OBSERVED',
        evidenceSource: `/proc/${proc.pid}/stat`,
        confidence: 1.0,
        description: `${system.hostname} hosts root/unmanaged process ${proc.name} (PID ${proc.pid}).`,
        timestamp,
      });
    }
  }

  // Link systemd service MainPID explicitly if not already linked via cgroup
  for (const svc of services) {
    const svcId = serviceNodeByUnit.get(svc.unitName);
    if (!svcId) continue;
    for (const pid of svc.relatedPids) {
      const proc = processByPid.get(pid);
      if (!proc) continue;
      if (svc.mainPid === pid) {
        addEdge(edges, edgeSet, {
          source: `proc:${pid}`,
          target: svcId,
          type: 'BELONGS_TO',
          evidence: 'OBSERVED',
          evidenceSource: `systemctl show ${svc.unitName} MainPID=${pid}`,
          confidence: 1.0,
          description: `Process ${proc.name} (PID ${pid}) is the MainPID of ${svc.unitName}.`,
          timestamp,
        });
      } else {
        addEdge(edges, edgeSet, {
          source: `proc:${pid}`,
          target: svcId,
          type: 'BELONGS_TO',
          evidence: 'INFERRED',
          evidenceSource: `cgroup hierarchy matched ${svc.unitName}`,
          confidence: 0.85,
          description: `Process ${proc.name} (PID ${pid}) appears grouped under ${svc.unitName}.`,
          timestamp,
        });
      }
    }
  }

  // 5. Listening Ports
  for (const port of ports) {
    addNode({
      id: port.id,
      type: 'port',
      label: `${port.protocol} :${port.localPort}`,
      subtitle: `${port.localAddress} · ${port.bindScope.replace('_', ' ')}`,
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
      },
    });

    // Link owning process -> port (OBSERVED), or server -> port (UNKNOWN ownership)
    if (port.owningPid !== null && processByPid.has(port.owningPid)) {
      addEdge(edges, edgeSet, {
        source: `proc:${port.owningPid}`,
        target: port.id,
        type: 'OWNS',
        evidence: 'OBSERVED',
        evidenceSource: port.evidenceSource,
        confidence: 1.0,
        description: `Process ${port.processName} (PID ${port.owningPid}) owns listening socket ${port.protocol} ${port.localAddress}:${port.localPort}.`,
        timestamp,
      });
    } else {
      addEdge(edges, edgeSet, {
        source: serverId,
        target: port.id,
        type: 'OWNS',
        evidence: 'UNKNOWN',
        evidenceSource: port.evidenceSource,
        confidence: 0.25,
        description: `Listening socket ${port.protocol} ${port.localAddress}:${port.localPort} exists on the host, but owning PID could not be read under current permissions.`,
        timestamp,
      });
    }

    // Link port -> bound IP address (or wildcard pseudo-node for 0.0.0.0 / ::)
    const cleanAddr = port.localAddress.replace(/^::ffff:/i, '');
    const exactIpNodeId = ipToNodeId.get(port.localAddress) ?? ipToNodeId.get(cleanAddr);

    if (exactIpNodeId) {
      addEdge(edges, edgeSet, {
        source: port.id,
        target: exactIpNodeId,
        type: 'BINDS',
        evidence: 'OBSERVED',
        evidenceSource: `/proc/net/${port.protocol.toLowerCase()}${port.ipVersion === 'IPv6' ? '6' : ''}`,
        confidence: 1.0,
        description: `Socket binds directly to local address ${port.localAddress}.`,
        timestamp,
      });
    } else if (port.localAddress === '0.0.0.0' || port.localAddress === '::') {
      let wildcardId = wildcardIpNodeIds.get(port.ipVersion);
      if (!wildcardId) {
        wildcardId = `ip:wildcard:${port.ipVersion.toLowerCase()}`;
        wildcardIpNodeIds.set(port.ipVersion, wildcardId);
        addNode({
          id: wildcardId,
          type: 'ip',
          label: port.localAddress,
          subtitle: `Wildcard ${port.ipVersion} (all interfaces)`,
          status: 'wildcard',
          meta: {
            address: port.localAddress,
            family: port.ipVersion,
            scope: 'wildcard',
            exposureNote: port.exposureNote,
          },
        });
        // Wildcard logically spans all host interfaces carrying that family
        for (const iface of interfaces) {
          const hasFamily =
            iface.addresses.some((a) => a.family === port.ipVersion) ||
            (port.ipVersion === 'IPv6' && iface.addresses.some((a) => a.family === 'IPv4'));
          if (hasFamily) {
            addEdge(edges, edgeSet, {
              source: `iface:${iface.name}`,
              target: wildcardId,
              type: 'BINDS',
              evidence: 'INFERRED',
              evidenceSource: `Wildcard listener ${port.localAddress} spans active ${port.ipVersion} interfaces`,
              confidence: 0.72,
              description: `Wildcard bind ${port.localAddress} accepts connections arriving on ${iface.name} unless restricted by firewall rules.`,
              timestamp,
            });
          }
        }
      }
      addEdge(edges, edgeSet, {
        source: port.id,
        target: wildcardId,
        type: 'BINDS',
        evidence: 'OBSERVED',
        evidenceSource: `/proc/net/${port.protocol.toLowerCase()}${port.ipVersion === 'IPv6' ? '6' : ''}`,
        confidence: 1.0,
        description: `Socket binds to wildcard address ${port.localAddress}.`,
        timestamp,
      });
    }
  }

  // 6. Process-to-Process CONNECTS_TO edges (ONLY when both PIDs are observed in actual socket tables)
  for (const conn of connections) {
    if (
      conn.localPid !== null &&
      conn.remotePid !== null &&
      conn.localPid !== conn.remotePid &&
      processByPid.has(conn.localPid) &&
      processByPid.has(conn.remotePid)
    ) {
      addEdge(edges, edgeSet, {
        source: `proc:${conn.localPid}`,
        target: `proc:${conn.remotePid}`,
        type: 'CONNECTS_TO',
        evidence: 'OBSERVED',
        evidenceSource: conn.evidenceSource,
        confidence: 0.95,
        description: `Active ${conn.protocol} ${conn.state} connection from ${conn.localProcessName} (PID ${conn.localPid}) to ${conn.remoteProcessName} (PID ${conn.remotePid}) on port ${conn.remotePort}.`,
        timestamp,
      });
    }
  }

  const observedEdges = edges.filter((e) => e.evidence === 'OBSERVED').length;
  const inferredEdges = edges.filter((e) => e.evidence === 'INFERRED').length;
  const unknownEdges = edges.filter((e) => e.evidence === 'UNKNOWN').length;

  return {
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
}
