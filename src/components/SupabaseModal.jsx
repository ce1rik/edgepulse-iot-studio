import { useId, useState } from 'react';
import ModalDialog from './ModalDialog';
import { CheckCircle2, Cloud, Download, RefreshCw } from './Icons';

export default function SupabaseModal({
  open,
  onClose,
  config,
  onSaveConfig,
  syncStatus,
  onTestConnection,
  onPullHistory
}) {
  const titleId = useId();
  const [url, setUrl] = useState(config.url);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [autoPush, setAutoPush] = useState(config.autoPush);
  const [rememberKey, setRememberKey] = useState(config.rememberKey);
  const [busyAction, setBusyAction] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const handleSave = (e) => {
    e.preventDefault();
    onSaveConfig({
      url: url.trim(),
      apiKey: apiKey.trim(),
      autoPush,
      rememberKey
    });
    setFeedback({ type: 'ok', message: 'Supabase settings saved.' });
  };

  const handleTest = async () => {
    setBusyAction('test');
    setFeedback(null);
    try {
      await onTestConnection(url.trim(), apiKey.trim());
      onSaveConfig({ url: url.trim(), apiKey: apiKey.trim(), autoPush, rememberKey });
      setFeedback({ type: 'ok', message: 'Connected to telemetry_logs via PostgREST.' });
    } catch (err) {
      setFeedback({ type: 'err', message: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async () => {
    setBusyAction('pull');
    setFeedback(null);
    try {
      const count = await onPullHistory(url.trim(), apiKey.trim());
      setFeedback({
        type: 'ok',
        message:
          count > 0
            ? `Loaded ${count} telemetry rows from Supabase.`
            : 'Connected, but telemetry_logs has no rows yet.'
      });
    } catch (err) {
      setFeedback({ type: 'err', message: err.message });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Supabase Live Sync (PostgREST)"
      subtitle="Stream frames directly to your telemetry_logs table or pull recent records."
    >
      <form onSubmit={handleSave} className="space-y-4 text-xs font-mono">
        <div>
          <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-url`}>
            Project URL
          </label>
          <input
            id={`${titleId}-url`}
            type="url"
            autoFocus
            placeholder="https://your-project.supabase.co"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label className="block text-slate-400 mb-1" htmlFor={`${titleId}-key`}>
            Anon / Publishable API Key
          </label>
          <input
            id={`${titleId}-key`}
            type="password"
            placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="space-y-2 pt-1">
          <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPush}
              onChange={(e) => setAutoPush(e.target.checked)}
              className="accent-emerald-500 rounded"
            />
            <span>Push live frames to Supabase automatically</span>
          </label>
          <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberKey}
              onChange={(e) => setRememberKey(e.target.checked)}
              className="accent-emerald-500 rounded"
            />
            <span>Remember credentials in this browser (localStorage)</span>
          </label>
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 flex items-center justify-between text-[11px]">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              Status:{' '}
              <strong className={syncStatus.connected ? 'text-emerald-400' : 'text-slate-300'}>
                {syncStatus.connected ? 'CONNECTED' : 'IDLE'}
              </strong>
            </span>
          </span>
          <span className="text-slate-400">
            Pushed: <strong className="text-white">{syncStatus.pushedCount}</strong> rows
          </span>
        </div>

        {feedback && (
          <div
            className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            {feedback.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.message}</span>
          </div>
        )}

        {syncStatus.lastError && !feedback && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {syncStatus.lastError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{busyAction === 'test' ? 'Testing...' : 'Test'}</span>
            </button>
            <button
              type="button"
              onClick={handlePull}
              disabled={busyAction !== null}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 disabled:opacity-50 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{busyAction === 'pull' ? 'Pulling...' : 'Pull History'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors"
            >
              Save Settings
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
