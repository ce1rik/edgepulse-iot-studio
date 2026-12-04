import { useState } from 'react';

const SVG_WIDTH = 860;
const SVG_HEIGHT = 300;
const PAD_LEFT = 52;
const PAD_RIGHT = 54;
const PAD_TOP = 24;
const PAD_BOTTOM = 34;
const PLOT_W = SVG_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = SVG_HEIGHT - PAD_TOP - PAD_BOTTOM;

export default function TelemetryChart({
  selectedNodeId,
  activeNodeCfg,
  activeSeries,
  latestPoint,
  tempStats,
  powerStats,
  tempOls,
  zThreshold,
  setZThreshold,
  windowSize,
  setWindowSize,
  chartMetric,
  setChartMetric,
  showOlsLine,
  setShowOlsLine
}) {
  const [hoverIndex, setHoverIndex] = useState(null);

  const tempBandLow = tempStats.mean - zThreshold * tempStats.std;
  const tempBandHigh = tempStats.mean + zThreshold * tempStats.std;
  const minTempY =
    Math.min(tempStats.min, tempBandLow, activeNodeCfg.nominalTemp - activeNodeCfg.tempStdBase * 4) - 0.6;
  const maxTempY =
    Math.max(tempStats.max, tempBandHigh, activeNodeCfg.nominalTemp + activeNodeCfg.tempStdBase * 4) + 0.6;

  const minPowerY =
    Math.min(powerStats.min, activeNodeCfg.nominalPower - activeNodeCfg.powerStdBase * 4) - 15;
  const maxPowerY =
    Math.max(powerStats.max, activeNodeCfg.nominalPower + activeNodeCfg.powerStdBase * 4) + 15;

  const getX = (index, total) => {
    if (total <= 1) return PAD_LEFT;
    return PAD_LEFT + (index / (total - 1)) * PLOT_W;
  };

  const getTempY = (val) => {
    const ratio = (val - minTempY) / Math.max(0.001, maxTempY - minTempY);
    return PAD_TOP + PLOT_H - Math.max(0, Math.min(1, ratio)) * PLOT_H;
  };

  const getPowerY = (val) => {
    const ratio = (val - minPowerY) / Math.max(0.001, maxPowerY - minPowerY);
    return PAD_TOP + PLOT_H - Math.max(0, Math.min(1, ratio)) * PLOT_H;
  };

  const tempPointsStr = activeSeries
    .map((pt, idx) => `${getX(idx, activeSeries.length).toFixed(1)},${getTempY(pt.temp).toFixed(1)}`)
    .join(' ');

  const powerPointsStr = activeSeries
    .map((pt, idx) => `${getX(idx, activeSeries.length).toFixed(1)},${getPowerY(pt.power).toFixed(1)}`)
    .join(' ');

  const olsPointsStr = tempOls.line
    .map((val, idx) => `${getX(idx, tempOls.line.length).toFixed(1)},${getTempY(val).toFixed(1)}`)
    .join(' ');

  const bandTopY = getTempY(tempBandHigh);
  const bandBottomY = getTempY(tempBandLow);
  const meanLineY = getTempY(tempStats.mean);

  const inspectedPoint =
    hoverIndex !== null && activeSeries[hoverIndex] ? activeSeries[hoverIndex] : latestPoint;

  return (
    <div className="lg:col-span-8 bg-slate-900/70 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white">
                Real-Time Telemetry & Rolling Confidence Envelope
              </h2>
              <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-slate-700">
                {selectedNodeId}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {activeNodeCfg.name} ({activeNodeCfg.location}) — Hover over chart to inspect sample frames
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs font-mono">
              {[
                { id: 'dual', label: 'Dual-Axis' },
                { id: 'temp', label: 'Temp Only' },
                { id: 'power', label: 'Power Only' }
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => setChartMetric(m.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    chartMetric === m.id
                      ? 'bg-slate-800 text-emerald-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => setShowOlsLine((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors ${
                showOlsLine
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  : 'bg-slate-950 text-slate-400 border-slate-800'
              }`}
            >
              OLS Trendline
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 py-3 text-xs font-mono border-b border-slate-800/60">
          <div className="flex flex-wrap items-center gap-4">
            {chartMetric !== 'power' && (
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
                Temp (°C)
              </span>
            )}
            {chartMetric !== 'temp' && (
              <span className="flex items-center gap-1.5 text-cyan-400">
                <span className="w-3 h-0.5 bg-cyan-400 inline-block" />
                Power (W)
              </span>
            )}
            {showOlsLine && chartMetric !== 'power' && (
              <span className="flex items-center gap-1.5 text-amber-400">
                <span className="w-3 h-0.5 border-b border-dashed border-amber-400 inline-block" />
                OLS Regression
              </span>
            )}
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="w-3 h-2 bg-emerald-500/15 border border-emerald-500/30 inline-block rounded-xs" />
              μ ± {zThreshold.toFixed(1)}σ Band
            </span>
            <span className="flex items-center gap-1.5 text-rose-400">
              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
              |Z| ≥ {zThreshold.toFixed(1)} Anomaly
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 text-slate-400">
              <span>N:</span>
              {[20, 40, 60].map((size) => (
                <button
                  key={size}
                  onClick={() => setWindowSize(size)}
                  className={`px-1.5 py-0.5 rounded transition-colors ${
                    windowSize === size
                      ? 'bg-slate-800 text-emerald-400 font-semibold border border-slate-700'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="text-slate-400">Z:</label>
              <input
                type="range"
                min="1.5"
                max="3.5"
                step="0.1"
                value={zThreshold}
                onChange={(e) => setZThreshold(parseFloat(e.target.value))}
                className="w-20 sm:w-24 accent-emerald-500 cursor-pointer"
              />
              <span className="text-emerald-400 font-bold">{zThreshold.toFixed(1)}σ</span>
            </div>
          </div>
        </div>

        <div className="relative mt-3 select-none">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-64 sm:h-72 overflow-visible"
            onMouseLeave={() => setHoverIndex(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((step, i) => {
              const yPos = PAD_TOP + step * PLOT_H;
              const tempLabel = (maxTempY - step * (maxTempY - minTempY)).toFixed(1);
              const powerLabel = (maxPowerY - step * (maxPowerY - minPowerY)).toFixed(0);
              return (
                <g key={i}>
                  <line
                    x1={PAD_LEFT}
                    y1={yPos}
                    x2={SVG_WIDTH - PAD_RIGHT}
                    y2={yPos}
                    stroke="#1e293b"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  {chartMetric !== 'power' && (
                    <text
                      x={PAD_LEFT - 8}
                      y={yPos + 4}
                      textAnchor="end"
                      className="fill-emerald-400/80 text-[10px] font-mono"
                    >
                      {tempLabel}°
                    </text>
                  )}
                  {chartMetric !== 'temp' && (
                    <text
                      x={SVG_WIDTH - PAD_RIGHT + 8}
                      y={yPos + 4}
                      textAnchor="start"
                      className="fill-cyan-400/80 text-[10px] font-mono"
                    >
                      {powerLabel}W
                    </text>
                  )}
                </g>
              );
            })}

            {chartMetric !== 'power' && (
              <>
                <rect
                  x={PAD_LEFT}
                  y={Math.min(bandTopY, bandBottomY)}
                  width={PLOT_W}
                  height={Math.max(2, Math.abs(bandBottomY - bandTopY))}
                  fill="#10b981"
                  fillOpacity="0.09"
                  stroke="#10b981"
                  strokeOpacity="0.25"
                  strokeDasharray="3 3"
                />
                <line
                  x1={PAD_LEFT}
                  y1={meanLineY}
                  x2={SVG_WIDTH - PAD_RIGHT}
                  y2={meanLineY}
                  stroke="#10b981"
                  strokeOpacity="0.35"
                  strokeDasharray="2 4"
                  strokeWidth="1"
                />
              </>
            )}

            {chartMetric !== 'temp' && activeSeries.length > 1 && (
              <polyline
                fill="none"
                stroke="#22d3ee"
                strokeWidth="1.8"
                strokeOpacity="0.85"
                points={powerPointsStr}
              />
            )}

            {chartMetric !== 'power' && activeSeries.length > 1 && (
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2.5"
                points={tempPointsStr}
              />
            )}

            {showOlsLine && chartMetric !== 'power' && tempOls.line.length > 1 && (
              <polyline
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.8"
                strokeDasharray="6 4"
                points={olsPointsStr}
              />
            )}

            {activeSeries.map((pt, idx) => {
              const cx = getX(idx, activeSeries.length);
              const cyTemp = getTempY(pt.temp);
              const cyPower = getPowerY(pt.power);
              const isAnom = pt.maxAbsZ >= zThreshold;

              return (
                <g key={pt.seq}>
                  {isAnom && (
                    <>
                      <circle
                        cx={cx}
                        cy={chartMetric === 'power' ? cyPower : cyTemp}
                        r="6"
                        fill="#f43f5e"
                        fillOpacity="0.25"
                      />
                      <circle
                        cx={cx}
                        cy={chartMetric === 'power' ? cyPower : cyTemp}
                        r="3.5"
                        fill="#f43f5e"
                        stroke="#0f172a"
                        strokeWidth="1.5"
                      />
                    </>
                  )}

                  {hoverIndex === idx && (
                    <>
                      <line
                        x1={cx}
                        y1={PAD_TOP}
                        x2={cx}
                        y2={PAD_TOP + PLOT_H}
                        stroke="#94a3b8"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                      />
                      {chartMetric !== 'power' && (
                        <circle
                          cx={cx}
                          cy={cyTemp}
                          r="4.5"
                          fill="#10b981"
                          stroke="#020617"
                          strokeWidth="2"
                        />
                      )}
                      {chartMetric !== 'temp' && (
                        <circle
                          cx={cx}
                          cy={cyPower}
                          r="4"
                          fill="#22d3ee"
                          stroke="#020617"
                          strokeWidth="2"
                        />
                      )}
                    </>
                  )}

                  <rect
                    x={cx - PLOT_W / Math.max(2, activeSeries.length) / 2}
                    y={PAD_TOP}
                    width={PLOT_W / Math.max(2, activeSeries.length)}
                    height={PLOT_H}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoverIndex(idx)}
                  />
                </g>
              );
            })}

            {activeSeries.map((pt, idx) => {
              if (idx % 8 !== 0 && idx !== activeSeries.length - 1) return null;
              const xPos = getX(idx, activeSeries.length);
              return (
                <text
                  key={`lbl-${pt.seq}`}
                  x={xPos}
                  y={SVG_HEIGHT - 8}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {pt.timeLabel}
                </text>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono bg-slate-950/60 px-3 py-2 rounded-lg">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">
            {hoverIndex !== null ? 'INSPECTING SAMPLE:' : 'LATEST PACKET:'}
          </span>
          <span className="text-white font-semibold">
            #{inspectedPoint.seq} ({inspectedPoint.timeLabel})
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-emerald-400">
            Temp: <strong>{inspectedPoint.temp?.toFixed(2)}°C</strong> (Z={inspectedPoint.tempZ}σ)
          </span>
          <span className="text-cyan-400">
            Power: <strong>{inspectedPoint.power?.toFixed(1)}W</strong> ({inspectedPoint.voltage?.toFixed(1)}V)
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
              (inspectedPoint.maxAbsZ || 0) >= zThreshold
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {inspectedPoint.faultMode || 'NOMINAL'}
          </span>
        </div>
      </div>
    </div>
  );
}
