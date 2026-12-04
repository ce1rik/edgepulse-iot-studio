import { NODE_CONFIGS } from '../constants/nodes';
import { Check, Copy, Cpu, Download } from './Icons';

export default function FirmwareTab({
  fwConfig,
  setFwConfig,
  generatedFirmwareCode,
  copiedId,
  onCopy,
  onDownload
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="pb-3 border-b border-slate-800">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" />
            <span>ESP32 Pinout & Firmware Config</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Customize GPIO pins and endpoints to generate ready-to-flash Arduino / ESP-IDF C++ firmware with both USB Web Serial and Wi-Fi telemetry.
          </p>
        </div>

        <div className="space-y-3 text-xs font-mono">
          <div>
            <label className="block text-slate-400 mb-1">Target Node ID</label>
            <select
              value={fwConfig.nodeId}
              onChange={(e) => setFwConfig({ ...fwConfig, nodeId: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            >
              {Object.keys(NODE_CONFIGS).map((id) => (
                <option key={id} value={id}>
                  {id} — {NODE_CONFIGS[id].name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Wi-Fi SSID</label>
            <input
              type="text"
              value={fwConfig.wifiSsid}
              onChange={(e) => setFwConfig({ ...fwConfig, wifiSsid: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Supabase Project URL</label>
            <input
              type="text"
              value={fwConfig.supabaseUrl}
              onChange={(e) => setFwConfig({ ...fwConfig, supabaseUrl: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-slate-400 mb-1">DHT22 Data Pin</label>
              <input
                type="number"
                value={fwConfig.tempPin}
                onChange={(e) => setFwConfig({ ...fwConfig, tempPin: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ACS712 ADC Pin</label>
              <input
                type="number"
                value={fwConfig.currentPin}
                onChange={(e) => setFwConfig({ ...fwConfig, currentPin: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ZMPT101B ADC Pin</label>
              <input
                type="number"
                value={fwConfig.voltagePin}
                onChange={(e) => setFwConfig({ ...fwConfig, voltagePin: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-400"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Alert LED GPIO</label>
              <input
                type="number"
                value={fwConfig.statusLedPin}
                onChange={(e) => setFwConfig({ ...fwConfig, statusLedPin: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-slate-400 mb-1">Poll Interval (ms)</label>
              <input
                type="number"
                min="2000"
                step="500"
                value={fwConfig.intervalMs}
                onChange={(e) => setFwConfig({ ...fwConfig, intervalMs: Number(e.target.value) })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Edge Z-Threshold</label>
              <input
                type="number"
                step="0.1"
                value={fwConfig.zScoreAlertLimit}
                onChange={(e) =>
                  setFwConfig({ ...fwConfig, zScoreAlertLimit: Number(e.target.value) })
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-amber-400"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-8 bg-slate-900/70 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-800">
          <div>
            <span className="font-mono text-xs text-emerald-400 font-bold">
              edgepulse_node.ino
            </span>
            <p className="text-xs text-slate-400">
              Outputs newline-delimited JSON @ 115200 baud for Web Serial + HTTPS POST to Supabase
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onCopy(generatedFirmwareCode, 'fw')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            >
              {copiedId === 'fw' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Sketch</span>
                </>
              )}
            </button>
            <button
              onClick={() =>
                onDownload(
                  generatedFirmwareCode,
                  `${fwConfig.nodeId.toLowerCase()}_firmware.ino`,
                  'text/plain;charset=utf-8;'
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .ino</span>
            </button>
          </div>
        </div>

        <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-slate-300 overflow-x-auto max-h-[540px] leading-relaxed">
          {generatedFirmwareCode}
        </pre>
      </div>
    </div>
  );
}
