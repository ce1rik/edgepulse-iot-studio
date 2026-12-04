import { useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Download,
  FileJson,
  Filter,
  Search,
  Trash2,
  Upload
} from './Icons';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const SEVERITY_RANK = { WARNING: 1, CRITICAL: 2 };

export default function AnomalyLogTab({
  nodes,
  zThreshold,
  allAnomalies,
  logNodeFilter,
  setLogNodeFilter,
  logSeverityFilter,
  setLogSeverityFilter,
  onToggleResolve,
  onResolveAll,
  onExportCSV,
  onExportJSON,
  onImportJSON,
  onClearLogs
}) {
  const captionId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortState, setSortState] = useState({ key: 'timestamp', direction: 'descending' });
  const [sortStatusText, setSortStatusText] = useState('');

  const summary = useMemo(() => {
    let criticalCount = 0;
    let openCount = 0;
    const nodeCounts = {};

    allAnomalies.forEach((item) => {
      if (item.severity === 'CRITICAL') criticalCount++;
      if (!item.resolved) openCount++;
      nodeCounts[item.nodeId] = (nodeCounts[item.nodeId] || 0) + 1;
    });

    let topNode = '--';
    let topNodeCount = 0;
    Object.entries(nodeCounts).forEach(([id, count]) => {
      if (count > topNodeCount) {
        topNode = id;
        topNodeCount = count;
      }
    });

    return {
      total: allAnomalies.length,
      criticalCount,
      openCount,
      topNode,
      topNodeCount
    };
  }, [allAnomalies]);

  const displayedAnomalies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = allAnomalies.filter((item) => {
      const matchNode = logNodeFilter === 'ALL' || item.nodeId === logNodeFilter;
      const matchSev = logSeverityFilter === 'ALL' || item.severity === logSeverityFilter;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'OPEN' && !item.resolved) ||
        (statusFilter === 'RESOLVED' && Boolean(item.resolved));
      const matchSearch =
        !q ||
        item.nodeId.toLowerCase().includes(q) ||
        item.metric.toLowerCase().includes(q) ||
        item.faultMode.toLowerCase().includes(q) ||
        item.observed.toLowerCase().includes(q);
      return matchNode && matchSev && matchStatus && matchSearch;
    });

    const factor = sortState.direction === 'ascending' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortState.key) {
        case 'timestamp':
          return factor * (Date.parse(a.isoTime || 0) - Date.parse(b.isoTime || 0));
        case 'nodeId':
          return factor * collator.compare(a.nodeId, b.nodeId);
        case 'metric':
          return factor * collator.compare(a.metric, b.metric);
        case 'zScore':
          return factor * (Math.abs(a.zScore) - Math.abs(b.zScore));
        case 'severity':
          return factor * ((SEVERITY_RANK[a.severity] || 0) - (SEVERITY_RANK[b.severity] || 0));
        case 'status':
          return factor * (Number(Boolean(a.resolved)) - Number(Boolean(b.resolved)));
        default:
          return 0;
      }
    });
  }, [allAnomalies, logNodeFilter, logSeverityFilter, statusFilter, searchQuery, sortState]);

  const handleSort = (key, label) => {
    const nextDirection =
      sortState.key === key && sortState.direction === 'ascending' ? 'descending' : 'ascending';
    setSortState({ key, direction: nextDirection });
    setSortStatusText(`Sorted by ${label}, ${nextDirection}, ${displayedAnomalies.length} rows`);
  };

  const renderSortHeader = (key, label) => {
    const isSorted = sortState.key === key;
    const ariaSort = isSorted ? sortState.direction : undefined;

    return (
      <th scope="col" aria-sort={ariaSort} className="p-0">
        <button
          type="button"
          onClick={() => handleSort(key, label)}
          aria-description="Sortable"
          className="w-full py-3 px-4 flex items-center gap-1.5 text-left uppercase font-mono text-xs text-slate-400 hover:text-white focus-visible:outline-2 focus-visible:outline-emerald-400 focus-visible:-outline-offset-2 transition-colors"
        >
          <span>{label}</span>
          <ArrowUpDown
            aria-hidden="true"
            className={`w-3 h-3 shrink-0 ${isSorted ? 'text-emerald-400' : 'text-slate-600'}`}
          />
        </button>
      </th>
    );
  };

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
            <span>Export .CSV</span>
          </button>
          <button
            onClick={onExportJSON}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export .JSON</span>
          </button>
          <button
            onClick={onImportJSON}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-slate-950 text-cyan-300 hover:bg-slate-800 border border-slate-700 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import .JSON</span>
          </button>
          <button
            onClick={onResolveAll}
            disabled={summary.openCount === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Resolve All</span>
          </button>
          <button
            onClick={onClearLogs}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono text-xs">
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
          <div className="text-slate-400 text-[11px]">TOTAL EVENTS</div>
          <div className="text-xl font-bold text-white mt-1">{summary.total}</div>
        </div>
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
          <div className="text-slate-400 text-[11px]">OPEN / UNRESOLVED</div>
          <div className="text-xl font-bold text-amber-400 mt-1">{summary.openCount}</div>
        </div>
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
          <div className="text-slate-400 text-[11px]">CRITICAL ALERTS</div>
          <div className="text-xl font-bold text-rose-400 mt-1">{summary.criticalCount}</div>
        </div>
        <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3">
          <div className="text-slate-400 text-[11px]">MOST AFFECTED NODE</div>
          <div className="text-sm font-bold text-emerald-400 mt-1.5 truncate">
            {summary.topNode}
            {summary.topNodeCount > 0 ? ` (${summary.topNodeCount})` : ''}
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Filter className="w-3.5 h-3.5 text-emerald-400" />
            Node:
          </span>
          {['ALL', ...Object.keys(nodes)].map((nodeKey) => (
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

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <label className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search fault, node, metric..."
              aria-label="Search anomaly log"
              className="pl-8 pr-3 py-1 bg-slate-950 border border-slate-800 rounded-md text-xs text-slate-200 focus:outline-none focus:border-emerald-500 w-48"
            />
          </label>

          <div className="flex items-center gap-1">
            {['ALL', 'WARNING', 'CRITICAL'].map((sev) => (
              <button
                key={sev}
                onClick={() => setLogSeverityFilter(sev)}
                className={`px-2 py-1 rounded-md border transition-colors ${
                  logSeverityFilter === sev
                    ? 'bg-slate-800 text-white border-slate-600 font-semibold'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            {['ALL', 'OPEN', 'RESOLVED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2 py-1 rounded-md border transition-colors ${
                  statusFilter === st
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 font-semibold'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p role="status" className="sr-only">
        {sortStatusText}
      </p>

      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className="overflow-x-auto border border-slate-800 rounded-xl focus-visible:outline-2 focus-visible:outline-emerald-400"
      >
        <table className="w-full min-w-[780px] text-left border-collapse text-xs font-mono">
          <caption id={captionId} className="sr-only">
            ESP32 anomaly audit events
          </caption>
          <thead>
            <tr className="bg-slate-950 text-slate-400 border-b border-slate-800 uppercase">
              {renderSortHeader('timestamp', 'Timestamp')}
              {renderSortHeader('nodeId', 'Node ID')}
              {renderSortHeader('metric', 'Metric')}
              <th scope="col" className="py-3 px-4">
                Observed
              </th>
              <th scope="col" className="py-3 px-4">
                Rolling Mean (μ)
              </th>
              {renderSortHeader('zScore', 'Z-Score')}
              <th scope="col" className="py-3 px-4">
                Fault Mode
              </th>
              {renderSortHeader('severity', 'Severity')}
              {renderSortHeader('status', 'Status')}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {displayedAnomalies.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-slate-500">
                  No anomaly events match the current filter. Inject a fault on the top bar to test detection!
                </td>
              </tr>
            ) : (
              displayedAnomalies.map((item) => (
                <tr
                  key={item.id}
                  className={`hover:bg-slate-800/40 transition-colors ${
                    item.resolved ? 'opacity-60' : ''
                  }`}
                >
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
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => onToggleResolve(item.id)}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                        item.resolved
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-slate-800 hover:text-slate-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-emerald-500/40 hover:text-emerald-300'
                      }`}
                    >
                      {item.resolved ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>RESOLVED</span>
                        </>
                      ) : (
                        <span>Resolve</span>
                      )}
                    </button>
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
