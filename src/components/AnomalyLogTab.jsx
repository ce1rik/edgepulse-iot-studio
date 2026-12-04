import { NODE_CONFIGS } from '../constants/nodes';
import { AlertTriangle, Download, FileJson, Filter, Trash2 } from './Icons';

export default function AnomalyLogTab({
  zThreshold,
  filteredAnomalies,
  logNodeFilter,
  setLogNodeFilter,
  logSeverityFilter,
  setLogSeverityFilter,
  onExportCSV,
  onExportJSON,
  onClearLogs
}) {
  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
            <span>Automated Anomaly Audit Log & Dataset Exporter</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Captures every telemetry packet where |Z-Score| crosses the configured threshold ({zThreshold.toFixed(1)}σ).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Telemetry (.CSV)</span>
          </button>
          <button
            onClick={onExportJSON}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Download Full State (.JSON)</span>
          </button>
          <button
            onClick={onClearLogs}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Log</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Filter className="w-3.5 h-3.5 text-emerald-400" />
            Filter Node:
          </span>
          {['ALL', ...Object.keys(NODE_CONFIGS)].map((nodeKey) => (
            <button
              key={nodeKey}
              onClick={() => setLogNodeFilter(nodeKey)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                logNodeFilter === nodeKey
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {nodeKey}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="text-slate-400">Severity:</span>
          {['ALL', 'WARNING', 'CRITICAL'].map((sev) => (
            <button
              key={sev}
              onClick={() => setLogSeverityFilter(sev)}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                logSeverityFilter === sev
                  ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-800 rounded-xl">
        <table className="w-full text-left border-collapse text-xs font-mono">
          <thead>
            <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase">
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Node ID</th>
              <th className="py-3 px-4">Metric</th>
              <th className="py-3 px-4">Observed</th>
              <th className="py-3 px-4">Rolling Mean (μ)</th>
              <th className="py-3 px-4">Z-Score</th>
              <th className="py-3 px-4">Fault Mode</th>
              <th className="py-3 px-4">Severity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filteredAnomalies.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">
                  No anomaly events match the current filter. Inject a fault on the top bar to test detection!
                </td>
              </tr>
            ) : (
              filteredAnomalies.map((item) => (
                <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-2.5 px-4 text-slate-300">{item.timestamp}</td>
                  <td className="py-2.5 px-4 font-bold text-white">{item.nodeId}</td>
                  <td className="py-2.5 px-4 text-slate-300">{item.metric}</td>
                  <td className="py-2.5 px-4 text-white font-semibold">{item.observed}</td>
                  <td className="py-2.5 px-4 text-slate-400">{item.mean}</td>
                  <td className="py-2.5 px-4 text-rose-400 font-bold">
                    {item.zScore >= 0 ? `+${item.zScore}` : item.zScore}σ
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {item.faultMode}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        item.severity === 'CRITICAL'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      }`}
                    >
                      {item.severity}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
