import { useCallback, useEffect, useState } from 'react';
import { Camera, GitCompare, Trash2 } from 'lucide-react';
import type { DataSourceMode, SnapshotDiff, SnapshotMetadata } from '../types/topology';
import {
  compareSnapshotPair,
  createSnapshot,
  fetchSnapshots,
  removeSnapshot,
} from '../services/api';
import { formatTimestamp } from '../utils/format';

export function SnapshotsView({ sourceMode }: { sourceMode: DataSourceMode }) {
  const [snapshots, setSnapshots] = useState<SnapshotMetadata[]>([]);
  const [storageEngine, setStorageEngine] = useState<'sqlite' | 'json'>('sqlite');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [baseId, setBaseId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [diff, setDiff] = useState<SnapshotDiff | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSnapshots();
      setSnapshots(res.snapshots);
      setStorageEngine(res.storageEngine);
      if (res.snapshots.length >= 2) {
        setBaseId((prev) => prev || res.snapshots[1]!.id);
        setTargetId((prev) => prev || res.snapshots[0]!.id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) {
      setError('Enter a descriptive snapshot label before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { snapshot } = await createSnapshot(trimmed, notes.trim(), sourceMode);
      setLabel('');
      setNotes('');
      const updated = [snapshot, ...snapshots];
      setSnapshots(updated);
      if (updated.length === 1) {
        setTargetId(snapshot.id);
      } else {
        setBaseId(updated[1]!.id);
        setTargetId(snapshot.id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      await removeSnapshot(id);
      const next = snapshots.filter((s) => s.id !== id);
      setSnapshots(next);
      if (baseId === id) setBaseId('');
      if (targetId === id) setTargetId('');
      if (diff && (diff.baseSnapshot.id === id || diff.targetSnapshot.id === id)) {
        setDiff(null);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCompare = async () => {
    if (!baseId || !targetId || baseId === targetId) {
      setError('Select two different snapshots to compare.');
      return;
    }
    setComparing(true);
    setError(null);
    try {
      const result = await compareSnapshotPair(baseId, targetId);
      setDiff(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-[#5B2626] bg-[#211111] px-3.5 py-2.5 text-[12px] text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* Save new snapshot */}
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-3 rounded-md border border-[#222E3D] bg-[#0F151D] p-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[14px] font-semibold text-[#E6EDF5]">
            Capture discovery snapshot
          </h2>
          <span className="font-mono text-[11px] text-[#7E92A8]">
            Storage: {storageEngine.toUpperCase()} · secrets already redacted
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto]">
          <input
            type="text"
            aria-label="Snapshot label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (e.g. Before nginx reload)"
            maxLength={80}
            className="rounded-md border border-[#222E3D] bg-[#0B1016] px-3 py-2 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
          />
          <input
            type="text"
            aria-label="Snapshot notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional change note"
            maxLength={400}
            className="rounded-md border border-[#222E3D] bg-[#0B1016] px-3 py-2 text-[12px] text-[#E6EDF5] placeholder:text-[#63768C] focus:border-[#3B82F6] focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#2563EB] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[#1D4ED8] disabled:opacity-60 whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving…' : 'Save Snapshot'}
          </button>
        </div>
      </form>

      {/* Saved snapshot list */}
      <section aria-labelledby="saved-snapshots-heading">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="saved-snapshots-heading" className="text-[14px] font-semibold text-[#E6EDF5]">
            Saved snapshots
          </h2>
          <span className="font-mono text-[12px] text-[#8FA2B6]">
            {snapshots.length} stored
          </span>
        </div>

        <div className="overflow-x-auto rounded-md border border-[#222E3D] bg-[#0F151D]">
          <table className="w-full min-w-[740px] border-collapse text-left text-[12px]">
            <thead className="border-b border-[#222E3D] bg-[#131B25] text-[11px] font-medium text-[#8FA2B6]">
              <tr>
                <th className="px-3.5 py-2.5">Label</th>
                <th className="px-3.5 py-2.5">Captured</th>
                <th className="px-3.5 py-2.5 text-right">Processes</th>
                <th className="px-3.5 py-2.5 text-right">Ports</th>
                <th className="px-3.5 py-2.5 text-right">Interfaces</th>
                <th className="px-3.5 py-2.5 text-right">Edges</th>
                <th className="px-3.5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1C2633]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-[#8FA2B6]">
                    Loading snapshots…
                  </td>
                </tr>
              ) : snapshots.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#8FA2B6]">
                    No snapshots saved yet. Capture a baseline above to enable change detection.
                  </td>
                </tr>
              ) : (
                snapshots.map((snap) => (
                  <tr key={snap.id} className="hover:bg-[#141D28]">
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-[#E6EDF5]">{snap.label}</div>
                      {snap.notes && (
                        <div className="text-[11px] text-[#7E92A8]">{snap.notes}</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#96A7BA]">
                      {formatTimestamp(snap.createdAt)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#CBD5E1]">
                      {snap.processCount}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#CBD5E1]">
                      {snap.portCount}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#CBD5E1]">
                      {snap.interfaceCount}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-[#CBD5E1]">
                      {snap.edgeCount}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(snap.id)}
                        aria-label={`Delete snapshot ${snap.label}`}
                        className="inline-flex items-center rounded border border-[#2A394C] p-1.5 text-[#96A7BA] transition-colors hover:border-[#5B2626] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Compare two snapshots */}
      {snapshots.length >= 2 && (
        <section className="rounded-md border border-[#222E3D] bg-[#0F151D] p-4">
          <h2 className="text-[14px] font-semibold text-[#E6EDF5]">
            Compare snapshots
          </h2>
          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
            <label className="flex flex-col gap-1 text-[11px] text-[#8FA2B6]">
              Base snapshot (older)
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="rounded-md border border-[#222E3D] bg-[#0B1016] px-2.5 py-2 text-[12px] text-[#E6EDF5]"
              >
                <option value="">Select base…</option>
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({formatTimestamp(s.createdAt)})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-[#8FA2B6]">
              Target snapshot (newer)
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="rounded-md border border-[#222E3D] bg-[#0B1016] px-2.5 py-2 text-[12px] text-[#E6EDF5]"
              >
                <option value="">Select target…</option>
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label} ({formatTimestamp(s.createdAt)})
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => void handleCompare()}
                disabled={comparing || !baseId || !targetId}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[#33465E] bg-[#16202D] px-4 py-2 text-[12px] font-medium text-[#E6EDF5] hover:bg-[#1D2B3E] disabled:opacity-50 whitespace-nowrap"
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                {comparing ? 'Comparing…' : 'Compare'}
              </button>
            </div>
          </div>

          {diff && (
            <div className="mt-5 space-y-4 border-t border-[#222E3D] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="font-medium text-[#E6EDF5]">
                  {diff.summary.hasChanges
                    ? `${diff.summary.totalChanges} change(s) detected`
                    : 'No structural changes detected between these snapshots.'}
                </span>
                <span className="font-mono text-[11px] text-[#8FA2B6]">
                  {diff.baseSnapshot.label} → {diff.targetSnapshot.label}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <DiffList
                  title="New processes"
                  tone="added"
                  items={diff.addedProcesses.map((p) => `${p.name} (PID ${p.pid} · ${p.user})`)}
                />
                <DiffList
                  title="Stopped processes"
                  tone="removed"
                  items={diff.stoppedProcesses.map((p) => `${p.name} (PID ${p.pid} · ${p.user})`)}
                />
                <DiffList
                  title="New listening ports"
                  tone="added"
                  items={diff.addedPorts.map((p) => `${p.protocol} ${p.localAddress}:${p.localPort}`)}
                />
                <DiffList
                  title="Removed listening ports"
                  tone="removed"
                  items={diff.removedPorts.map((p) => `${p.protocol} ${p.localAddress}:${p.localPort}`)}
                />
                <DiffList
                  title="Service state changes"
                  tone="changed"
                  items={diff.serviceStateChanges.map(
                    (s) => `${s.unitName}: ${s.previousState} → ${s.currentState}`
                  )}
                />
                <DiffList
                  title="Relationship changes"
                  tone="changed"
                  items={[
                    ...diff.addedEdges.map((e) => `+ ${e.type} (${e.source} → ${e.target})`),
                    ...diff.removedEdges.map((e) => `− ${e.type} (${e.source} → ${e.target})`),
                  ]}
                />
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function DiffList({
  title,
  items,
  tone,
}: {
  title: string;
  items: string[];
  tone: 'added' | 'removed' | 'changed';
}) {
  const color =
    tone === 'added'
      ? 'text-[#34D399]'
      : tone === 'removed'
        ? 'text-[#F87171]'
        : 'text-[#F59E0B]';

  return (
    <div className="rounded border border-[#1E2936] bg-[#0B1016] p-3">
      <div className="flex items-center justify-between text-[11px] font-medium text-[#96A7BA]">
        <span>{title}</span>
        <span className={`font-mono ${items.length > 0 ? color : 'text-[#6E8197]'}`}>
          {items.length}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-[#63768C]">None</p>
      ) : (
        <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto font-mono text-[11px] text-[#CBD5E1]">
          {items.map((item) => (
            <li key={item} className="truncate" title={item}>
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
