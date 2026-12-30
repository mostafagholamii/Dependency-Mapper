import { AlertTriangle, Lock, ShieldCheck } from 'lucide-react';
import type { DiscoveryError, SystemInfo } from '../types/topology';
import { formatTimestamp } from '../utils/format';

interface SecurityViewProps {
  system: SystemInfo;
  errors: DiscoveryError[];
  warnings: string[];
}

export function SecurityView({ system, errors, warnings }: SecurityViewProps) {
  const guarantees = [
    {
      title: 'Strictly read-only discovery',
      detail:
        'Never terminates, signals, restarts, or modifies processes, systemd units, sockets, or firewall rules.',
    },
    {
      title: 'No arbitrary command execution',
      detail:
        'Only allowlisted binaries (ip, systemctl, uname) run via execFile with shell: false. Zero command endpoints exist.',
    },
    {
      title: 'Secret and argument redaction',
      detail:
        'Sensitive CLI flags (--password, --token, --api-key, URL credentials, JWTs, bearer tokens) are replaced with [REDACTED] before storage or API output.',
    },
    {
      title: 'Environment variables excluded',
      detail:
        '/proc/<pid>/environ is never read or returned. Private keys, tokens, and application secrets are never collected.',
    },
  ];

  const isPublicBind = system.bindHost === '0.0.0.0' || system.bindHost === '::';

  return (
    <div className="flex flex-col gap-6">
      {isPublicBind && (
        <div className="flex items-start gap-2.5 rounded-md border border-[#3E3019] bg-[#19150E] px-4 py-3 text-[12px] text-[#E7C27D]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          <div>
            <div className="font-semibold">API bound to {system.bindHost}:{system.port}</div>
            <p className="mt-0.5 leading-relaxed">
              This preview environment binds to <span className="font-mono">{system.bindHost}</span> so the platform proxy can reach port {system.port}. For standalone Linux server deployments, set <span className="font-mono">BIND_HOST=127.0.0.1</span> and place the UI behind authenticated TLS termination before enabling remote access.
            </p>
          </div>
        </div>
      )}

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-[#E6EDF5]">
          <ShieldCheck className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
          Security guarantees
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {guarantees.map((g) => (
            <div
              key={g.title}
              className="rounded-md border border-[#222E3D] bg-[#0F151D] p-4"
            >
              <div className="text-[13px] font-medium text-[#E6EDF5]">{g.title}</div>
              <p className="mt-1 text-[12px] leading-relaxed text-[#96A7BA]">{g.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-[14px] font-semibold text-[#E6EDF5]">
          <Lock className="h-4 w-4 text-[#60A5FA]" aria-hidden="true" />
          Privilege &amp; visibility matrix
        </h2>
        <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                <th className="px-3.5 py-2.5">Capability</th>
                <th className="px-3.5 py-2.5">Unprivileged User</th>
                <th className="px-3.5 py-2.5">Root / CAP_DAC_READ_SEARCH</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              <tr>
                <td className="px-3.5 py-2 text-[#E6EDF5]">Process list &amp; PPID tree</td>
                <td className="px-3.5 py-2 text-[#34D399]">Available (unless hidepid=2)</td>
                <td className="px-3.5 py-2 text-[#34D399]">Full visibility</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-[#E6EDF5]">Listening ports (/proc/net/*)</td>
                <td className="px-3.5 py-2 text-[#34D399]">Available</td>
                <td className="px-3.5 py-2 text-[#34D399]">Available</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-[#E6EDF5]">PID-to-port attribution (/proc/&lt;pid&gt;/fd)</td>
                <td className="px-3.5 py-2 text-[#F59E0B]">Own user processes only</td>
                <td className="px-3.5 py-2 text-[#34D399]">All processes</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-[#E6EDF5]">Executable path (/proc/&lt;pid&gt;/exe)</td>
                <td className="px-3.5 py-2 text-[#F59E0B]">Own user processes only</td>
                <td className="px-3.5 py-2 text-[#34D399]">All processes</td>
              </tr>
              <tr>
                <td className="px-3.5 py-2 text-[#E6EDF5]">Systemd units (when installed)</td>
                <td className="px-3.5 py-2 text-[#34D399]">Read-only query available</td>
                <td className="px-3.5 py-2 text-[#34D399]">Read-only query available</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-[14px] font-semibold text-[#E6EDF5]">
          Active discovery warnings &amp; errors ({errors.length})
        </h2>
        {warnings.length > 0 && (
          <ul className="mb-3 space-y-1.5 rounded-md border border-[#222E3D] bg-[#0F151D] p-3.5 text-[12px] text-[#CBD5E1]">
            {warnings.map((w) => (
              <li key={w} className="leading-relaxed">
                {w}
              </li>
            ))}
          </ul>
        )}
        <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
          <table className="w-full min-w-[680px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                <th className="px-3.5 py-2.5">Module</th>
                <th className="px-3.5 py-2.5">Code</th>
                <th className="px-3.5 py-2.5">Message</th>
                <th className="px-3.5 py-2.5">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              {errors.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-[#8FA2B6]">
                    No discovery errors recorded during the latest scan.
                  </td>
                </tr>
              ) : (
                errors.map((err, idx) => (
                  <tr key={`${err.module}-${err.code}-${idx}`} className="hover:bg-[#141D28]">
                    <td className="px-3.5 py-2 font-mono text-[#CBD5E1]">{err.module}</td>
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#F59E0B]">{err.code}</td>
                    <td className="px-3.5 py-2 text-[#CBD5E1]">{err.message}</td>
                    <td className="px-3.5 py-2 font-mono text-[11px] text-[#7E92A8]">
                      {formatTimestamp(err.timestamp)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
