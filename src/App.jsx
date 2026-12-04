import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { NODE_CONFIGS, WINDOW_SIZE } from './constants/nodes';
import {
  gaussianRandom,
  formatTimeLabel,
  generateInitialHistory,
  generateNodeHistory,
  createInitialAnomalyLogs,
  computeStats,
  computeOLS,
  evaluateTelemetryFrame
} from './utils/analytics';
import { generateFirmwareCode, generateSupabaseSchema } from './utils/generators';
import { playCriticalBeep } from './utils/audioAlert';
import {
  fetchRecentTelemetry,
  pushTelemetryPoints,
  testSupabaseConnection
} from './utils/supabaseClient';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileJson,
  FileSpreadsheet,
  Flame,
  Gauge,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Server,
  ShieldAlert,
  Sliders,
  Terminal,
  TrendingDown,
  TrendingUp,
  Upload,
  Usb,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap
} from './components/Icons';
import SerialDrawer from './components/SerialDrawer';
import TelemetryChart from './components/TelemetryChart';
import NodeSparkline from './components/NodeSparkline';
import AnomalyLogTab from './components/AnomalyLogTab';
import FirmwareTab from './components/FirmwareTab';
import SchemaTab from './components/SchemaTab';
import SupabaseModal from './components/SupabaseModal';
import AddNodeModal from './components/AddNodeModal';

const SUPABASE_STORAGE_KEY = 'edgepulse_supabase_v1';
const CUSTOM_NODES_STORAGE_KEY = 'edgepulse_custom_nodes_v1';
const MAX_HISTORY_POINTS = 60;

function loadInitialNodes() {
  try {
    const raw = localStorage.getItem(CUSTOM_NODES_STORAGE_KEY);
    if (!raw) return { ...NODE_CONFIGS };
    const customNodes = JSON.parse(raw);
    if (!customNodes || typeof customNodes !== 'object') return { ...NODE_CONFIGS };
    return { ...NODE_CONFIGS, ...customNodes };
  } catch {
    return { ...NODE_CONFIGS };
  }
}

function loadSavedSupabaseConfig() {
  try {
    const raw = localStorage.getItem(SUPABASE_STORAGE_KEY);
    if (!raw) {
      return { url: '', apiKey: '', autoPush: false, rememberKey: false };
    }
    const parsed = JSON.parse(raw);
    return {
      url: parsed.url || '',
      apiKey: parsed.apiKey || '',
      autoPush: Boolean(parsed.autoPush),
      rememberKey: true
    };
  } catch {
    return { url: '', apiKey: '', autoPush: false, rememberKey: false };
  }
}

