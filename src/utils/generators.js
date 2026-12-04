export function generateFirmwareCode(fwConfig) {
  return `/*
 * EdgePulse Node Firmware (${fwConfig.nodeId})
 * Target: ESP32-WROOM-32D (Arduino / ESP-IDF)
 * Dual Transport: Streams newline-delimited JSON over USB Serial (115200 baud)
 * for direct Web Serial API ingestion AND posts to Supabase PostgREST over Wi-Fi.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <math.h>

const char* WIFI_SSID     = "${fwConfig.wifiSsid}";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SUPABASE_URL  = "${fwConfig.supabaseUrl}/rest/v1/telemetry_logs";
const char* SUPABASE_KEY  = "YOUR_SUPABASE_SERVICE_ROLE_OR_ANON_KEY";
const char* NODE_ID       = "${fwConfig.nodeId}";

#define PIN_DHT_SENSOR    ${fwConfig.tempPin}
#define PIN_ACS712_ADC    ${fwConfig.currentPin}
#define PIN_ZMPT101B_ADC  ${fwConfig.voltagePin}
#define PIN_STATUS_LED    ${fwConfig.statusLedPin}

#define DHTTYPE             DHT22
#define SAMPLE_INTERVAL     ${fwConfig.intervalMs}UL  // DHT22 requires >= 2s between reads
#define WINDOW_SIZE         40
#define Z_SCORE_THRESHOLD   ${Number(fwConfig.zScoreAlertLimit).toFixed(2)}f

// 64 samples @ 260 us ~= 16.64 ms (one full 60 Hz AC mains cycle)
#define ADC_SAMPLES         64
#define ADC_SAMPLE_DELAY_US 260
#define ADC_VREF            3.3f
#define ADC_MAX             4095.0f
#define ZMPT_CAL_FACTOR     440.0f  // Adjust against a multimeter for your ZMPT101B trim pot
#define ACS712_SENSITIVITY  0.066f  // 66 mV/A for ACS712-30A

DHT dht(PIN_DHT_SENSOR, DHTTYPE);

float tempBuffer[WINDOW_SIZE];
int bufferIndex = 0;
int sampleCount = 0;
float lastValidTemp = 25.0f;
float activeZThreshold = Z_SCORE_THRESHOLD;
unsigned long lastTelemetryTick = 0;
unsigned long packetSequence = 0;

void computeRollingStats(float* buf, int count, float &mean, float &stdDev) {
  if (count <= 0) { mean = lastValidTemp; stdDev = 0.5f; return; }
  float sum = 0.0f;
  for (int i = 0; i < count; i++) sum += buf[i];
  mean = sum / count;

  float varianceSum = 0.0f;
  for (int i = 0; i < count; i++) {
    float diff = buf[i] - mean;
    varianceSum += diff * diff;
  }
  stdDev = sqrt(varianceSum / max(1, count - 1));
  if (stdDev < 0.15f) stdDev = 0.15f; // clamp noise floor
}

float readAdcRmsVolts(int pin) {
  int samples[ADC_SAMPLES];
  long dcSum = 0;
  for (int i = 0; i < ADC_SAMPLES; i++) {
    samples[i] = analogRead(pin);
    dcSum += samples[i];
    delayMicroseconds(ADC_SAMPLE_DELAY_US);
  }

  float dcOffset = dcSum / (float)ADC_SAMPLES;
  float sumSq = 0.0f;
  for (int i = 0; i < ADC_SAMPLES; i++) {
    float centeredVolts = (samples[i] - dcOffset) * (ADC_VREF / ADC_MAX);
    sumSq += centeredVolts * centeredVolts;
  }
  return sqrt(sumSq / ADC_SAMPLES);
}

float readRmsVoltage() {
  return readAdcRmsVolts(PIN_ZMPT101B_ADC) * ZMPT_CAL_FACTOR;
}

float readRmsCurrent() {
  float irms = readAdcRmsVolts(PIN_ACS712_ADC) / ACS712_SENSITIVITY;
  return irms < 0.05f ? 0.0f : irms;
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_STATUS_LED, OUTPUT);
  analogReadResolution(12);
  dht.begin();

  Serial.printf("[EdgePulse] Booting %s (Web Serial + Wi-Fi)...\\n", NODE_ID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  // Non-blocking 4-second Wi-Fi attempt so USB Serial works even offline
  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 4000) {
    delay(250);
  }
}

void handleSerialCommands() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\\n');
  line.trim();
  if (!line.startsWith("{")) return;

  StaticJsonDocument<192> cmdDoc;
  if (deserializeJson(cmdDoc, line)) return;

  const char* cmd = cmdDoc["cmd"] | "";
  if (strcmp(cmd, "PING") == 0) {
    Serial.printf("{\\"ack\\":\\"PONG\\",\\"node_id\\":\\"%s\\",\\"z_threshold\\":%.2f}\\n", NODE_ID, activeZThreshold);
  } else if (strcmp(cmd, "SET_THRESHOLD") == 0 && cmdDoc.containsKey("z")) {
    float nextZ = cmdDoc["z"].as<float>();
    if (nextZ >= 1.0f && nextZ <= 5.0f) {
      activeZThreshold = nextZ;
      Serial.printf("{\\"ack\\":\\"THRESHOLD_UPDATED\\",\\"z_threshold\\":%.2f}\\n", activeZThreshold);
    }
  } else if (strcmp(cmd, "REBOOT") == 0) {
    Serial.println("{\\"ack\\":\\"REBOOTING\\"}");
    delay(150);
    ESP.restart();
  }
}

void loop() {
  handleSerialCommands();

  unsigned long now = millis();
  if (now - lastTelemetryTick < SAMPLE_INTERVAL) return;
  lastTelemetryTick = now;

  float temperature = dht.readTemperature();
  if (!isnan(temperature)) {
    lastValidTemp = temperature;
  } else {
    temperature = lastValidTemp;
  }
  float voltage = readRmsVoltage();
  float current = readRmsCurrent();
  float powerWatts = voltage * current;

  float rollingMean = 0.0f, rollingStd = 1.0f;
  computeRollingStats(tempBuffer, sampleCount, rollingMean, rollingStd);
  float tempZScore = (temperature - rollingMean) / rollingStd;
  bool isAnomaly = fabs(tempZScore) >= activeZThreshold;

  tempBuffer[bufferIndex] = temperature;
  bufferIndex = (bufferIndex + 1) % WINDOW_SIZE;
  if (sampleCount < WINDOW_SIZE) sampleCount++;

  digitalWrite(PIN_STATUS_LED, isAnomaly ? HIGH : LOW);
  packetSequence++;

  StaticJsonDocument<384> doc;
  doc["node_id"]       = NODE_ID;
  doc["seq"]           = packetSequence;
  doc["temperature_c"] = serialized(String(temperature, 2));
  doc["voltage_v"]     = serialized(String(voltage, 1));
  doc["current_a"]     = serialized(String(current, 2));
  doc["power_w"]       = serialized(String(powerWatts, 1));
  doc["rolling_mean"]  = serialized(String(rollingMean, 2));
  doc["z_score"]       = serialized(String(tempZScore, 2));
  doc["is_anomaly"]    = isAnomaly;
  doc["rssi_dbm"]      = WiFi.status() == WL_CONNECTED ? WiFi.RSSI() : -50;
  doc["free_heap_kb"]  = ESP.getFreeHeap() / 1024.0f;

  String jsonPayload;
  serializeJson(doc, jsonPayload);
  // Newline-delimited JSON frame read directly by EdgePulse Web Serial API
  Serial.println(jsonPayload);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SUPABASE_URL);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("apikey", SUPABASE_KEY);
    http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);
    http.addHeader("Prefer", "return=minimal");

    int status = http.POST(jsonPayload);
    if (status >= 400) {
      Serial.printf("[EdgePulse] POST failed (HTTP %d)\\n", status);
    }
    http.end();
  }
}`;
}

