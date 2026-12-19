import React, { useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { apiRequest } from '../lib/api';

export function AdminImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [versionKey, setVersionKey] = useState('v1');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ importedCount: number; totalRows: number; versionKey: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('versionKey', versionKey.trim() || 'v1');
      const res = await apiRequest<{ importedCount: number; totalRows: number; versionKey: string }>(
        '/api/admin/import-history',
        { method: 'POST', body: form }
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-2xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Excel Bulk Import</h1>
          <p className="text-sm text-zinc-400">
            Upload .xlsx, .xls, or .csv files with serial number and crash multiplier columns (up to 125,000 rows).
          </p>
        </div>

        <form
          onSubmit={handleUpload}
          className="bg-[#14151b] border border-white/10 rounded-2xl p-6 space-y-5"
        >
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">Target Version Key</label>
            <input
              type="text"
              value={versionKey}
              onChange={(e) => setVersionKey(e.target.value)}
              placeholder="v1"
              className="w-full h-11 px-3.5 rounded-lg bg-[#0d0e12] border border-white/10 font-mono text-sm text-white"
            />
          </div>

          <label className="flex flex-col items-center justify-center gap-2 min-h-[140px] px-4 rounded-xl border border-dashed border-white/20 bg-[#0d0e12] hover:border-emerald-500/50 cursor-pointer text-center">
            <FileSpreadsheet className="w-8 h-8 text-emerald-400" />
            <span className="text-sm font-medium text-white">
              {file ? file.name : 'Choose Excel or CSV file'}
            </span>
            <span className="text-xs text-zinc-400">Columns: serial_number, crash_multiplier</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="sr-only"
            />
          </label>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          {result && (
            <div className="px-4 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-mono">
              Imported {result.importedCount} of {result.totalRows} rows into version "{result.versionKey}".
            </div>
          )}

          <button
            type="submit"
            disabled={!file || busy}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-lg aviator-btn-bet text-white text-sm font-semibold disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {busy ? 'Importing...' : 'Upload & Import Dataset'}
          </button>
        </form>
      </div>
    </AdminLayout>
  );
}
