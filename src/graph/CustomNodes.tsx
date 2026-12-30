import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  Activity,
  Cpu,
  Database,
  Globe,
  HardDrive,
  Layers,
  Monitor,
  Network,
  Radio,
  Server,
  ServerCog,
  Terminal,
} from 'lucide-react';
import type { GraphNodeData, NodeType } from '../types/topology';

export interface TopologyNodeCustomData extends Record<string, unknown> {
  raw: GraphNodeData;
  highlighted: boolean;
  dimmed: boolean;
  selectedNode: boolean;
  matched: boolean;
  outageOrigin: boolean;
  outageImpacted: boolean;
}

const TYPE_STYLE: Record<
  NodeType,
  {
    icon: typeof Server;
    iconBg: string;
    iconColor: string;
    label: string;
    borderHover: string;
    selectedRing: string;
  }
> = {
  hypervisor: {
    icon: ServerCog,
    iconBg: 'bg-[#1F2438]',
    iconColor: 'text-[#A5B4FC]',
    label: 'ESXi Host',
    borderHover: 'hover:border-[#818CF8]',
    selectedRing: 'border-[#818CF8] ring-1 ring-[#818CF8]/45',
  },
  server: {
    icon: Server,
    iconBg: 'bg-[#1E2A3A]',
    iconColor: 'text-[#E2E8F0]',
    label: 'Server',
    borderHover: 'hover:border-[#64748B]',
    selectedRing: 'border-[#E2E8F0] ring-1 ring-[#E2E8F0]/40',
  },
  vm: {
    icon: Monitor,
    iconBg: 'bg-[#13263B]',
    iconColor: 'text-[#60A5FA]',
    label: 'Virtual Machine',
    borderHover: 'hover:border-[#60A5FA]',
    selectedRing: 'border-[#60A5FA] ring-1 ring-[#60A5FA]/40',
  },
  datastore: {
    icon: HardDrive,
    iconBg: 'bg-[#1E2631]',
    iconColor: 'text-[#CBD5E1]',
    label: 'Datastore',
    borderHover: 'hover:border-[#94A3B8]',
    selectedRing: 'border-[#94A3B8] ring-1 ring-[#94A3B8]/40',
  },
  switch: {
    icon: Network,
    iconBg: 'bg-[#0E2832]',
    iconColor: 'text-[#22D3EE]',
    label: 'vSwitch',
    borderHover: 'hover:border-[#22D3EE]',
    selectedRing: 'border-[#22D3EE] ring-1 ring-[#22D3EE]/40',
  },
  service: {
    icon: Layers,
    iconBg: 'bg-[#0F2A22]',
    iconColor: 'text-[#34D399]',
    label: 'Service',
    borderHover: 'hover:border-[#34D399]',
    selectedRing: 'border-[#34D399] ring-1 ring-[#34D399]/40',
  },
  process: {
    icon: Cpu,
    iconBg: 'bg-[#11243E]',
    iconColor: 'text-[#60A5FA]',
    label: 'Process',
    borderHover: 'hover:border-[#60A5FA]',
    selectedRing: 'border-[#60A5FA] ring-1 ring-[#60A5FA]/40',
  },
  port: {
    icon: Radio,
    iconBg: 'bg-[#2B200E]',
    iconColor: 'text-[#F59E0B]',
    label: 'Port',
    borderHover: 'hover:border-[#F59E0B]',
    selectedRing: 'border-[#F59E0B] ring-1 ring-[#F59E0B]/40',
  },
  interface: {
    icon: Network,
    iconBg: 'bg-[#0D2730]',
    iconColor: 'text-[#22D3EE]',
    label: 'Interface',
    borderHover: 'hover:border-[#22D3EE]',
    selectedRing: 'border-[#22D3EE] ring-1 ring-[#22D3EE]/40',
  },
  ip: {
    icon: Globe,
    iconBg: 'bg-[#1C2430]',
    iconColor: 'text-[#94A3B8]',
    label: 'IP Address',
    borderHover: 'hover:border-[#94A3B8]',
    selectedRing: 'border-[#94A3B8] ring-1 ring-[#94A3B8]/40',
  },
};

