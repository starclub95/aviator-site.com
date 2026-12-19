import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { apiRequest } from '../lib/api';
import { formatDateTime, formatMultiplier, getMultiplierChipClass } from '../lib/format';

export function AdminDatasetsPage() {
  const [data, setData] = useState<{
    importedCount: number;
    totalRange: number;
    serialStart: number;
    serialEnd: number;
    versions: Array<{ version_key: string; label: string; is_active: boolean; total_records: number }>;
  } | null>(null);

  useEffect(() => {
    apiRequest<typeof data>('/api/admin/datasets').then(setData).catch(() => {});
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold text-white">Datasets</h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Serial Range</p>
            <p className="mt-1 font-mono text-sm font-bold text-white">
              {data ? `${data.serialStart} – ${data.serialEnd}` : '—'}
            </p>
          </div>
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Total Capacity</p>
            <p className="mt-1 font-mono text-lg font-bold text-white">{data?.totalRange ?? 125000}</p>
          </div>
          <div className="bg-[#14151b] border border-white/10 rounded-xl p-4">
            <p className="text-xs text-zinc-400">Imported Overrides</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-400">{data?.importedCount ?? 0}</p>
          </div>
        </div>
        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
              <tr>
                <th className="px-4 py-3">Version Key</th>
                <th className="px-4 py-3">Label</th>
                <th className="px-4 py-3 text-right">Records</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {data?.versions.map((v) => (
                <tr key={v.version_key}>
                  <td className="px-4 py-3 font-mono text-zinc-200">{v.version_key}</td>
                  <td className="px-4 py-3 text-white font-medium">{v.label}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-300">{v.total_records}</td>
                  <td className="px-4 py-3 text-right text-xs font-semibold text-emerald-400">
                    {v.is_active ? 'Active' : 'Standby'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </AdminLayout>
  );
}

export function AdminSerialResultsPage() {
  const [serialQuery, setSerialQuery] = useState('');
  const [rows, setRows] = useState<
    Array<{ serial_number: number; version_key: string; crash_multiplier: number; source: string }>
  >([]);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ results: typeof rows }>(
        `/api/admin/serial-results?serial=${encodeURIComponent(serialQuery.trim())}`
      );
      setRows(res.results);
    } catch {
      // silent
    }
  }, [serialQuery]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-white">125k Serial Lookup</h1>
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={serialQuery}
              onChange={(e) => setSerialQuery(e.target.value)}
              placeholder="Lookup serial number..."
              className="h-10 pl-9 pr-3 rounded-lg bg-[#14151b] border border-white/10 font-mono text-sm text-white w-64"
            />
          </div>
        </div>

        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
              <tr>
                <th className="px-4 py-3">Serial Number</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3 text-center">Crash Multiplier</th>
                <th className="px-4 py-3 text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {rows.map((r) => (
                <tr key={r.serial_number}>
                  <td className="px-4 py-3 font-mono text-zinc-100">{r.serial_number}</td>
                  <td className="px-4 py-3 font-mono text-zinc-400">{r.version_key}</td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold border ${getMultiplierChipClass(
                        r.crash_multiplier
                      )}`}
                    >
                      {formatMultiplier(r.crash_multiplier)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-zinc-400">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </AdminLayout>
  );
}

export function AdminGameVersionsPage() {
  const [versions, setVersions] = useState<
    Array<{ version_key: string; label: string; description: string | null; is_active: boolean; total_records: number }>
  >([]);
  const [label, setLabel] = useState('');
  const [desc, setDesc] = useState('');

  const load = useCallback(async () => {
    const res = await apiRequest<{ versions: typeof versions }>('/api/admin/overview');
    setVersions(res.versions);
  }, []);

  useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const createVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    await apiRequest('/api/admin/game/versions', {
      method: 'POST',
      body: JSON.stringify({ label: label.trim(), description: desc.trim() }),
    });
    setLabel('');
    setDesc('');
    await load();
  };

  const activate = async (versionKey: string) => {
    await apiRequest('/api/admin/game/version', {
      method: 'POST',
      body: JSON.stringify({ versionKey }),
    });
    await load();
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="font-display text-2xl font-bold text-white">Game Versions</h1>

        <form onSubmit={createVersion} className="bg-[#14151b] border border-white/10 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="New version label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white"
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            className="h-10 px-3 rounded-lg bg-[#0d0e12] border border-white/10 text-sm text-white"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-lg aviator-btn-bet text-white text-sm font-semibold"
          >
            Create Version
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {versions.map((v) => (
            <div key={v.version_key} className="bg-[#14151b] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-white">{v.label}</p>
                <p className="text-xs font-mono text-zinc-400">{v.version_key} · {v.total_records} records</p>
              </div>
              {v.is_active ? (
                <span className="text-xs font-semibold text-emerald-400">Active</span>
              ) : (
                <button
                  type="button"
                  onClick={() => activate(v.version_key)}
                  className="px-3 py-1.5 rounded-lg bg-[#0d0e12] border border-white/15 text-xs text-white hover:border-emerald-500/40"
                >
                  Activate
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<
    Array<{ id: number; actor_name: string | null; action: string; target_id: string | null; created_at: string }>
  >([]);

  useEffect(() => {
    apiRequest<{ auditLogs: typeof logs }>('/api/admin/audit-logs')
      .then((res) => setLogs(res.auditLogs))
      .catch(() => {});
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-5">
        <h1 className="font-display text-2xl font-bold text-white">Audit &amp; Rounds</h1>
        <section className="bg-[#14151b] border border-white/10 rounded-2xl overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-400">No admin audit logs recorded yet.</div>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#0d0e12] text-zinc-400 text-[11px] uppercase">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-mono text-xs text-white">{l.action}</td>
                    <td className="px-4 py-3 text-zinc-300">{l.actor_name || 'System'}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">{l.target_id || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400">
                      {formatDateTime(l.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </AdminLayout>
  );
}
