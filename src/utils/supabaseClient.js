function normalizeBaseUrl(url) {
  return (url || '').trim().replace(/\/+$/, '');
}

function buildHeaders(apiKey, extra = {}) {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

export async function testSupabaseConnection(projectUrl, apiKey) {
  const base = normalizeBaseUrl(projectUrl);
  if (!base || !apiKey) {
    throw new Error('Project URL and API key are required.');
  }

  const res = await fetch(`${base}/rest/v1/telemetry_logs?select=id&limit=1`, {
    method: 'GET',
    headers: buildHeaders(apiKey)
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${text ? `: ${text.slice(0, 140)}` : ''}`);
  }
  return true;
}

export async function pushTelemetryPoints(projectUrl, apiKey, points) {
  const base = normalizeBaseUrl(projectUrl);
  if (!base || !apiKey || !points.length) return 0;

  const rows = points.map((pt) => ({
    node_id: pt.nodeId,
    seq: pt.seq,
    temperature_c: pt.temp,
    voltage_v: pt.voltage,
    current_a: pt.current,
    power_w: pt.power,
    rolling_mean: pt.tempMean,
    z_score: pt.tempZ,
    is_anomaly: pt.isAnomaly,
    rssi_dbm: pt.rssi,
    free_heap_kb: pt.heapKB
  }));

  const res = await fetch(`${base}/rest/v1/telemetry_logs`, {
    method: 'POST',
    headers: buildHeaders(apiKey, { Prefer: 'return=minimal' }),
    body: JSON.stringify(rows)
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Push failed (HTTP ${res.status})${text ? `: ${text.slice(0, 120)}` : ''}`);
  }

  return rows.length;
}

export async function fetchRecentTelemetry(projectUrl, apiKey, limit = 80) {
  const base = normalizeBaseUrl(projectUrl);
  if (!base || !apiKey) {
    throw new Error('Project URL and API key are required.');
  }

  const res = await fetch(
    `${base}/rest/v1/telemetry_logs?select=*&order=created_at.desc&limit=${limit}`,
    {
      method: 'GET',
      headers: buildHeaders(apiKey)
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Fetch failed (HTTP ${res.status})${text ? `: ${text.slice(0, 120)}` : ''}`);
  }

  return res.json();
}