export function generateSupabaseSchema(zThreshold) {
  return `-- EdgePulse PostgreSQL schema for Supabase
-- Sets up telemetry_logs, anomaly_events, indexes, RLS, and insert triggers

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.telemetry_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    node_id VARCHAR(32) NOT NULL,
    seq BIGINT NOT NULL DEFAULT 0,
    temperature_c NUMERIC(6, 2) NOT NULL,
    voltage_v NUMERIC(6, 2) NOT NULL,
    current_a NUMERIC(6, 2) NOT NULL,
    power_w NUMERIC(8, 2) NOT NULL,
    rolling_mean NUMERIC(6, 2),
    z_score NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    is_anomaly BOOLEAN NOT NULL DEFAULT FALSE,
    rssi_dbm SMALLINT,
    free_heap_kb NUMERIC(6, 1)
);

CREATE TABLE IF NOT EXISTS public.anomaly_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    telemetry_id UUID REFERENCES public.telemetry_logs(id) ON DELETE CASCADE,
    node_id VARCHAR(32) NOT NULL,
    metric_name VARCHAR(32) NOT NULL,
    observed_value NUMERIC(8, 2) NOT NULL,
    baseline_mean NUMERIC(8, 2) NOT NULL,
    z_score NUMERIC(6, 2) NOT NULL,
    severity VARCHAR(16) NOT NULL CHECK (severity IN ('WARNING', 'CRITICAL')),
    resolved BOOLEAN NOT NULL DEFAULT FALSE
);

-- BRIN index keeps time-range scans fast as telemetry_logs grows
CREATE INDEX IF NOT EXISTS idx_telemetry_node_created
    ON public.telemetry_logs (node_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_telemetry_brin_created
    ON public.telemetry_logs USING BRIN (created_at);

CREATE INDEX IF NOT EXISTS idx_anomaly_events_severity
    ON public.anomaly_events (node_id, severity, detected_at DESC);

-- Flag anomalous rows before insert, then insert audit records after insert
-- so the telemetry_id foreign key resolves cleanly.
CREATE OR REPLACE FUNCTION public.fn_flag_telemetry_anomaly()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF ABS(NEW.z_score) >= ${zThreshold.toFixed(2)} THEN
        NEW.is_anomaly := TRUE;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_log_telemetry_anomaly()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_severity VARCHAR(16);
BEGIN
    IF ABS(NEW.z_score) >= ${zThreshold.toFixed(2)} THEN
        v_severity := CASE WHEN ABS(NEW.z_score) >= ${(zThreshold + 0.8).toFixed(2)} THEN 'CRITICAL' ELSE 'WARNING' END;

        INSERT INTO public.anomaly_events (
            telemetry_id, node_id, metric_name, observed_value, baseline_mean, z_score, severity
        ) VALUES (
            NEW.id,
            NEW.node_id,
            'temperature_c',
            NEW.temperature_c,
            COALESCE(NEW.rolling_mean, NEW.temperature_c),
            NEW.z_score,
            v_severity
        );
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_telemetry_anomaly_check ON public.telemetry_logs;
DROP TRIGGER IF EXISTS trg_telemetry_flag_anomaly ON public.telemetry_logs;
CREATE TRIGGER trg_telemetry_flag_anomaly
    BEFORE INSERT ON public.telemetry_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_flag_telemetry_anomaly();

DROP TRIGGER IF EXISTS trg_telemetry_log_anomaly ON public.telemetry_logs;
CREATE TRIGGER trg_telemetry_log_anomaly
    AFTER INSERT ON public.telemetry_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.fn_log_telemetry_anomaly();

ALTER TABLE public.telemetry_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anomaly_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access to telemetry_logs" ON public.telemetry_logs;
CREATE POLICY "Allow public read access to telemetry_logs"
    ON public.telemetry_logs FOR SELECT
    USING (true);

DROP POLICY IF EXISTS "Allow edge device telemetry ingestion" ON public.telemetry_logs;
CREATE POLICY "Allow edge device telemetry ingestion"
    ON public.telemetry_logs FOR INSERT
    WITH CHECK (node_id LIKE 'ESP32-NODE-%');

DROP POLICY IF EXISTS "Allow public read access to anomaly_events" ON public.anomaly_events;
CREATE POLICY "Allow public read access to anomaly_events"
    ON public.anomaly_events FOR SELECT
    USING (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.telemetry_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.anomaly_events;`;
}
