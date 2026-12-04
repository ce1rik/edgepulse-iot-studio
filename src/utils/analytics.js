import { NODE_CONFIGS } from '../constants/nodes';

// Box-Muller transform for realistic sensor jitter
export function gaussianRandom(mean = 0, stdev = 1) {
  const u = 1 - Math.random();
  const v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return z * stdev + mean;
}

export function formatTimeLabel(date) {
  return date.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

export function generateNodeHistory(cfg, count = 35) {
  const now = Date.now();
  const points = [];

  for (let i = count; i >= 1; i--) {
    const ts = new Date(now - i * 1000);
    const temp = Number(gaussianRandom(cfg.nominalTemp, cfg.tempStdBase).toFixed(2));
    const voltage = Number(gaussianRandom(cfg.nominalVoltage, 0.8).toFixed(1));
    const power = Number(gaussianRandom(cfg.nominalPower, cfg.powerStdBase).toFixed(1));
    const current = Number((power / voltage).toFixed(2));
    const tempZ = Number(((temp - cfg.nominalTemp) / cfg.tempStdBase).toFixed(2));
    const powerZ = Number(((power - cfg.nominalPower) / cfg.powerStdBase).toFixed(2));
    const maxAbsZ = Math.max(Math.abs(tempZ), Math.abs(powerZ));

    points.push({
      seq: count + 1 - i,
      timestamp: ts.toISOString(),
      timeLabel: formatTimeLabel(ts),
      nodeId: cfg.id,
      temp,
      power,
      voltage,
      current,
      tempMean: cfg.nominalTemp,
      tempStd: cfg.tempStdBase,
      powerMean: cfg.nominalPower,
      powerStd: cfg.powerStdBase,
      tempZ,
      powerZ,
      maxAbsZ,
      isAnomaly: false,
      faultMode: 'NOMINAL',
      rssi: Math.round(gaussianRandom(cfg.baseRssi, 1.5)),
      heapKB: Number((cfg.freeHeap + gaussianRandom(0, 0.8)).toFixed(1))
    });
  }

  return points;
}

export function generateInitialHistory(nodesMap = NODE_CONFIGS) {
  const historyByNode = {};
  Object.values(nodesMap).forEach((cfg) => {
    historyByNode[cfg.id] = generateNodeHistory(cfg, 35);
  });
  return historyByNode;
}

export function createInitialAnomalyLogs() {
  const now = Date.now();
  const first = new Date(now - 140000);
  const second = new Date(now - 75000);

  return [
    {
      id: 'ANOM-INIT-1',
      timestamp: formatTimeLabel(first),
      isoTime: first.toISOString(),
      nodeId: 'ESP32-NODE-02',
      metric: 'Temperature (°C)',
      observed: '40.12 °C',
      mean: '38.52 °C',
      zScore: 2.84,
      faultMode: 'THERMAL_SPIKE',
      severity: 'WARNING',
      resolved: false
    },
    {
      id: 'ANOM-INIT-2',
      timestamp: formatTimeLabel(second),
      isoTime: second.toISOString(),
      nodeId: 'ESP32-NODE-01',
      metric: 'Power Draw (W)',
      observed: '214.6 W',
      mean: '180.4 W',
      zScore: 3.45,
      faultMode: 'VOLTAGE_SAG',
      severity: 'CRITICAL',
      resolved: false
    }
  ];
}

export function computeStats(values, fallbackMean = 0, fallbackStd = 1) {
  if (!values || values.length === 0) {
    return { mean: fallbackMean, std: fallbackStd, min: fallbackMean, max: fallbackMean };
  }
  const n = values.length;
  const mean = values.reduce((acc, val) => acc + val, 0) / n;
  const variance =
    values.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / Math.max(1, n - 1);
  // Clamp floor so ultra-quiet periods don't trigger false Z-scores on minor jitter
  const std = Math.max(Math.sqrt(variance), fallbackStd * 0.35);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { mean, std, min, max };
}

export function computeOLS(values, sampleRateMs = 500) {
  const n = values.length;
  if (n < 3) {
    return {
      slopePerStep: 0,
      slopePerMin: 0,
      intercept: values[0] || 0,
      r2: 0,
      forecast5Min: values[n - 1] || 0,
      line: values
    };
  }

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;

  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }

  const denominator = n * sumXX - sumX * sumX;
  const slopePerStep = denominator === 0 ? 0 : (n * sumXY - sumX * sumY) / denominator;
  const intercept = (sumY - slopePerStep * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  const line = [];

  for (let i = 0; i < n; i++) {
    const fitted = intercept + slopePerStep * i;
    line.push(fitted);
    ssTot += Math.pow(values[i] - meanY, 2);
    ssRes += Math.pow(values[i] - fitted, 2);
  }

  const r2 = ssTot === 0 ? 0 : Math.max(0, Math.min(1, 1 - ssRes / ssTot));
  const stepsPerMin = 60000 / Math.max(250, sampleRateMs);
  const slopePerMin = slopePerStep * (stepsPerMin * 0.25);
  const currentVal = values[n - 1];
  const forecast5Min = currentVal + slopePerMin * 5;

  return {
    slopePerStep,
    slopePerMin,
    intercept,
    r2,
    forecast5Min,
    line
  };
}

export function evaluateTelemetryFrame({
  nodeId,
  nodeCfg,
  nodeHistory,
  reading,
  faultMode,
  threshold,
  now,
  idPrefix = 'ANOM'
}) {
  const cfg = nodeCfg || NODE_CONFIGS[nodeId];
  const lastPoint = nodeHistory[nodeHistory.length - 1];
  const recentTemps = nodeHistory.slice(-25).map((p) => p.temp);
  const recentPowers = nodeHistory.slice(-25).map((p) => p.power);

  const rawTempStats = computeStats(recentTemps, cfg.nominalTemp, cfg.tempStdBase);
  const rawPowerStats = computeStats(recentPowers, cfg.nominalPower, cfg.powerStdBase);

  // Blend rolling stats with nominal calibration so prolonged faults don't normalize themselves
  const effectiveTempMean = cfg.nominalTemp * 0.65 + rawTempStats.mean * 0.35;
  const effectiveTempStd = Math.max(cfg.tempStdBase, rawTempStats.std * 0.55);
  const effectivePowerMean = cfg.nominalPower * 0.65 + rawPowerStats.mean * 0.35;
  const effectivePowerStd = Math.max(cfg.powerStdBase, rawPowerStats.std * 0.55);

  const nextTemp = Number(reading.temp.toFixed(2));
  const nextVoltage = Number(reading.voltage.toFixed(1));
  const nextPower = Number(reading.power.toFixed(1));
  const nextCurrent = Number(
    (reading.current ?? nextPower / Math.max(100, nextVoltage)).toFixed(2)
  );

  const tempZ = Number(((nextTemp - effectiveTempMean) / effectiveTempStd).toFixed(2));
  const powerZ = Number(((nextPower - effectivePowerMean) / effectivePowerStd).toFixed(2));
  const maxAbsZ = Number(Math.max(Math.abs(tempZ), Math.abs(powerZ)).toFixed(2));
  const isAnomaly = maxAbsZ >= threshold;

  const timeLabel = formatTimeLabel(now);
  const isoTime = now.toISOString();

  const point = {
    seq: reading.seq || (lastPoint?.seq || 0) + 1,
    timestamp: isoTime,
    timeLabel,
    nodeId,
    temp: nextTemp,
    power: nextPower,
    voltage: nextVoltage,
    current: nextCurrent,
    tempMean: Number(effectiveTempMean.toFixed(2)),
    tempStd: Number(effectiveTempStd.toFixed(2)),
    powerMean: Number(effectivePowerMean.toFixed(1)),
    powerStd: Number(effectivePowerStd.toFixed(1)),
    tempZ,
    powerZ,
    maxAbsZ,
    isAnomaly,
    faultMode,
    rssi: reading.rssi,
    heapKB: Number(reading.heapKB.toFixed(1))
  };

  let anomaly = null;
  if (isAnomaly) {
    const isTempPrimary = Math.abs(tempZ) >= Math.abs(powerZ);
    const primaryZ = isTempPrimary ? tempZ : powerZ;
    const severity = Math.abs(primaryZ) >= threshold + 0.8 ? 'CRITICAL' : 'WARNING';

    anomaly = {
      id: `${idPrefix}-${now.getTime()}-${nodeId}-${point.seq}`,
      timestamp: timeLabel,
      isoTime,
      nodeId,
      metric: isTempPrimary ? 'Temperature (°C)' : 'Power Draw (W)',
      observed: isTempPrimary ? `${nextTemp.toFixed(2)} °C` : `${nextPower.toFixed(1)} W`,
      mean: isTempPrimary
        ? `${effectiveTempMean.toFixed(2)} °C`
        : `${effectivePowerMean.toFixed(1)} W`,
      zScore: primaryZ,
      faultMode,
      severity,
      resolved: false
    };
  }

  return { point, anomaly };
}
