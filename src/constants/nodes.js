export const NODE_CONFIGS = {
  'ESP32-NODE-01': {
    id: 'ESP32-NODE-01',
    name: 'Cold Storage Unit A',
    location: 'Zone 1 — Walk-In Chiller',
    nominalTemp: 4.0,
    tempStdBase: 0.22,
    nominalPower: 180,
    powerStdBase: 6.5,
    nominalVoltage: 230.0,
    baseRssi: -58,
    freeHeap: 248.4,
    mac: '24:6F:28:1A:9C:01',
    firmware: 'v2.5.0-usb'
  },
  'ESP32-NODE-02': {
    id: 'ESP32-NODE-02',
    name: 'Main Distribution Panel',
    location: 'Zone 2 — Electrical Room',
    nominalTemp: 38.5,
    tempStdBase: 0.45,
    nominalPower: 1450,
    powerStdBase: 28.0,
    nominalVoltage: 228.0,
    baseRssi: -64,
    freeHeap: 236.8,
    mac: '24:6F:28:1A:9C:02',
    firmware: 'v2.5.0-usb'
  },
  'ESP32-NODE-03': {
    id: 'ESP32-NODE-03',
    name: 'Network & Server Rack',
    location: 'Zone 3 — Comms Closet',
    nominalTemp: 27.0,
    tempStdBase: 0.30,
    nominalPower: 620,
    powerStdBase: 14.0,
    nominalVoltage: 231.0,
    baseRssi: -51,
    freeHeap: 254.2,
    mac: '24:6F:28:1A:9C:03',
    firmware: 'v2.5.0-usb'
  }
};

export const WINDOW_SIZE = 40;
