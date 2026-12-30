import type { BindScope, EdgeType, EvidenceLevel, NodeType } from '../types/topology';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value >= 100 || unitIdx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIdx]}`;
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    hour12: false,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function bindScopeShortLabel(scope: BindScope): string {
  switch (scope) {
    case 'loopback_v4':
      return 'Loopback IPv4';
    case 'loopback_v6':
      return 'Loopback IPv6';
    case 'wildcard_v4':
      return 'Wildcard IPv4';
    case 'wildcard_v6':
      return 'Wildcard IPv6';
    case 'interface_v4':
      return 'Interface IPv4';
    case 'interface_v6':
      return 'Interface IPv6';
    case 'ipv4_mapped_v6':
      return 'IPv4-mapped IPv6';
  }
}

export function nodeTypeLabel(type: NodeType): string {
  switch (type) {
    case 'hypervisor':
      return 'ESXi Host';
    case 'server':
      return 'Server';
    case 'vm':
      return 'Virtual Machine';
    case 'datastore':
      return 'Datastore';
    case 'switch':
      return 'vSwitch';
    case 'service':
      return 'Service';
    case 'process':
      return 'Process';
    case 'port':
      return 'Port';
    case 'interface':
      return 'Interface';
    case 'ip':
      return 'IP Address';
  }
}

export function evidenceColorClass(evidence: EvidenceLevel): string {
  switch (evidence) {
    case 'OBSERVED':
      return 'text-[#34D399]';
    case 'INFERRED':
      return 'text-[#F59E0B]';
    case 'UNKNOWN':
      return 'text-[#F87171]';
  }
}

export function edgeStrokeColor(type: EdgeType, evidence: EvidenceLevel): string {
  if (evidence === 'UNKNOWN') return '#DC2626';
  if (evidence === 'INFERRED') return '#D97706';

  switch (type) {
    case 'VIRTUALIZES':
      return '#64748B';
    case 'STORES_ON':
      return '#475569';
    case 'CONNECTED_TO_NET':
      return '#0891B2';
    case 'MONITORS':
      return '#10B981';
    case 'AUTHENTICATES_WITH':
      return '#F59E0B';
    case 'BACKS_UP':
      return '#38BDF8';
    case 'PROXIES_TO':
      return '#60A5FA';
    case 'QUERIES_DB':
      return '#EAB308';
    default:
      return '#4F6A88';
  }
}

export function evidenceStrokeColor(evidence: EvidenceLevel): string {
  switch (evidence) {
    case 'OBSERVED':
      return '#4F6A88';
    case 'INFERRED':
      return '#D97706';
    case 'UNKNOWN':
      return '#DC2626';
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
