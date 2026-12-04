import { useState } from 'react';
import { Send, Usb } from './Icons';

export default function SerialDrawer({
  serialConnected,
  baudRate,
  setBaudRate,
  connectUsbSerial,
  disconnectUsbSerial,
  serialError,
  setSerialError,
  serialConsoleLines,
  onClearConsole,
  customJsonPacket,
  setCustomJsonPacket,
  selectedNodeId,
  activeNodeCfg,
  zThreshold,
  ingestSerialLine,
  onSendCommand
}) {
  const [txInput, setTxInput] = useState('{"cmd":"PING"}');

  const handleTxSubmit = (e) => {
    e.preventDefault();
    if (!txInput.trim()) return;
    onSendCommand(txInput.trim());
  };
  return (
    <section className="bg-slate-950 border-b border-cyan-500/30 shadow-inner">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Usb className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-mono uppercase tracking-wider font-bold text-white">
                  Web Serial Hardware Bridge (UART / USB-CDC)
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    serialConnected
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'bg-slate-900 text-slate-400 border border-slate-800'
                  }`}
                >
                  {serialConnected ? 'CONNECTED TO COM PORT' : 'VIRTUAL EMULATOR FALLBACK'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Streams newline-delimited JSON packets from a physical ESP32 via Chrome/Edge{' '}
                <code className="text-cyan-300 font-mono">navigator.serial</code> or tests the parser with manual JSON frames below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-mono text-slate-400 flex items-center gap-1.5">
              <span>Baud:</span>
              <select
                value={baudRate}
                onChange={(e) => setBaudRate(Number(e.target.value))}
                disabled={serialConnected}
                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs font-mono text-slate-200"
              >
                <option value={9600}>9600</option>
                <option value={57600}>57600</option>
                <option value={115200}>115200</option>
                <option value={230400}>230400</option>
              </select>
            </label>

            {!serialConnected ? (
              <button
                onClick={connectUsbSerial}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
              >
                <Usb className="w-3.5 h-3.5" />
                <span>Select Serial Port</span>
              </button>
            ) : (
              <button
                onClick={disconnectUsbSerial}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 transition-colors"
              >
                <span>Close Port</span>
              </button>
            )}

            <button
              onClick={onClearConsole}
              className="px-2.5 py-1.5 rounded-lg text-xs font-mono text-slate-400 hover:text-slate-200 bg-slate-900 border border-slate-800"
            >
              Clear Log
            </button>
          </div>
        </div>

        {serialError && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-center justify-between gap-2">
            <span>{serialError}</span>
            <button
              onClick={() => setSerialError(null)}
              className="text-[11px] font-mono underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 font-mono text-xs h-36 overflow-y-auto space-y-1">
              {serialConsoleLines.length === 0 ? (
                <div className="text-slate-500 text-center py-10">
                  Waiting for incoming serial frames...
                </div>
              ) : (
                serialConsoleLines.map((line) => (
                  <div key={line.id} className="flex items-start gap-2 leading-relaxed">
                    <span className="text-slate-500 shrink-0">{line.time}</span>
                    <span
                      className={`px-1.5 rounded text-[10px] font-bold shrink-0 ${
                        line.type === 'RX'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : line.type === 'TX'
                          ? 'bg-amber-500/20 text-amber-300'
                          : line.type === 'ERR'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-cyan-500/20 text-cyan-300'
                      }`}
                    >
                      {line.type}
                    </span>
                    <span className="text-slate-200 break-all">{line.text}</span>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleTxSubmit}
              className="bg-slate-900/90 border border-slate-800 rounded-lg p-2 flex flex-wrap items-center gap-2 font-mono text-xs"
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSendCommand('{"cmd":"PING"}')}
                  className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 text-amber-300 border border-slate-800 transition-colors"
                >
                  PING
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendCommand(
                      JSON.stringify({ cmd: 'SET_THRESHOLD', z: Number(zThreshold.toFixed(2)) })
                    )
                  }
                  className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 text-amber-300 border border-slate-800 transition-colors"
                >
                  SYNC Z ({zThreshold.toFixed(1)}σ)
                </button>
                <button
                  type="button"
                  onClick={() => onSendCommand('{"cmd":"REBOOT"}')}
                  className="px-2 py-1 rounded bg-slate-950 hover:bg-rose-950/60 text-rose-300 border border-slate-800 transition-colors"
                >
                  REBOOT
                </button>
              </div>
              <input
                type="text"
                value={txInput}
                onChange={(e) => setTxInput(e.target.value)}
                placeholder='{"cmd":"PING"}'
                className="flex-1 min-w-[140px] bg-slate-950 border border-slate-800 rounded px-2.5 py-1 text-xs text-amber-200 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 font-semibold transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>Send TX</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 bg-slate-900/90 border border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-400 font-semibold">
                  Test Serial JSON Frame Injector
                </span>
                <button
                  onClick={() =>
                    setCustomJsonPacket(
                      JSON.stringify({
                        node_id: selectedNodeId,
                        temperature_c: Number(
                          (activeNodeCfg.nominalTemp + activeNodeCfg.tempStdBase * 4.2).toFixed(2)
                        ),
                        voltage_v: 226.8,
                        current_a: 1.15,
                        power_w: Number(
                          (activeNodeCfg.nominalPower + activeNodeCfg.powerStdBase * 3.8).toFixed(1)
                        ),
                        rssi_dbm: -53,
                        free_heap_kb: 245.6
                      })
                    )
                  }
                  className="text-[11px] font-mono text-slate-400 hover:text-emerald-400 underline"
                >
                  Load Spike Preset
                </button>
              </div>
              <textarea
                rows={3}
                value={customJsonPacket}
                onChange={(e) => setCustomJsonPacket(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs font-mono text-emerald-300 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              onClick={() => ingestSerialLine(customJsonPacket)}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-mono font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Inject JSON Frame into {selectedNodeId}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
