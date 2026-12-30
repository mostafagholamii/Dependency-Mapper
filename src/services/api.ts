import type {
  ConnectionInfo,
  DataSourceMode,
  DiscoveryError,
  DiscoveryResult,
  ImpactReport,
  NetworkInterfaceInfo,
  PortInfo,
  ProcessInfo,
  ServiceInfo,
  SnapshotDiff,
  SnapshotMetadata,
} from '../types/topology';

const API_BASE = '/api/v1';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) message = String(errBody.error.message);
    } catch {
      // Keep default status message
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export async function fetchFullDiscovery(source: DataSourceMode): Promise<DiscoveryResult> {
  const q = `?source=${encodeURIComponent(source)}`;
  const [graphRes, procRes, svcRes, portRes, ifaceRes, connRes] = await Promise.all([
    requestJson<Pick<DiscoveryResult, 'discoveryId' | 'sourceMode' | 'sourceLabel' | 'isSimulated' | 'timestamp' | 'durationMs' | 'system' | 'hypervisor' | 'singlePointsOfFailure' | 'summary' | 'graph' | 'errors' | 'warnings'>>(`/graph${q}`),
    requestJson<{ processes: ProcessInfo[] }>(`/processes${q}`),
    requestJson<{ services: ServiceInfo[] }>(`/services${q}`),
    requestJson<{ ports: PortInfo[] }>(`/ports${q}`),
    requestJson<{ interfaces: NetworkInterfaceInfo[] }>(`/interfaces${q}`),
    requestJson<{ connections: ConnectionInfo[] }>(`/connections${q}`),
  ]);

  return {
    ...graphRes,
    processes: procRes.processes,
    services: svcRes.services,
    ports: portRes.ports,
    interfaces: ifaceRes.interfaces,
    connections: connRes.connections,
    errors: graphRes.errors as DiscoveryError[],
  };
}

export function refreshDiscovery(source: DataSourceMode): Promise<DiscoveryResult> {
  return requestJson<DiscoveryResult>(`/discovery/refresh?source=${encodeURIComponent(source)}`, {
    method: 'POST',
  });
}

export function fetchNodeImpact(nodeId: string, source: DataSourceMode): Promise<ImpactReport> {
  return requestJson<ImpactReport>(
    `/impact?nodeId=${encodeURIComponent(nodeId)}&source=${encodeURIComponent(source)}`
  );
}

export function fetchSnapshots(): Promise<{ storageEngine: 'sqlite' | 'json'; snapshots: SnapshotMetadata[] }> {
  return requestJson<{ storageEngine: 'sqlite' | 'json'; snapshots: SnapshotMetadata[] }>('/snapshots');
}

export function createSnapshot(
  label: string,
  notes: string,
  source: DataSourceMode
): Promise<{ snapshot: SnapshotMetadata }> {
  return requestJson<{ snapshot: SnapshotMetadata }>('/snapshots', {
    method: 'POST',
    body: JSON.stringify({ label, notes, source }),
  });
}

export function removeSnapshot(id: string): Promise<{ deleted: boolean; id: string }> {
  return requestJson<{ deleted: boolean; id: string }>(`/snapshots/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function compareSnapshotPair(baseId: string, targetId: string): Promise<SnapshotDiff> {
  return requestJson<SnapshotDiff>('/snapshots/compare', {
    method: 'POST',
    body: JSON.stringify({ baseId, targetId }),
  });
}
