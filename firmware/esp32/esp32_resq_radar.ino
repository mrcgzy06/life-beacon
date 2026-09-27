/*
 * LifeBeacon - ESP32 Open-Hardware Disaster Radar Wand
 * Open-Source Search & Rescue Debris Scanner
 * 
 * Hardware:
 *  - ESP32-WROOM-32 or ESP32-S3 board (~$4)
 *  - 0.96" SSD1306 I2C OLED Display (SDA: GPIO 21, SCL: GPIO 22)
 *  - Piezo Buzzer (GPIO 25)
 * 
 * Function:
 *  - Continuously scans for 2.4GHz BLE Advertising packets matching 'RQ' (0x52 0x51)
 *  - Computes CRC16-CCITT to reject corrupted noise packets
 *  - Displays survivor triage info: Blood Group, Trapped/Conscious status, Battery %, Depth
 *  - Emits Geiger-counter audio feedback that beeps faster as signal strength increases
 */

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEUtils.h>
#include <BLEScan.h>
#include <BLEAdvertisedDevice.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET    -1
#define SCREEN_ADDRESS 0x3C

#define BUZZER_PIN 25
#define SCAN_TIME_SECONDS 2

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
BLEScan* pBLEScan;

const uint8_t LCP_MAGIC_0 = 0x52; // 'R'
const uint8_t LCP_MAGIC_1 = 0x51; // 'Q'

const char* BLOOD_NAMES[] = {
  "UNK", "A+", "A-", "B+", "B-", "AB+", "AB-", "0+", "0-"
};

// Fast CRC16-CCITT (Poly 0x1021, Init 0xFFFF)
uint16_t computeCRC16(const uint8_t* data, size_t length) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < length; i++) {
    crc ^= ((uint16_t)data[i] << 8);
    for (uint8_t bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = (crc << 1) ^ 0x1021;
      } else {
        crc = crc << 1;
      }
    }
  }
  return crc;
}

// 1D Kalman Filter for RSSI
float estimatedRSSI = -90.0;
float errorCovarianceP = 1.0;
const float processNoiseQ = 0.15;
const float measurementNoiseR = 3.5;
bool kalmanInit = false;

float updateKalmanRSSI(float rawRssi) {
  if (!kalmanInit) {
    estimatedRSSI = rawRssi;
    kalmanInit = true;
    return estimatedRSSI;
  }
  float p_pred = errorCovarianceP + processNoiseQ;
  float k_gain = p_pred / (p_pred + measurementNoiseR);
  estimatedRSSI = estimatedRSSI + k_gain * (rawRssi - estimatedRSSI);
  errorCovarianceP = (1.0 - k_gain) * p_pred;
  return estimatedRSSI;
}

// Structure to hold current closest survivor
struct SurvivorRecord {
  uint32_t uid;
  bool isConscious;
  bool isTrapped;
  bool hasSevereBleeding;
  uint8_t companionCount;
  uint8_t bloodGroup;
  uint8_t batteryPercent;
  int16_t barometricDeltaMeters10;
  int rawRssi;
  float filteredRssi;
  unsigned long lastSeenMs;
} activeSurvivor;

bool survivorFound = false;

