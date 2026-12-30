import type { ReactNode } from 'react';
import {
  Activity,
  Camera,
  Cpu,
  Download,
  GitBranch,
  Layers,
  Menu,
  Network,
  Radio,
  RefreshCw,
  ServerCog,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AppView, DataSourceMode, SystemInfo } from '../types/topology';
import { formatShortTime } from '../utils/format';

interface AppShellProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  sourceMode: DataSourceMode;
  onChangeSource: (mode: DataSourceMode) => void;
  system: SystemInfo | null;
  lastUpdated: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onExportJson: () => void;
  mobileNavOpen: boolean;
  onToggleMobileNav: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Network; esxiOnly?: boolean }> = [
  { id: 'topology', label: 'Topology Graph', icon: Activity },
  { id: 'infrastructure', label: 'ESXi & VMs', icon: ServerCog, esxiOnly: true },
  { id: 'dependencies', label: 'Dependency Matrix', icon: GitBranch },
  { id: 'processes', label: 'Processes', icon: Cpu },
  { id: 'ports', label: 'Ports & Exposure', icon: Radio },
  { id: 'services', label: 'Services', icon: Layers },
  { id: 'network', label: 'Network', icon: Network },
  { id: 'snapshots', label: 'Snapshots', icon: Camera },
  { id: 'security', label: 'Security', icon: ShieldCheck },
];

const VIEW_TITLES: Record<AppView, string> = {
  topology: 'Topology Graph',
  infrastructure: 'ESXi Host & Virtual Machines',
  dependencies: 'Cross-Host Dependency Matrix',
  processes: 'Processes',
  ports: 'Ports & Exposure',
  services: 'Services & Daemons',
  network: 'Interfaces & Connections',
  snapshots: 'Snapshots & Change Detection',
  security: 'Security & Permissions',
};

export function AppShell({
  activeView,
  onSelectView,
  sourceMode,
  onChangeSource,
  system,
  lastUpdated,
  refreshing,
  onRefresh,
  onExportJson,
  mobileNavOpen,
  onToggleMobileNav,
  children,
}: AppShellProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-[#222E3D] px-4">
          <span className="whitespace-nowrap text-[15px] font-semibold tracking-tight text-[#E6EDF5]">
            Dependency Mapper
          </span>
          <button
            type="button"
            onClick={onToggleMobileNav}
            className="rounded p-1.5 text-[#96A7BA] hover:bg-[#1A2431] hover:text-[#E6EDF5] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Data Source Switcher */}
        <div className="border-b border-[#1D2735] px-3 py-3">
          <div className="mb-1.5 px-1 text-[11px] font-medium text-[#7E92A8]">
            Discovery source
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-md border border-[#222E3D] bg-[#0B1016] p-1">
            <button
              type="button"
              onClick={() => onChangeSource('esxi')}
              aria-pressed={sourceMode === 'esxi'}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'esxi'
                  ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                  : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
              }`}
            >
              ESXi Lab
            </button>
            <button
              type="button"
              onClick={() => onChangeSource('live')}
              aria-pressed={sourceMode === 'live'}
              className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'live'
                  ? 'bg-[#1D2B3E] text-[#E6EDF5]'
                  : 'text-[#8FA2B6] hover:text-[#E6EDF5]'
              }`}
            >
              Live Host
            </button>
          </div>
        </div>

        <nav className="mt-2.5 space-y-0.5 px-2.5" aria-label="Main navigation">
          {NAV_ITEMS.filter((item) => !item.esxiOnly || sourceMode === 'esxi').map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectView(item.id);
                  if (mobileNavOpen) onToggleMobileNav();
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-[#192638] text-[#E6EDF5]'
                    : 'text-[#8FA2B6] hover:bg-[#141C26] hover:text-[#E6EDF5]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#60A5FA]' : 'text-[#6E8197]'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#222E3D] px-4 py-3.5 text-[11px] text-[#7E92A8]">
        <div className="font-medium text-[#B7C5D5]">
          {sourceMode === 'esxi' ? 'Reference lab model' : 'Live read-only scan'}
        </div>
        <div className="mt-1 truncate font-mono text-[11px]">
          {system ? `${system.hostname}` : 'Connecting…'}
        </div>
        <div className="mt-0.5 truncate">
          {sourceMode === 'esxi'
            ? 'ESXi 8 · 4 Win · Zabbix · 3 Linux'
            : system
              ? `${system.currentUser} · ${system.isPrivileged ? 'privileged' : 'unprivileged'}`
              : 'Discovering host context'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-[#0B1016] text-[#E6EDF5]">
      <aside className="hidden w-[236px] shrink-0 border-r border-[#222E3D] bg-[#0F151D] lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={onToggleMobileNav}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[260px] border-r border-[#222E3D] bg-[#0F151D]">
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#222E3D] bg-[#0F151D]/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onToggleMobileNav}
              className="rounded-md border border-[#222E3D] bg-[#141C26] p-2 text-[#96A7BA] hover:bg-[#1A2431] hover:text-[#E6EDF5] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden truncate font-mono text-[12px] text-[#7E92A8] sm:inline">
                {system?.hostname ?? 'Host'}
              </span>
              <span className="hidden text-[#43546A] sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-semibold text-[#E6EDF5]">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {lastUpdated && (
              <span className="hidden font-mono text-[11px] text-[#7E92A8] xl:inline whitespace-nowrap">
                Updated {formatShortTime(lastUpdated)}
              </span>
            )}
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2A394C] bg-[#141C26] px-3 py-1.5 text-[12px] font-medium text-[#CBD5E1] transition-colors hover:bg-[#1B2634] whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Export JSON</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-md bg-[#2563EB] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {refreshing ? 'Scanning…' : 'Refresh'}
            </button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </main>
      </div>
    </div>
  );
}
