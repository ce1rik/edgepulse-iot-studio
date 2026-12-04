import { Check, Copy, Database, Download } from './Icons';

export default function SchemaTab({ supabaseSchemaCode, copiedId, onCopy, onDownload }) {
  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-400" />
            <span>Supabase PostgreSQL Schema, BRIN Indexes & Triggers</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Paste directly into the Supabase SQL Editor to provision time-series tables and automatic anomaly auditing.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onCopy(supabaseSchemaCode, 'sql')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
          >
            {copiedId === 'sql' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied SQL!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy SQL</span>
              </>
            )}
          </button>
          <button
            onClick={() =>
              onDownload(
                supabaseSchemaCode,
                'edgepulse_supabase_schema.sql',
                'application/sql;charset=utf-8;'
              )
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .sql</span>
          </button>
        </div>
      </div>

      <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-[560px] leading-relaxed">
        {supabaseSchemaCode}
      </pre>
    </div>
  );
}
