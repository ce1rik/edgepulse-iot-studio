/*
 * EdgePulse — ESP32 Edge Telemetry & Statistical Anomaly Node Firmware
 * Target Node : ESP32-NODE-01
 * Framework   : Arduino / ESP-IDF (ESP32-WROOM-32D)
 * Transport   : Newline-delimited JSON over USB Serial (115200 baud)
 *               and HTTPS POST to Supabase PostgREST over Wi-Fi.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <math.h>

// Network & cloud credentials
const char* WIFI_SSID     = "Engineering_Lab_IoT";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SUPABASE_URL  = "https://xyzcompany.supabase.co/rest/v1/telemetry_logs";
const char* SUPABASE_KEY  = "YOUR_SUPABASE_SERVICE_ROLE_OR_ANON_KEY";
const char* NODE_ID       = "ESP32-NODE-01";

// Hardware pin assignments
#define PIN_DHT_SENSOR    4     // DHT22 digital temperature sensor
#define PIN_ACS712_ADC    34    // ACS712-30A current sensor (ADC1)
#define PIN_ZMPT101B_ADC  35    // ZMPT101B AC voltage sensor (ADC1)
#define PIN_STATUS_LED    2     // On-board anomaly alert LED

#define DHTTYPE             DHT22
#define SAMPLE_INTERVAL     2000UL  // DHT22 requires >= 2s between reads
#define WINDOW_SIZE         40
#define Z_SCORE_THRESHOLD   2.20f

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
  if (count <= 0) {
    mean = lastValidTemp;
    stdDev = 0.5f;
    return;
  }

  float sum = 0.0f;
  for (int i = 0; i < count; i++) sum += buf[i];
  mean = sum / count;

  float varianceSum = 0.0f;
  for (int i = 0; i < count; i++) {
    float diff = buf[i] - mean;
    varianceSum += diff * diff;
  }
  stdDev = sqrt(varianceSum / max(1, count - 1));
  if (stdDev < 0.15f) stdDev = 0.15f; // Noise floor clamp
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

  Serial.printf("[EdgePulse] Booting Node %s...\n", NODE_ID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  // Non-blocking 4-second Wi-Fi attempt so USB Serial still runs offline
  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 4000) {
    delay(250);
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[EdgePulse] Wi-Fi connected. IP: %s | RSSI: %d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.println("[EdgePulse] Wi-Fi unavailable, streaming over USB Serial only.");
  }
}

void handleSerialCommands() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (!line.startsWith("{")) return;

  StaticJsonDocument<192> cmdDoc;
  if (deserializeJson(cmdDoc, line)) return;

  const char* cmd = cmdDoc["cmd"] | "";
  if (strcmp(cmd, "PING") == 0) {
    Serial.printf("{\"ack\":\"PONG\",\"node_id\":\"%s\",\"z_threshold\":%.2f}\n", NODE_ID, activeZThreshold);
  } else if (strcmp(cmd, "SET_THRESHOLD") == 0 && cmdDoc.containsKey("z")) {
    float nextZ = cmdDoc["z"].as<float>();
    if (nextZ >= 1.0f && nextZ <= 5.0f) {
      activeZThreshold = nextZ;
      Serial.printf("{\"ack\":\"THRESHOLD_UPDATED\",\"z_threshold\":%.2f}\n", activeZThreshold);
    }
  } else if (strcmp(cmd, "REBOOT") == 0) {
    Serial.println("{\"ack\":\"REBOOTING\"}");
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
  Serial.println(jsonPayload);

  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SUPABASE_URL);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("apikey", SUPABASE_KEY);
    http.addHeader("Authorization", String("Bearer ") + SUPABASE_KEY);
    http.addHeader("Prefer", "return=minimal");

    int httpResponseCode = http.POST(jsonPayload);
    if (httpResponseCode >= 400) {
      Serial.printf("[EdgePulse] Supabase POST Error: HTTP %d\n", httpResponseCode);
    }
    http.end();
  }
}