export default function App() {
  const [nodes, setNodes] = useState(() => loadInitialNodes());
  const nodesRef = useRef(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedNodeId, setSelectedNodeId] = useState('ESP32-NODE-01');
  const [isRunning, setIsRunning] = useState(true);
  const [sampleRateMs, setSampleRateMs] = useState(500);
  const [windowSize, setWindowSize] = useState(WINDOW_SIZE);
  const [zThreshold, setZThreshold] = useState(2.2);
  const [showOlsLine, setShowOlsLine] = useState(true);
  const [chartMetric, setChartMetric] = useState('dual');
  const [soundAlerts, setSoundAlerts] = useState(false);
  const soundAlertsRef = useRef(soundAlerts);
  useEffect(() => {
    soundAlertsRef.current = soundAlerts;
  }, [soundAlerts]);
  const [showAddNodeModal, setShowAddNodeModal] = useState(false);

  // Web Serial API & console state
  const [serialConnected, setSerialConnected] = useState(false);
  const [baudRate, setBaudRate] = useState(115200);
  const [showSerialDrawer, setShowSerialDrawer] = useState(false);
  const [serialError, setSerialError] = useState(null);
  const [serialPacketCount, setSerialPacketCount] = useState(0);
  const [customJsonPacket, setCustomJsonPacket] = useState(
    '{"node_id":"ESP32-NODE-01","temperature_c":9.85,"voltage_v":227.4,"current_a":0.96,"power_w":218.3,"rssi_dbm":-55,"free_heap_kb":246.2}'
  );
  const [serialConsoleLines, setSerialConsoleLines] = useState(() => [
    {
      id: 'SER-INIT-1',
      time: formatTimeLabel(new Date()),
      type: 'SYS',
      text: '[EdgePulse] Web Serial bridge initialized. Ready for USB UART @ 115200 baud or manual JSON packet injection.'
    }
  ]);

  const serialPortRef = useRef(null);
  const serialReaderRef = useRef(null);
  const keepReadingRef = useRef(false);
  const importInputRef = useRef(null);
  const selectedNodeRef = useRef(selectedNodeId);
  useEffect(() => {
    selectedNodeRef.current = selectedNodeId;
  }, [selectedNodeId]);

  const [nodeFaults, setNodeFaults] = useState(() => {
    const initial = {};
    Object.keys(loadInitialNodes()).forEach((id) => {
      initial[id] = { mode: 'NOMINAL', intensity: 0 };
    });
    return initial;
  });

  const [telemetryByNode, setTelemetryByNode] = useState(() =>
    generateInitialHistory(loadInitialNodes())
  );
  const telemetryRef = useRef(telemetryByNode);
  useEffect(() => {
    telemetryRef.current = telemetryByNode;
  }, [telemetryByNode]);

  const [anomalyLogs, setAnomalyLogs] = useState(() => createInitialAnomalyLogs());

  const [logNodeFilter, setLogNodeFilter] = useState('ALL');
  const [logSeverityFilter, setLogSeverityFilter] = useState('ALL');

  const [fwConfig, setFwConfig] = useState({
    nodeId: 'ESP32-NODE-01',
    wifiSsid: 'Engineering_Lab_IoT',
    supabaseUrl: 'https://xyzcompany.supabase.co',
    tempPin: 4,
    currentPin: 34,
    voltagePin: 35,
    statusLedPin: 2,
    intervalMs: 2000,
    zScoreAlertLimit: 2.2
  });

  const [copiedId, setCopiedId] = useState(null);
  const [exportToast, setExportToast] = useState(null);

  const [showSupabaseModal, setShowSupabaseModal] = useState(false);
  const [supabaseConfig, setSupabaseConfig] = useState(() => loadSavedSupabaseConfig());
  const [supabaseSync, setSupabaseSync] = useState({
    connected: false,
    pushedCount: 0,
    lastError: null
  });
  const supabaseConfigRef = useRef(supabaseConfig);
  useEffect(() => {
    supabaseConfigRef.current = supabaseConfig;
  }, [supabaseConfig]);
  const pendingPushRef = useRef([]);

  const faultRef = useRef(nodeFaults);
  useEffect(() => {
    faultRef.current = nodeFaults;
  }, [nodeFaults]);

  const zThresholdRef = useRef(zThreshold);
  useEffect(() => {
    zThresholdRef.current = zThreshold;
  }, [zThreshold]);

  // Batch-flush queued frames to Supabase every 2s when auto-push is enabled
  useEffect(() => {
    if (!supabaseConfig.autoPush || !supabaseConfig.url || !supabaseConfig.apiKey) return;

    const flushTimer = setInterval(async () => {
      if (pendingPushRef.current.length === 0) return;
      const batch = pendingPushRef.current.splice(0, 30);
      try {
        const pushed = await pushTelemetryPoints(
          supabaseConfigRef.current.url,
          supabaseConfigRef.current.apiKey,
          batch
        );
        setSupabaseSync((prev) => ({
          connected: true,
          pushedCount: prev.pushedCount + pushed,
          lastError: null
        }));
      } catch (err) {
        setSupabaseSync((prev) => ({
          ...prev,
          connected: false,
          lastError: err.message
        }));
      }
    }, 2000);

    return () => clearInterval(flushTimer);
  }, [supabaseConfig.autoPush, supabaseConfig.url, supabaseConfig.apiKey]);

  const handleSaveSupabaseConfig = useCallback((nextCfg) => {
    setSupabaseConfig(nextCfg);
    if (nextCfg.url) {
      setFwConfig((prev) => ({ ...prev, supabaseUrl: nextCfg.url }));
    }
    try {
      if (nextCfg.rememberKey) {
        localStorage.setItem(SUPABASE_STORAGE_KEY, JSON.stringify(nextCfg));
      } else {
        localStorage.removeItem(SUPABASE_STORAGE_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleTestSupabase = useCallback(async (url, apiKey) => {
    await testSupabaseConnection(url, apiKey);
    setSupabaseSync((prev) => ({ ...prev, connected: true, lastError: null }));
  }, []);

  const handlePullSupabaseHistory = useCallback(async (url, apiKey) => {
    const rows = await fetchRecentTelemetry(url, apiKey, 120);
    if (!Array.isArray(rows) || rows.length === 0) {
      setSupabaseSync((prev) => ({ ...prev, connected: true, lastError: null }));
      return 0;
    }

    const currentNodes = nodesRef.current;
    const grouped = {};
    [...rows].reverse().forEach((row) => {
      const nodeId = row.node_id;
      if (!currentNodes[nodeId]) return;
      const cfg = currentNodes[nodeId];
      const ts = new Date(row.created_at || Date.now());
      const temp = Number(row.temperature_c ?? cfg.nominalTemp);
      const power = Number(row.power_w ?? cfg.nominalPower);
      const voltage = Number(row.voltage_v ?? cfg.nominalVoltage);
      const current = Number(row.current_a ?? power / Math.max(100, voltage));
      const z = Number(row.z_score ?? 0);

      if (!grouped[nodeId]) grouped[nodeId] = [];
      grouped[nodeId].push({
        seq: Number(row.seq || grouped[nodeId].length + 1),
        timestamp: ts.toISOString(),
        timeLabel: formatTimeLabel(ts),
        nodeId,
        temp,
        power,
        voltage,
        current,
        tempMean: Number(row.rolling_mean ?? cfg.nominalTemp),
        tempStd: cfg.tempStdBase,
        powerMean: cfg.nominalPower,
        powerStd: cfg.powerStdBase,
        tempZ: z,
        powerZ: 0,
        maxAbsZ: Math.abs(z),
        isAnomaly: Boolean(row.is_anomaly),
        faultMode: 'SUPABASE',
        rssi: Number(row.rssi_dbm ?? cfg.baseRssi),
        heapKB: Number(row.free_heap_kb ?? cfg.freeHeap)
      });
    });

    const nextHistory = { ...telemetryRef.current };
    Object.entries(grouped).forEach(([nodeId, pts]) => {
      nextHistory[nodeId] = pts.slice(-MAX_HISTORY_POINTS);
    });
    telemetryRef.current = nextHistory;
    setTelemetryByNode(nextHistory);
    setSupabaseSync((prev) => ({ ...prev, connected: true, lastError: null }));
    return rows.length;
  }, []);

  const persistCustomNodes = useCallback((nextNodes) => {
    const customOnly = {};
    Object.entries(nextNodes).forEach(([id, cfg]) => {
      if (cfg.isCustom) customOnly[id] = cfg;
    });
    try {
      localStorage.setItem(CUSTOM_NODES_STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleAddNode = useCallback(
    (nodeCfg) => {
      const nextNodes = { ...nodesRef.current, [nodeCfg.id]: nodeCfg };
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      persistCustomNodes(nextNodes);

      const nextHistory = {
        ...telemetryRef.current,
        [nodeCfg.id]: generateNodeHistory(nodeCfg, 35)
      };
      telemetryRef.current = nextHistory;
      setTelemetryByNode(nextHistory);

      setNodeFaults((prev) => ({
        ...prev,
        [nodeCfg.id]: { mode: 'NOMINAL', intensity: 0 }
      }));
      setSelectedNodeId(nodeCfg.id);
      setFwConfig((prev) => ({ ...prev, nodeId: nodeCfg.id }));
    },
    [persistCustomNodes]
  );

  const handleRemoveNode = useCallback(
    (nodeId) => {
      const current = nodesRef.current;
      if (!current[nodeId]?.isCustom) return;

      const nextNodes = { ...current };
      delete nextNodes[nodeId];
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      persistCustomNodes(nextNodes);

      const nextHistory = { ...telemetryRef.current };
      delete nextHistory[nodeId];
      telemetryRef.current = nextHistory;
      setTelemetryByNode(nextHistory);

      setNodeFaults((prev) => {
        const next = { ...prev };
        delete next[nodeId];
        return next;
      });

      if (selectedNodeRef.current === nodeId) {
        const fallbackId = Object.keys(nextNodes)[0] || 'ESP32-NODE-01';
        setSelectedNodeId(fallbackId);
        setFwConfig((prev) => ({ ...prev, nodeId: fallbackId }));
      }
    },
    [persistCustomNodes]
  );

  // Keyboard shortcuts: Space (pause/resume), 1-9 (switch node), M (serial monitor)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (document.querySelector('dialog[open]')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsRunning((r) => !r);
      } else if (e.key === 'm' || e.key === 'M') {
        setShowSerialDrawer((s) => !s);
      } else if (/^[1-9]$/.test(e.key)) {
        const ids = Object.keys(nodesRef.current);
        const idx = Number(e.key) - 1;
        if (ids[idx]) {
          setSelectedNodeId(ids[idx]);
          setFwConfig((prev) => ({ ...prev, nodeId: ids[idx] }));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Clean up any open Web Serial connection on unmount
  useEffect(() => {
    return () => {
      keepReadingRef.current = false;
      if (serialReaderRef.current) {
        serialReaderRef.current.cancel().catch(() => {});
      }
      if (serialPortRef.current) {
        serialPortRef.current.close().catch(() => {});
      }
    };
  }, []);

  const triggerFault = useCallback(
    (mode) => {
      setNodeFaults((prev) => ({
        ...prev,
        [selectedNodeId]: {
          mode,
          intensity: mode === 'NOMINAL' ? 0 : 1
        }
      }));
    },
    [selectedNodeId]
  );

  const appendSerialConsole = useCallback((type, text) => {
    const time = formatTimeLabel(new Date());
    setSerialConsoleLines((prev) => [
      ...prev.slice(-79),
      { id: `SER-${Date.now()}-${Math.random()}`, time, type, text }
    ]);
  }, []);

  const ingestSerialLine = useCallback(
    (rawLine) => {
      const trimmed = (rawLine || '').trim();
      if (!trimmed) return;

      appendSerialConsole('RX', trimmed);
      if (!trimmed.startsWith('{')) return;

      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.ack) {
          return;
        }
        const currentNodes = nodesRef.current;
        const targetNodeId =
          parsed.node_id && currentNodes[parsed.node_id]
            ? parsed.node_id
            : selectedNodeRef.current;

        const cfg = currentNodes[targetNodeId];
        if (!cfg) return;
        const prevHistory = telemetryRef.current;
        const nodeHistory = prevHistory[targetNodeId] || [];

        const temp = parsed.temperature_c ?? parsed.temp ?? cfg.nominalTemp;
        const voltage = parsed.voltage_v ?? parsed.voltage ?? cfg.nominalVoltage;
        const power =
          parsed.power_w ??
          parsed.power ??
          (parsed.current_a ? voltage * parsed.current_a : cfg.nominalPower);

        const { point, anomaly } = evaluateTelemetryFrame({
          nodeId: targetNodeId,
          nodeCfg: cfg,
          nodeHistory,
          reading: {
            seq: parsed.seq,
            temp,
            voltage,
            power,
            current: parsed.current_a,
            rssi: parsed.rssi_dbm ?? cfg.baseRssi,
            heapKB: parsed.free_heap_kb ?? cfg.freeHeap
          },
          faultMode: 'USB_SERIAL',
          threshold: zThresholdRef.current,
          now: new Date(),
          idPrefix: 'ANOM-USB'
        });

        const nextHistory = {
          ...prevHistory,
          [targetNodeId]: [...nodeHistory.slice(-(MAX_HISTORY_POINTS - 1)), point]
        };
        telemetryRef.current = nextHistory;
        setTelemetryByNode(nextHistory);

        if (supabaseConfigRef.current.autoPush) {
          pendingPushRef.current.push(point);
        }

        setSerialPacketCount((c) => c + 1);
        if (anomaly) {
          if (soundAlertsRef.current && anomaly.severity === 'CRITICAL') {
            playCriticalBeep();
          }
          setAnomalyLogs((prev) => [anomaly, ...prev].slice(0, 120));
        }
      } catch (err) {
        appendSerialConsole('ERR', `Malformed JSON frame: ${err.message}`);
      }
    },
    [appendSerialConsole]
  );

  const disconnectUsbSerial = useCallback(async () => {
    keepReadingRef.current = false;
    try {
      if (serialReaderRef.current) {
        await serialReaderRef.current.cancel();
        serialReaderRef.current.releaseLock();
        serialReaderRef.current = null;
      }
      if (serialPortRef.current) {
        await serialPortRef.current.close();
        serialPortRef.current = null;
      }
    } catch (err) {
      appendSerialConsole('ERR', `Port close warning: ${err.message}`);
    } finally {
      setSerialConnected(false);
      appendSerialConsole('SYS', 'Disconnected from USB Serial port. Reverted to Virtual Emulator.');
    }
  }, [appendSerialConsole]);

  const connectUsbSerial = useCallback(async () => {
    setSerialError(null);
    setShowSerialDrawer(true);

    if (typeof navigator === 'undefined' || !('serial' in navigator)) {
      const msg =
        'Web Serial API is not available in this browser context. Use Chrome or Edge on desktop (HTTPS or localhost), or test below with the Manual JSON Packet Injector.';
      setSerialError(msg);
      appendSerialConsole('ERR', msg);
      return;
    }

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: Number(baudRate) || 115200 });

      serialPortRef.current = port;
      keepReadingRef.current = true;
      setSerialConnected(true);
      appendSerialConsole(
        'SYS',
        `Connected to physical ESP32 over USB Serial (${baudRate} baud). Virtual emulator paused for ${selectedNodeRef.current}.`
      );

      const decoder = new TextDecoder();
      let lineBuffer = '';

      while (port.readable && keepReadingRef.current) {
        const reader = port.readable.getReader();
        serialReaderRef.current = reader;
        try {
          while (keepReadingRef.current) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              lineBuffer += decoder.decode(value, { stream: true });
              const lines = lineBuffer.split(/\r?\n/);
              lineBuffer = lines.pop() || '';
              for (const line of lines) {
                ingestSerialLine(line);
              }
            }
          }
        } catch (readErr) {
          if (keepReadingRef.current) {
            appendSerialConsole('ERR', `Serial read interrupted: ${readErr.message}`);
          }
        } finally {
          reader.releaseLock();
          serialReaderRef.current = null;
        }
      }
    } catch (err) {
      setSerialError(err.message || 'Serial connection cancelled or failed.');
      appendSerialConsole('ERR', `USB connection failed: ${err.message}`);
      setSerialConnected(false);
    }
  }, [baudRate, appendSerialConsole, ingestSerialLine]);

  const sendSerialCommand = useCallback(
    async (commandText) => {
      const payload = (commandText || '').trim();
      if (!payload) return;

      appendSerialConsole('TX', payload);

      const port = serialPortRef.current;
      if (!port || !port.writable) {
        appendSerialConsole(
          'SYS',
          'No physical COM port open — command logged locally. Connect an ESP32 over USB to transmit.'
        );
        return;
      }

      const writer = port.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode(`${payload}\n`));
      } catch (err) {
        appendSerialConsole('ERR', `TX write failed: ${err.message}`);
      } finally {
        writer.releaseLock();
      }
    },
    [appendSerialConsole]
  );

  useEffect(() => {
    if (!isRunning) return;

    const timer = setInterval(() => {
      const now = new Date();
      const prevHistory = telemetryRef.current;
      const updatedHistory = { ...prevHistory };
      const newAnomalies = [];

      const currentNodes = nodesRef.current;
      Object.keys(currentNodes).forEach((nodeId) => {
        if (serialConnected && nodeId === selectedNodeRef.current) {
          return;
        }

        const cfg = currentNodes[nodeId];
        const nodeHistory = prevHistory[nodeId] || [];
        const lastPoint = nodeHistory[nodeHistory.length - 1];
        const currentFault = faultRef.current[nodeId] || { mode: 'NOMINAL', intensity: 0 };

        let nextTemp = gaussianRandom(cfg.nominalTemp, cfg.tempStdBase);
        let nextVoltage = gaussianRandom(cfg.nominalVoltage, 0.7);
        let nextPower = gaussianRandom(cfg.nominalPower, cfg.powerStdBase);

        if (currentFault.mode === 'THERMAL_SPIKE') {
          const prevTempOffset = Math.max(0, (lastPoint?.temp || cfg.nominalTemp) - cfg.nominalTemp);
          const rampedOffset = Math.min(
            cfg.tempStdBase * 6.5,
            prevTempOffset + cfg.tempStdBase * 0.85
          );
          nextTemp = cfg.nominalTemp + rampedOffset + gaussianRandom(0, cfg.tempStdBase * 0.5);
          nextPower = cfg.nominalPower + rampedOffset * 12 + gaussianRandom(0, cfg.powerStdBase);
        } else if (currentFault.mode === 'VOLTAGE_SAG') {
          nextVoltage = gaussianRandom(194.5, 2.1);
          nextPower =
            cfg.nominalPower + cfg.powerStdBase * 4.2 + gaussianRandom(0, cfg.powerStdBase * 0.8);
          nextTemp =
            cfg.nominalTemp + cfg.tempStdBase * 1.4 + gaussianRandom(0, cfg.tempStdBase * 0.4);
        } else if (currentFault.mode === 'SENSOR_NOISE') {
          nextTemp = gaussianRandom(cfg.nominalTemp, cfg.tempStdBase * 3.8);
          nextPower = gaussianRandom(cfg.nominalPower, cfg.powerStdBase * 3.6);
          nextVoltage = gaussianRandom(cfg.nominalVoltage, 4.5);
        } else if (lastPoint && Math.abs(lastPoint.temp - cfg.nominalTemp) > cfg.tempStdBase * 2) {
          nextTemp =
            lastPoint.temp * 0.55 + cfg.nominalTemp * 0.45 + gaussianRandom(0, cfg.tempStdBase * 0.3);
        }

        const { point, anomaly } = evaluateTelemetryFrame({
          nodeId,
          nodeCfg: cfg,
          nodeHistory,
          reading: {
            temp: nextTemp,
            voltage: nextVoltage,
            power: nextPower,
            rssi: Math.round(gaussianRandom(cfg.baseRssi, 1.5)),
            heapKB: cfg.freeHeap + gaussianRandom(0, 0.9)
          },
          faultMode: currentFault.mode,
          threshold: zThresholdRef.current,
          now
        });

        updatedHistory[nodeId] = [...nodeHistory.slice(-(MAX_HISTORY_POINTS - 1)), point];
        if (supabaseConfigRef.current.autoPush) {
          pendingPushRef.current.push(point);
        }
        if (anomaly) {
          newAnomalies.push(anomaly);
        }
      });

      telemetryRef.current = updatedHistory;
      setTelemetryByNode(updatedHistory);

      if (newAnomalies.length > 0) {
        if (
          soundAlertsRef.current &&
          newAnomalies.some((item) => item.severity === 'CRITICAL')
        ) {
          playCriticalBeep();
        }
        setAnomalyLogs((prev) => [...newAnomalies, ...prev].slice(0, 120));
      }
    }, sampleRateMs);

    return () => clearInterval(timer);
  }, [isRunning, sampleRateMs, serialConnected]);

  const activeNodeCfg = nodes[selectedNodeId] || Object.values(nodes)[0];
  const activeSeries = useMemo(
    () => (telemetryByNode[selectedNodeId] ?? []).slice(-windowSize),
    [telemetryByNode, selectedNodeId, windowSize]
  );
  const latestPoint = activeSeries[activeSeries.length - 1] || {};
  const activeFault = nodeFaults[selectedNodeId]?.mode || 'NOMINAL';

  const tempValues = useMemo(() => activeSeries.map((d) => d.temp), [activeSeries]);
  const powerValues = useMemo(() => activeSeries.map((d) => d.power), [activeSeries]);

  const tempStats = useMemo(
    () => computeStats(tempValues, activeNodeCfg.nominalTemp, activeNodeCfg.tempStdBase),
    [tempValues, activeNodeCfg]
  );
  const powerStats = useMemo(
    () => computeStats(powerValues, activeNodeCfg.nominalPower, activeNodeCfg.powerStdBase),
    [powerValues, activeNodeCfg]
  );

  const tempOls = useMemo(
    () => computeOLS(tempValues, sampleRateMs),
    [tempValues, sampleRateMs]
  );

  const handleToggleAnomalyResolved = useCallback((id) => {
    setAnomalyLogs((prev) =>
      prev.map((item) => (item.id === id ? { ...item, resolved: !item.resolved } : item))
    );
  }, []);

  const handleResolveAllAnomalies = useCallback(() => {
    setAnomalyLogs((prev) => prev.map((item) => ({ ...item, resolved: true })));
  }, []);

  const openAnomalyCount = useMemo(
    () => anomalyLogs.filter((item) => !item.resolved).length,
    [anomalyLogs]
  );

  const generatedFirmwareCode = useMemo(() => generateFirmwareCode(fwConfig), [fwConfig]);
  const supabaseSchemaCode = useMemo(() => generateSupabaseSchema(zThreshold), [zThreshold]);

  const handleCopyText = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2200);
  };

  const triggerFileDownload = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportToast(`Exported ${filename}`);
    setTimeout(() => setExportToast(null), 3000);
  };

  const handleExportTelemetryCSV = () => {
    const allRows = Object.values(telemetryByNode).flat();
    const headers = [
      'seq',
      'timestamp',
      'node_id',
      'temperature_c',
      'power_w',
      'voltage_v',
      'current_a',
      'temp_rolling_mean',
      'temp_rolling_std',
      'temp_z_score',
      'power_z_score',
      'is_anomaly',
      'fault_mode',
      'rssi_dbm',
      'free_heap_kb'
    ];
    const csvLines = [
      headers.join(','),
      ...allRows.map((r) =>
        [
          r.seq,
          r.timestamp,
          r.nodeId,
          r.temp,
          r.power,
          r.voltage,
          r.current,
          r.tempMean,
          r.tempStd,
          r.tempZ,
          r.powerZ,
          r.isAnomaly,
          r.faultMode,
          r.rssi,
          r.heapKB
        ].join(',')
      )
    ];
    triggerFileDownload(
      csvLines.join('\n'),
      `edgepulse_telemetry_${Date.now()}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleExportDatasetJSON = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      project: 'EdgePulse — ESP32 Telemetry & Anomaly Analytics Studio',
      zScoreThreshold: zThreshold,
      nodes,
      telemetryWindow: telemetryByNode,
      anomalyEvents: anomalyLogs
    };
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `edgepulse_dataset_${Date.now()}.json`,
      'application/json'
    );
  };

  const handleImportDatasetJSON = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed.telemetryWindow || typeof parsed.telemetryWindow !== 'object') {
          throw new Error('Missing telemetryWindow in JSON snapshot.');
        }

        const nextNodes =
          parsed.nodes && typeof parsed.nodes === 'object'
            ? { ...NODE_CONFIGS, ...parsed.nodes }
            : nodesRef.current;
        nodesRef.current = nextNodes;
        setNodes(nextNodes);

        const nextHistory = { ...telemetryRef.current };
        let totalPoints = 0;
        Object.entries(parsed.telemetryWindow).forEach(([nodeId, pts]) => {
          if (Array.isArray(pts) && pts.length > 0) {
            nextHistory[nodeId] = pts.slice(-MAX_HISTORY_POINTS);
            totalPoints += nextHistory[nodeId].length;
          }
        });
        telemetryRef.current = nextHistory;
        setTelemetryByNode(nextHistory);

        if (Array.isArray(parsed.anomalyEvents)) {
          setAnomalyLogs(
            parsed.anomalyEvents.map((ev) => ({ resolved: false, ...ev })).slice(0, 120)
          );
        }
        if (typeof parsed.zScoreThreshold === 'number') {
          setZThreshold(parsed.zScoreThreshold);
        }

        const firstNode = Object.keys(parsed.telemetryWindow)[0];
        if (firstNode && nextNodes[firstNode]) {
          setSelectedNodeId(firstNode);
          setFwConfig((prev) => ({ ...prev, nodeId: firstNode }));
        }

        setIsRunning(false);
        setExportToast(`Imported ${totalPoints} frames (stream paused)`);
        setTimeout(() => setExportToast(null), 3200);
      } catch (err) {
        setExportToast(`Import failed: ${err.message}`);
        setTimeout(() => setExportToast(null), 3500);
      }
    };
    reader.readAsText(file);
  };

  const tempBandLow = tempStats.mean - zThreshold * tempStats.std;
  const tempBandHigh = tempStats.mean + zThreshold * tempStats.std;
  const isCurrentNodeAnomalous = (latestPoint?.maxAbsZ || 0) >= zThreshold;
  const estDailyKwh = ((latestPoint?.power || activeNodeCfg.nominalPower) * 24) / 1000;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans selection:bg-emerald-500/30 selection:text-emerald-200">
      {exportToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 bg-emerald-500 text-slate-950 px-4 py-2.5 rounded-lg shadow-xl font-medium text-sm animate-bounce">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportToast}</span>
        </div>
      )}

      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-inner">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                    EdgePulse <span className="text-slate-500 font-mono font-normal">//</span>{' '}
                    <span className="text-emerald-400">IoT Telemetry & Anomaly Studio</span>
                  </h1>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono bg-slate-900 text-slate-400 border border-slate-800">
                    v2.5-USB
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  ESP32 Cluster Emulator • Web Serial USB Bridge • Rolling Z-Score & OLS Forecasting
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsRunning((r) => !r)}
              className={`lg:hidden flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-all ${
                isRunning
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
              }`}
            >
              {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isRunning ? 'LIVE' : 'PAUSED'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
              {serialConnected ? (
                <button
                  onClick={disconnectUsbSerial}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/40 transition-all"
                  title="Disconnect physical ESP32 USB Serial port"
                >
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                  <Usb className="w-3.5 h-3.5" />
                  <span>USB LIVE ({serialPacketCount} pkts)</span>
                </button>
              ) : (
                <button
                  onClick={connectUsbSerial}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-slate-950 text-cyan-400 hover:bg-cyan-950/50 border border-cyan-500/30 transition-all"
                  title="Connect physical ESP32 via Chrome/Edge Web Serial API (115200 baud)"
                >
                  <Usb className="w-3.5 h-3.5" />
                  <span>Connect USB Serial</span>
                </button>
              )}

              <button
                onClick={() => setShowSerialDrawer((s) => !s)}
                className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono transition-colors ${
                  showSerialDrawer
                    ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="Toggle Serial Monitor & JSON Packet Injector"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Monitor</span>
              </button>

              <button
                onClick={() => setShowSupabaseModal(true)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                  supabaseConfig.autoPush && supabaseSync.connected
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-emerald-300'
                }`}
                title="Configure live Supabase PostgREST sync"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {supabaseConfig.autoPush && supabaseSync.connected
                    ? `DB (${supabaseSync.pushedCount})`
                    : 'Supabase'}
                </span>
              </button>

              <button
                onClick={() => setSoundAlerts((s) => !s)}
                className={`p-1.5 rounded-md transition-colors ${
                  soundAlerts
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title={
                  soundAlerts
                    ? 'Critical anomaly audio alert enabled (click to mute)'
                    : 'Enable audio chime on critical anomalies'
                }
                aria-label="Toggle critical anomaly audio alerts"
              >
                {soundAlerts ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
              <button
                onClick={() => setIsRunning((r) => !r)}
                className={`hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all ${
                  isRunning
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}
                title="Toggle telemetry stream"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isRunning ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'
                  }`}
                />
                {isRunning ? 'STREAMING' : 'PAUSED'}
              </button>

              <div className="flex items-center gap-1 px-2 text-xs text-slate-400 font-mono">
                <span>RATE:</span>
                {[250, 500, 1000].map((rate) => (
                  <button
                    key={rate}
                    onClick={() => setSampleRateMs(rate)}
                    className={`px-2 py-0.5 rounded text-xs font-mono transition-colors ${
                      sampleRateMs === rate
                        ? 'bg-slate-800 text-emerald-400 font-semibold border border-slate-700'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {rate}ms
                  </button>
                ))}
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-1">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeTab === 'dashboard'
                    ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Dashboard & Analytics</span>
              </button>

              <button
                onClick={() => setActiveTab('anomalies')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeTab === 'anomalies'
                    ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Anomaly Log & Export</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    activeTab === 'anomalies'
                      ? 'bg-slate-950 text-emerald-400'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {openAnomalyCount}
                </span>
              </button>

              <button
                onClick={() => setActiveTab('firmware')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeTab === 'firmware'
                    ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>ESP32 Firmware (.ino)</span>
              </button>

              <button
                onClick={() => setActiveTab('schema')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                  activeTab === 'schema'
                    ? 'bg-emerald-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>Supabase Schema (.sql)</span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {showSerialDrawer && (
        <SerialDrawer
          serialConnected={serialConnected}
          baudRate={baudRate}
          setBaudRate={setBaudRate}
          connectUsbSerial={connectUsbSerial}
          disconnectUsbSerial={disconnectUsbSerial}
          serialError={serialError}
          setSerialError={setSerialError}
          serialConsoleLines={serialConsoleLines}
          onClearConsole={() => setSerialConsoleLines([])}
          customJsonPacket={customJsonPacket}
          setCustomJsonPacket={setCustomJsonPacket}
          selectedNodeId={selectedNodeId}
          activeNodeCfg={activeNodeCfg}
          zThreshold={zThreshold}
          ingestSerialLine={ingestSerialLine}
          onSendCommand={sendSerialCommand}
        />
      )}

      <section className="bg-slate-900/40 border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex items-center justify-between sm:justify-start gap-2 mr-1">
              <span className="text-xs font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-emerald-400" />
                Edge Nodes:
              </span>
              <button
                onClick={() => setShowAddNodeModal(true)}
                className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-slate-700 transition-colors"
                title="Add custom ESP32 node"
              >
                <Plus className="w-3 h-3" />
                <span>Add</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-2 flex-1">
              {Object.values(nodes).map((node) => {
                const nodeSeries = telemetryByNode[node.id] || [];
                const lastPt = nodeSeries[nodeSeries.length - 1];
                const fault = nodeFaults[node.id]?.mode || 'NOMINAL';
                const isSelected = selectedNodeId === node.id;
                const hasAlert = (lastPt?.maxAbsZ || 0) >= zThreshold;

                return (
                  <div
                    key={node.id}
                    className={`relative rounded-lg border transition-all flex items-center ${
                      isSelected
                        ? 'bg-slate-900 border-emerald-500/60 shadow-md shadow-emerald-500/5'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <button
                      onClick={() => {
                        setSelectedNodeId(node.id);
                        setFwConfig((prev) => ({ ...prev, nodeId: node.id }));
                      }}
                      className="text-left px-3 py-2 flex items-center justify-between gap-3 min-w-[205px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              hasAlert
                                ? 'bg-rose-500 animate-ping'
                                : fault !== 'NOMINAL'
                                ? 'bg-amber-400'
                                : 'bg-emerald-400'
                            }`}
                          />
                          <span className="font-mono text-xs font-bold text-white truncate">
                            {node.id}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5 max-w-[115px]">
                          {node.name}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <NodeSparkline points={nodeSeries} isAlert={hasAlert} />
                        <div className="text-right font-mono">
                          <div
                            className={`text-xs font-bold ${
                              hasAlert ? 'text-rose-400' : 'text-emerald-400'
                            }`}
                          >
                            {lastPt ? `${lastPt.temp.toFixed(1)}°C` : '--'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {lastPt ? `${lastPt.power.toFixed(0)}W` : '--'}
                          </div>
                        </div>
                      </div>
                    </button>

                    {node.isCustom && (
                      <button
                        onClick={() => handleRemoveNode(node.id)}
                        aria-label={`Remove ${node.id}`}
                        title={`Remove ${node.id}`}
                        className="pr-2 py-2 text-slate-500 hover:text-rose-400 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-800/80">
            <span className="text-xs font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mr-1">
              <Sliders className="w-3.5 h-3.5 text-amber-400" />
              Fault Injection ({selectedNodeId}):
            </span>

            <button
              onClick={() => triggerFault('THERMAL_SPIKE')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
                activeFault === 'THERMAL_SPIKE'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-rose-500/40 hover:text-rose-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              <span>Thermal Spike</span>
            </button>

            <button
              onClick={() => triggerFault('VOLTAGE_SAG')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
                activeFault === 'VOLTAGE_SAG'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-amber-500/40 hover:text-amber-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>AC Voltage Sag</span>
            </button>

            <button
              onClick={() => triggerFault('SENSOR_NOISE')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
                activeFault === 'SENSOR_NOISE'
                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 shadow-sm'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-purple-500/40 hover:text-purple-300'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-purple-400" />
              <span>ADC Sensor Noise</span>
            </button>

            <button
              onClick={() => triggerFault('NOMINAL')}
              disabled={activeFault === 'NOMINAL'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium border transition-all ${
                activeFault === 'NOMINAL'
                  ? 'bg-slate-900/40 text-slate-600 border-slate-800/60 cursor-not-allowed'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Nominal</span>
            </button>
          </div>
        </div>
      </section>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-mono uppercase tracking-wider">Temperature (DHT22)</span>
                  <span
                    className={`font-mono px-2 py-0.5 rounded text-[11px] font-semibold ${
                      Math.abs(latestPoint.tempZ || 0) >= zThreshold
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'bg-slate-800 text-emerald-400'
                    }`}
                  >
                    Z = {latestPoint.tempZ >= 0 ? `+${latestPoint.tempZ}` : latestPoint.tempZ}σ
                  </span>
                </div>
                <div className="flex items-baseline justify-between my-1">
                  <span className="text-3xl font-bold font-mono text-white">
                    {latestPoint.temp !== undefined ? `${latestPoint.temp.toFixed(2)} °C` : '--'}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    μ: {tempStats.mean.toFixed(2)}°C
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span>Rolling σ: ±{tempStats.std.toFixed(2)}°C</span>
                  <span>
                    Range: {tempStats.min.toFixed(1)}–{tempStats.max.toFixed(1)}°C
                  </span>
                </div>
              </div>

              <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-mono uppercase tracking-wider">Load Power (ACS712)</span>
                  <span className="font-mono px-2 py-0.5 rounded text-[11px] bg-slate-800 text-cyan-300">
                    {latestPoint.voltage?.toFixed(1)}V • {latestPoint.current?.toFixed(2)}A
                  </span>
                </div>
                <div className="flex items-baseline justify-between my-1">
                  <span className="text-3xl font-bold font-mono text-white">
                    {latestPoint.power !== undefined ? `${latestPoint.power.toFixed(1)} W` : '--'}
                  </span>
                  <span className="text-xs font-mono text-slate-400">
                    Z = {latestPoint.powerZ >= 0 ? `+${latestPoint.powerZ}` : latestPoint.powerZ}σ
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span>Est. Energy: {estDailyKwh.toFixed(2)} kWh/day</span>
                  <span>μ: {powerStats.mean.toFixed(0)}W</span>
                </div>
              </div>

              <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-mono uppercase tracking-wider">OLS 5-Min Forecast</span>
                  <span className="font-mono px-2 py-0.5 rounded text-[11px] bg-slate-800 text-amber-300">
                    R² = {tempOls.r2.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between my-1">
                  <span className="text-3xl font-bold font-mono text-white">
                    {tempOls.forecast5Min.toFixed(2)} °C
                  </span>
                  <span
                    className={`flex items-center gap-1 text-xs font-mono font-semibold ${
                      tempOls.slopePerMin > 0.15
                        ? 'text-rose-400'
                        : tempOls.slopePerMin < -0.15
                        ? 'text-cyan-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {tempOls.slopePerMin > 0.05 ? (
                      <TrendingUp className="w-3.5 h-3.5" />
                    ) : tempOls.slopePerMin < -0.05 ? (
                      <TrendingDown className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3.5 h-3.5" />
                    )}
                    {tempOls.slopePerMin >= 0 ? '+' : ''}
                    {tempOls.slopePerMin.toFixed(2)} °C/m
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span>Linear Regression Slope</span>
                  <span>Window: N={activeSeries.length}</span>
                </div>
              </div>

              <div
                className={`rounded-xl p-4 flex flex-col justify-between border transition-colors ${
                  isCurrentNodeAnomalous
                    ? 'bg-rose-950/30 border-rose-500/50'
                    : 'bg-slate-900/70 border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                  <span className="font-mono uppercase tracking-wider">Edge Health & State</span>
                  <span className="font-mono text-[11px] text-slate-400 flex items-center gap-1">
                    <Wifi className="w-3 h-3 text-emerald-400" />
                    {latestPoint.rssi || activeNodeCfg.baseRssi} dBm
                  </span>
                </div>
                <div className="flex items-center justify-between my-1">
                  <span
                    className={`text-xl font-bold font-mono tracking-tight flex items-center gap-2 ${
                      isCurrentNodeAnomalous ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {isCurrentNodeAnomalous ? (
                      <>
                        <ShieldAlert className="w-6 h-6 text-rose-400 animate-bounce" />
                        <span>ANOMALY DETECTED</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                        <span>SYSTEM NOMINAL</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-800/80">
                  <span>SRAM Heap: {latestPoint.heapKB || activeNodeCfg.freeHeap} KB</span>
                  <span>Mode: {serialConnected ? 'USB_SERIAL' : activeFault}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <TelemetryChart
                selectedNodeId={selectedNodeId}
                activeNodeCfg={activeNodeCfg}
                activeSeries={activeSeries}
                latestPoint={latestPoint}
                tempStats={tempStats}
                powerStats={powerStats}
                tempOls={tempOls}
                zThreshold={zThreshold}
                setZThreshold={setZThreshold}
                windowSize={windowSize}
                setWindowSize={setWindowSize}
                chartMetric={chartMetric}
                setChartMetric={setChartMetric}
                showOlsLine={showOlsLine}
                setShowOlsLine={setShowOlsLine}
              />

              <div className="lg:col-span-4 flex flex-col gap-6">
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 sm:p-5">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-emerald-400" />
                      <h3 className="text-sm font-bold text-white">
                        Statistical Anomaly Engine
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      N = {activeSeries.length}
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-3 font-mono">
                      <div className="text-slate-400 text-[11px] mb-1">
                        Rolling Z-Score Formula:
                      </div>
                      <div className="text-emerald-300 text-sm font-bold">
                        Z = (x_t - μ_window) / σ_window
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400">Upper Cutoff:</span>{' '}
                          <span className="text-white font-semibold">
                            {tempBandHigh.toFixed(2)}°C
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400">Lower Cutoff:</span>{' '}
                          <span className="text-white font-semibold">
                            {tempBandLow.toFixed(2)}°C
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-3 font-mono">
                      <div className="text-slate-400 text-[11px] mb-1">
                        OLS Linear Drift Projection:
                      </div>
                      <div className="text-amber-300 text-sm font-bold">
                        y(t) = {tempOls.intercept.toFixed(2)} + ({tempOls.slopePerStep.toFixed(3)})·t
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
                        <span className="text-slate-400">Fit Quality (R²):</span>
                        <span className="text-white font-semibold">
                          {(tempOls.r2 * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <button
                        onClick={handleExportTelemetryCSV}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>CSV</span>
                      </button>
                      <button
                        onClick={handleExportDatasetJSON}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                      <button
                        onClick={() => importInputRef.current?.click()}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-semibold bg-slate-950 text-cyan-300 hover:bg-slate-800 border border-slate-700 transition-colors cursor-pointer"
                        title="Import a previously exported EdgePulse JSON dataset"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 sm:p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <Terminal className="w-4 h-4 text-emerald-400" />
                        <h3 className="text-sm font-bold text-white">
                          ESP32 JSON Telemetry Frame
                        </h3>
                      </div>
                      <span className="text-[11px] font-mono text-emerald-400">
                        {serialConnected ? 'USB UART' : 'HTTP POST'}
                      </span>
                    </div>

                    <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-300 overflow-x-auto leading-relaxed">
                      {JSON.stringify(
                        {
                          node_id: selectedNodeId,
                          mac: activeNodeCfg.mac,
                          seq: latestPoint.seq || 1,
                          temperature_c: latestPoint.temp,
                          voltage_v: latestPoint.voltage,
                          current_a: latestPoint.current,
                          power_w: latestPoint.power,
                          z_score: latestPoint.tempZ,
                          is_anomaly: latestPoint.isAnomaly,
                          rssi_dbm: latestPoint.rssi
                        },
                        null,
                        2
                      )}
                    </pre>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>FW: {activeNodeCfg.firmware}</span>
                    <button
                      onClick={() => setActiveTab('firmware')}
                      className="text-emerald-400 hover:underline"
                    >
                      Configure GPIO & Sketch →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'anomalies' && (
          <AnomalyLogTab
            nodes={nodes}
            zThreshold={zThreshold}
            allAnomalies={anomalyLogs}
            logNodeFilter={logNodeFilter}
            setLogNodeFilter={setLogNodeFilter}
            logSeverityFilter={logSeverityFilter}
            setLogSeverityFilter={setLogSeverityFilter}
            onToggleResolve={handleToggleAnomalyResolved}
            onResolveAll={handleResolveAllAnomalies}
            onExportCSV={handleExportTelemetryCSV}
            onExportJSON={handleExportDatasetJSON}
            onImportJSON={() => importInputRef.current?.click()}
            onClearLogs={() => setAnomalyLogs([])}
          />
        )}

        {activeTab === 'firmware' && (
          <FirmwareTab
            nodes={nodes}
            fwConfig={fwConfig}
            setFwConfig={setFwConfig}
            generatedFirmwareCode={generatedFirmwareCode}
            copiedId={copiedId}
            onCopy={handleCopyText}
            onDownload={triggerFileDownload}
          />
        )}

        {activeTab === 'schema' && (
          <SchemaTab
            supabaseSchemaCode={supabaseSchemaCode}
            copiedId={copiedId}
            onCopy={handleCopyText}
            onDownload={triggerFileDownload}
          />
        )}
      </main>

      <SupabaseModal
        open={showSupabaseModal}
        onClose={() => setShowSupabaseModal(false)}
        config={supabaseConfig}
        onSaveConfig={handleSaveSupabaseConfig}
        syncStatus={supabaseSync}
        onTestConnection={handleTestSupabase}
        onPullHistory={handlePullSupabaseHistory}
      />

      <AddNodeModal
        open={showAddNodeModal}
        onClose={() => setShowAddNodeModal(false)}
        existingIds={Object.keys(nodes)}
        onAddNode={handleAddNode}
      />

      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportDatasetJSON}
        className="hidden"
      />
    </div>
  );
}