function resolveVmAppearance(node: GraphNodeData) {
  const osFamily = String(node.meta.osFamily ?? '');
  const labelLower = node.label.toLowerCase();
  if (labelLower.includes('zbx') || labelLower.includes('zabbix')) {
    return {
      icon: Activity,
      iconBg: 'bg-[#0E2B22]',
      iconColor: 'text-[#34D399]',
      kicker: 'Zabbix VM',
      accentText: 'text-[#34D399]',
    };
  }
  if (labelLower.includes('sql') || labelLower.includes('db')) {
    return {
      icon: Database,
      iconBg: 'bg-[#2B230E]',
      iconColor: 'text-[#FBBF24]',
      kicker: osFamily === 'windows' ? 'Windows DB' : 'Linux DB',
      accentText: 'text-[#FBBF24]',
    };
  }
  if (osFamily === 'windows') {
    return {
      icon: Monitor,
      iconBg: 'bg-[#11243E]',
      iconColor: 'text-[#60A5FA]',
      kicker: 'Windows Server',
      accentText: 'text-[#60A5FA]',
    };
  }
  return {
    icon: Terminal,
    iconBg: 'bg-[#16272B]',
    iconColor: 'text-[#2DD4BF]',
    kicker: 'Linux Server',
    accentText: 'text-[#2DD4BF]',
  };
}

function TopologyNodeComponent({ data }: NodeProps) {
  const custom = data as unknown as TopologyNodeCustomData;
  const node = custom.raw;
  const baseStyle = TYPE_STYLE[node.type];
  const vmStyle = node.type === 'vm' ? resolveVmAppearance(node) : null;

  const Icon = vmStyle ? vmStyle.icon : baseStyle.icon;
  const iconBg = vmStyle ? vmStyle.iconBg : baseStyle.iconBg;
  const iconColor = vmStyle ? vmStyle.iconColor : baseStyle.iconColor;
  const typeLabel = vmStyle ? vmStyle.kicker : baseStyle.label;

  const borderClass = custom.outageOrigin
    ? 'border-[#EF4444] ring-2 ring-[#EF4444]/60 bg-[#271215]'
    : custom.outageImpacted
      ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/50 bg-[#241A0F]'
      : custom.selectedNode
        ? baseStyle.selectedRing
        : custom.matched
          ? 'border-[#3B82F6] ring-1 ring-[#3B82F6]/35'
          : custom.highlighted
            ? 'border-[#546E8C]'
            : 'border-[#2B394C]';

  const statusText = (() => {
    if (custom.outageOrigin) return 'OUTAGE';
    if (custom.outageImpacted) return 'IMPACTED';
    if (node.type === 'vm') {
      return `${node.meta.vcpu}C · ${node.meta.memoryGb}G`;
    }
    if (node.type === 'port') {
      return node.meta.owningPid ? 'Observed PID' : 'PID hidden';
    }
    if (node.type === 'process') {
      return node.meta.systemdUnit ? 'Managed' : 'Unmanaged';
    }
    if (node.type === 'datastore') {
      return `${node.meta.utilizationPct}% used`;
    }
    if (node.type === 'ip' && node.meta.scope === 'wildcard') {
      return 'Wildcard';
    }
    return node.status ?? '';
  })();

  return (
    <div
      className={`group relative flex h-full w-full items-center gap-2.5 rounded-md border bg-[#151E29] px-3 py-2 text-left transition-colors duration-150 ${borderClass} ${baseStyle.borderHover} ${
        custom.dimmed ? 'opacity-22' : 'opacity-100'
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border !border-[#2B394C] !bg-[#5A728F]"
      />
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${iconBg} ${iconColor}`}
        aria-hidden="true"
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 text-[11px] leading-none text-[#8FA2B6]">
          <span className={vmStyle ? vmStyle.accentText : undefined}>{typeLabel}</span>
          {statusText && (
            <span
              className={`truncate font-mono text-[10px] ${
                custom.outageOrigin
                  ? 'font-semibold text-[#F87171]'
                  : custom.outageImpacted
                    ? 'font-semibold text-[#FBBF24]'
                    : statusText === 'PID hidden'
                      ? 'text-[#F87171]'
                      : statusText === 'Wildcard'
                        ? 'text-[#F59E0B]'
                        : 'text-[#96A7BA]'
              }`}
            >
              {statusText}
            </span>
          )}
        </div>
        <div className="mt-1 truncate font-mono text-[12px] font-medium text-[#EDF2F8]">
          {node.label}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-[#96A7BA]">
          {node.subtitle}
        </div>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border !border-[#2B394C] !bg-[#5A728F]"
      />
    </div>
  );
}

export const TopologyNode = memo(TopologyNodeComponent);

export const nodeTypes = {
  topology: TopologyNode,
};