class LifeBeaconCallbacks : public BLEAdvertisedDeviceCallbacks {
  void onResult(BLEAdvertisedDevice advertisedDevice) {
    if (!advertisedDevice.haveServiceData()) return;

    std::string serviceData = advertisedDevice.getServiceData();
    const uint8_t* payload = (const uint8_t*)serviceData.data();
    size_t length = serviceData.length();

    if (length < 17) return;

    // Check Magic 'RQ'
    if (payload[0] != LCP_MAGIC_0 || payload[1] != LCP_MAGIC_1) return;

    // Verify CRC16
    uint16_t receivedCrc = ((uint16_t)payload[15] << 8) | payload[16];
    if (computeCRC16(payload, 15) != receivedCrc) {
      Serial.println("[CRC FAIL] Dropping corrupted debris packet");
      return;
    }

    // Parse packet
    uint32_t uid = ((uint32_t)payload[3] << 24) | ((uint32_t)payload[4] << 16) |
                   ((uint32_t)payload[5] << 8)  | (uint32_t)payload[6];

    uint8_t vitals = payload[7];
    bool conscious = (vitals & 0x01) != 0;
    bool trapped   = (vitals & 0x02) != 0;
    bool bleeding  = (vitals & 0x04) != 0;
    uint8_t companions = (vitals >> 4) & 0x07;

    uint8_t med = payload[8];
    uint8_t blood = med & 0x0F;
    if (blood > 8) blood = 0;

    uint8_t battery = payload[9] & 0x7F;
    int16_t baroDelta = ((int16_t)payload[11] << 8) | payload[12];

    int rssi = advertisedDevice.getRSSI();
    float fRssi = updateKalmanRSSI(rssi);

    // Update active survivor
    activeSurvivor.uid = uid;
    activeSurvivor.isConscious = conscious;
    activeSurvivor.isTrapped = trapped;
    activeSurvivor.hasSevereBleeding = bleeding;
    activeSurvivor.companionCount = companions;
    activeSurvivor.bloodGroup = blood;
    activeSurvivor.batteryPercent = battery;
    activeSurvivor.barometricDeltaMeters10 = baroDelta;
    activeSurvivor.rawRssi = rssi;
    activeSurvivor.filteredRssi = fRssi;
    activeSurvivor.lastSeenMs = millis();
    survivorFound = true;

    // Trigger Geiger audio click
    int beepDelay = map(constrain((int)fRssi, -95, -45), -95, -45, 600, 30);
    tone(BUZZER_PIN, 2400, 15);
    
    Serial.printf(">> [SURVIVOR FOUND] UID: %08X RSSI: %d dBm Blood: %s Bat: %d%%\n",
                  uid, rssi, BLOOD_NAMES[blood], battery);
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);

  // Initialize OLED
  if (display.begin(SSD1306_SWITCHCAPVCC, SCREEN_ADDRESS)) {
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(10, 15);
    display.println("LifeBeacon Radar");
    display.setCursor(10, 30);
    display.println("v1.0.0 AFAD/AKUT Wand");
    display.display();
    delay(1000);
  }

  // Initialize BLE Scanner
  BLEDevice::init("LifeBeacon-Radar");
  pBLEScan = BLEDevice::getScan();
  pBLEScan->setAdvertisedDeviceCallbacks(new LifeBeaconCallbacks());
  pBLEScan->setActiveScan(true); // Active scan for higher accuracy
  pBLEScan->setInterval(100);
  pBLEScan->setWindow(99);
}

void loop() {
  // Start 2-second scan batch
  pBLEScan->start(SCAN_TIME_SECONDS, false);
  pBLEScan->clearResults();

  display.clearDisplay();

  // If signal timed out (> 6 seconds without chirp)
  if (survivorFound && (millis() - activeSurvivor.lastSeenMs < 6000)) {
    display.setTextSize(1);
    display.setCursor(0, 0);
    display.printf("! ENKAZ KAZAZEDE !");
    
    // Proximity bar
    int barWidth = map(constrain((int)activeSurvivor.filteredRssi, -95, -45), -95, -45, 0, 128);
    display.fillRect(0, 10, barWidth, 6, SSD1306_WHITE);

    display.setCursor(0, 20);
    display.printf("RSSI:%d dBm (F:%.0f)", activeSurvivor.rawRssi, activeSurvivor.filteredRssi);

    display.setCursor(0, 32);
    display.printf("KAN: %s  PIL: %%%d", BLOOD_NAMES[activeSurvivor.bloodGroup], activeSurvivor.batteryPercent);

    display.setCursor(0, 44);
    if (!activeSurvivor.isConscious) {
      display.print("[BILINCSİZ / KRITIK]");
    } else if (activeSurvivor.hasSevereBleeding) {
      display.print("[AGIR KANAMA]");
    } else {
      display.print("[BILINC ACIK - SIKISMIS]");
    }

    display.setCursor(0, 56);
    if (activeSurvivor.companionCount > 0) {
      display.printf("+%d Kisi daha yaninda", activeSurvivor.companionCount);
    } else {
      display.print("Tek kazazede");
    }

  } else {
    // Scanning state
    survivorFound = false;
    display.setTextSize(1);
    display.setCursor(15, 20);
    display.println("TARANIYOR...");
    display.setCursor(5, 38);
    display.println("Enkaz Ustu Tarama Modu");
    display.drawRect(10, 50, 108, 8, SSD1306_WHITE);
    int progress = (millis() / 50) % 108;
    display.fillRect(10, 50, progress, 8, SSD1306_WHITE);
  }

  display.display();
}
