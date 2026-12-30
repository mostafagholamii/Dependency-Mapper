import type { SnapshotDiff, SnapshotMetadata, SnapshotRecord } from '../types';

function toMetadata(rec: SnapshotRecord): SnapshotMetadata {
  return {
    id: rec.id,
    label: rec.label,
    notes: rec.notes,
    createdAt: rec.createdAt,
    hostname: rec.hostname,
    processCount: rec.processCount,
    serviceCount: rec.serviceCount,
    portCount: rec.portCount,
    interfaceCount: rec.interfaceCount,
    edgeCount: rec.edgeCount,
    storageEngine: rec.storageEngine,
  };
}

/**
 * Pure diff engine comparing two historical discovery snapshots.
 * Tracks processes, listening ports, systemd unit state transitions,
 * network interfaces, and observed/inferred relationships.
 */
export function compareSnapshots(
  base: SnapshotRecord,
  target: SnapshotRecord
): SnapshotDiff {
  const procKey = (p: SnapshotRecord['data']['processes'][number]) =>
    `${p.pid}:${p.name}`;
  const baseProcMap = new Map(base.data.processes.map((p) => [procKey(p), p]));
  const targetProcMap = new Map(target.data.processes.map((p) => [procKey(p), p]));

  const addedProcesses = target.data.processes.filter((p) => !baseProcMap.has(procKey(p)));
  const stoppedProcesses = base.data.processes.filter((p) => !targetProcMap.has(procKey(p)));

  const basePortMap = new Map(base.data.ports.map((p) => [p.id, p]));
  const targetPortMap = new Map(target.data.ports.map((p) => [p.id, p]));

  const addedPorts = target.data.ports.filter((p) => !basePortMap.has(p.id));
  const removedPorts = base.data.ports.filter((p) => !targetPortMap.has(p.id));

  const baseSvcMap = new Map(base.data.services.map((s) => [s.unitName, s]));
  const targetSvcMap = new Map(target.data.services.map((s) => [s.unitName, s]));
  const serviceStateChanges: SnapshotDiff['serviceStateChanges'] = [];

  for (const [unitName, curr] of targetSvcMap.entries()) {
    const prev = baseSvcMap.get(unitName);
    if (!prev) {
      serviceStateChanges.push({
        unitName,
        previousState: 'absent',
        currentState: curr.activeState,
        previousSubState: '-',
        currentSubState: curr.subState,
      });
    } else if (prev.activeState !== curr.activeState || prev.subState !== curr.subState) {
      serviceStateChanges.push({
        unitName,
        previousState: prev.activeState,
        currentState: curr.activeState,
        previousSubState: prev.subState,
        currentSubState: curr.subState,
      });
    }
  }

  for (const [unitName, prev] of baseSvcMap.entries()) {
    if (!targetSvcMap.has(unitName)) {
      serviceStateChanges.push({
        unitName,
        previousState: prev.activeState,
        currentState: 'removed',
        previousSubState: prev.subState,
        currentSubState: '-',
      });
    }
  }

  const baseIfaceMap = new Map(base.data.interfaces.map((i) => [i.name, i]));
  const targetIfaceMap = new Map(target.data.interfaces.map((i) => [i.name, i]));
  const addedInterfaces = target.data.interfaces.filter((i) => !baseIfaceMap.has(i.name));
  const removedInterfaces = base.data.interfaces.filter((i) => !targetIfaceMap.has(i.name));

  const baseEdgeMap = new Map(base.data.edges.map((e) => [e.id, e]));
  const targetEdgeMap = new Map(target.data.edges.map((e) => [e.id, e]));
  const addedEdges = target.data.edges.filter((e) => !baseEdgeMap.has(e.id));
  const removedEdges = base.data.edges.filter((e) => !targetEdgeMap.has(e.id));

  const totalChanges =
    addedProcesses.length +
    stoppedProcesses.length +
    addedPorts.length +
    removedPorts.length +
    serviceStateChanges.length +
    addedInterfaces.length +
    removedInterfaces.length +
    addedEdges.length +
    removedEdges.length;

  return {
    baseSnapshot: toMetadata(base),
    targetSnapshot: toMetadata(target),
    comparedAt: new Date().toISOString(),
    addedProcesses,
    stoppedProcesses,
    addedPorts,
    removedPorts,
    serviceStateChanges,
    addedInterfaces,
    removedInterfaces,
    addedEdges,
    removedEdges,
    summary: {
      totalChanges,
      hasChanges: totalChanges > 0,
    },
  };
}
