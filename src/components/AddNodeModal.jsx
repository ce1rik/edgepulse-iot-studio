import { useId, useState } from 'react';
import ModalDialog from './ModalDialog';

export default function AddNodeModal({ open, onClose, existingIds, onAddNode }) {
  const titleId = useId();
  const nextNumber = String(existingIds.length + 1).padStart(2, '0');
  const [nodeId, setNodeId] = useState(`ESP32-NODE-${nextNumber}`);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [nominalTemp, setNominalTemp] = useState(24.0);
  const [nominalPower, setNominalPower] = useState(320);
  const [nominalVoltage, setNominalVoltage] = useState(230);
  const [error, setError] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanedId = nodeId.trim().toUpperCase();
    if (!cleanedId) {
      setError('Node ID is required.');
      return;
    }
    if (existingIds.includes(cleanedId)) {
      setError(`${cleanedId} already exists.`);
      return;
    }

    const tempVal = Number(nominalTemp);
    const powerVal = Number(nominalPower);
    const voltVal = Number(nominalVoltage);
    if (!Number.isFinite(tempVal) || !Number.isFinite(powerVal) || !Number.isFinite(voltVal)) {
      setError('Nominal values must be valid numbers.');
      return;
    }

    const suffix = String(existingIds.length + 1).padStart(2, '0');
    onAddNode({
      id: cleanedId,
      name: name.trim() || `Custom Node ${suffix}`,
      location: location.trim() || `Zone ${existingIds.length + 1} — Custom Bay`,
      nominalTemp: tempVal,
      tempStdBase: 0.3,
      nominalPower: Math.max(10, powerVal),
      powerStdBase: Math.max(3, Number((powerVal * 0.025).toFixed(1))),
      nominalVoltage: Math.max(100, voltVal),
      baseRssi: -60,
      freeHeap: 244.0,
      mac: `24:6F:28:1A:9C:${suffix}`,
      firmware: 'v2.5.0-usb',
      isCustom: true
    });

    setError(null);
    setName('');
    setLocation('');
    setNodeId(`ESP32-NODE-${String(existingIds.length + 2).padStart(2, '0')}`);
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Add Custom ESP32 Node"
      subtitle="Register an extra hardware or emulated sensor node with its baseline calibration."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-mono">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-id`}>
              Node ID
            </label>
            <input
              id={`${titleId}-id`}
              type="text"
              autoFocus
              required
              value={nodeId}
              onChange={(e) => {
                setNodeId(e.target.value);
                setError(null);
              }}
              placeholder="ESP32-NODE-04"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-emerald-300 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-name`}>
              Display Name
            </label>
            <input
              id={`${titleId}-name`}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Solar Inverter Bank"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-loc`}>
            Zone / Location
          </label>
          <input
            id={`${titleId}-loc`}
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Zone 4 — Rooftop PV Room"
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-temp`}>
              Nominal °C
            </label>
            <input
              id={`${titleId}-temp`}
              type="number"
              step="0.5"
              value={nominalTemp}
              onChange={(e) => setNominalTemp(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-power`}>
              Nominal W
            </label>
            <input
              id={`${titleId}-power`}
              type="number"
              step="10"
              min="10"
              value={nominalPower}
              onChange={(e) => setNominalPower(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-volt`}>
              Line V
            </label>
            <input
              id={`${titleId}-volt`}
              type="number"
              step="1"
              min="100"
              value={nominalVoltage}
              onChange={(e) => setNominalVoltage(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
            />
          </div>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-lg font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
          >
            Add Node
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
