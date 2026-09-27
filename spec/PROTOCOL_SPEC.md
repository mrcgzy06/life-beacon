# LifeBeacon Chirp Protocol Specification (LCP-v1)

**Standard:** Open Disaster Telemetry & Proximity Protocol  
**Version:** 1.0.0-draft  
**Transport:** Bluetooth Low Energy (BLE) Advertising (Legacy 31-Byte Frame)  
**Status:** Open Source Humanitarian Standard  

---

## 1. Abstract
In catastrophic events (earthquakes, structural collapses, landslides), cellular base stations and terrestrial IP networks often fail instantly. Survivors trapped under rubble possess smartphones with surviving batteries that can emit wireless beacons for 72+ hours. 

The **LifeBeacon Chirp Protocol (LCP-v1)** defines a standardized, compact, binary telemetry payload optimized for extreme power efficiency, high noise resistance through collapsed building materials (concrete, rebar, brick, dust), and real-time survivor triage without internet or SIM connectivity.

---

## 2. BLE Physical Layer Requirements

| Parameter | Recommended Value | Rationale |
| :--- | :--- | :--- |
| **PHY** | 1M PHY (Bluetooth 4.0+) | Supported by 99.9% of all existing smart devices. |
| **Packet Size** | $\le 31$ Bytes (Legacy Frame) | Does not require Bluetooth 5.0 Extended Advertising. |
| **Transmit Power** | $+4\text{ dBm}$ to $+8\text{ dBm}$ (High) | Maximizes signal penetration through concrete while balancing battery. |
| **Chirp Interval** | $1500\text{ ms} - 3000\text{ ms}$ | Balances collision reduction in dense collapses with survivor battery life ($\ge 72\text{ hours}$). |
| **Tx Power Field** | Calibrated RSSI at 1 meter included in BLE header for distance derivation. |

---

## 3. LCP-v1 Binary Frame Structure

The LCP-v1 Service Data payload occupies **17 bytes** (excluding BLE advertising headers):

```
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          Magic 'RQ'           |    Ver/Type   |   UID [0..7]  |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                          UID [8..31]                          |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|  Vital Flags  | Triage/Medical|   Battery %   | Battery Hours |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|       Barometric Delta        |        Sequence Counter       |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          CRC16-CCITT          |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

### 3.1 Field Breakdown

| Byte Offset | Field Name | Data Type | Description |
| :--- | :--- | :--- | :--- |
| **0 - 1** | **Magic Identifier** | `uint16_be` | Constant `0x5251` (ASCII `"RQ"` for ResQ). Identifies legitimate LifeBeacon frames. |
| **2** | **Version & Type** | `uint8` | High 4 bits: Protocol Version (`0x1`). Low 4 bits: Packet Type (`0x0` = Emergency Chirp, `0x1` = Acknowledgment/Rescuer Echo). |
| **3 - 6** | **Survivor Ephemeral UID** | `uint32_be` | Pseudorandom rotated 32-bit ID to prevent long-term tracking while maintaining rescuer de-duplication under rubble. |
| **7** | **Vital Status Flags** | `uint8` | Bitmask describing physical condition: <br>• **Bit 0:** Conscious (`1`) / Unconscious (`0`)<br>• **Bit 1:** Trapped/Immobile (`1`) / Mobile (`0`)<br>• **Bit 2:** Severe Bleeding or Trauma (`1`)<br>• **Bit 3:** Acoustic distress detected (microphone detected shouting/tapping) (`1`)<br>• **Bits 4-6:** Companion survivor count (0 = alone, 1-6 = count, 7 = 7+ people)<br>• **Bit 7:** Reserved |
| **8** | **Triage & Medical** | `uint8` | • **Bits 0-3:** Blood Group (0: Unknown, 1: A+, 2: A-, 3: B+, 4: B-, 5: AB+, 6: AB-, 7: O+, 8: O-)<br>• **Bits 4-5:** Age Demographic (0: Adult, 1: Child, 2: Infant, 3: Elderly)<br>• **Bit 6:** High-risk chronic condition (Diabetes/Insulin, Asthma, Heart condition)<br>• **Bit 7:** Reserved |
| **9** | **Battery Level** | `uint8` | • **Bits 0-6:** Battery percentage ($0 - 100\%$).<br>• **Bit 7:** External power connected ($1 = \text{charging}$). |
| **10** | **Battery Hours Left** | `uint8` | Estimated hours remaining before phone battery dies ($0 - 255$ hours). |
| **11 - 12** | **Barometric Delta** | `int16_be` | Relative altitude difference from surface baseline in steps of $0.1\text{ meters}$ (Signed: $-50 = -5.0\text{ meters}$ below surface). If no sensor: `0x7FFF`. |
| **13 - 14** | **Sequence Number** | `uint16_be` | Increments with each chirp broadcast. Allows rescuers to detect packet loss rate and signal stability. |
| **15 - 16** | **CRC16-CCITT** | `uint16_be` | Checksum computed over bytes $0$ to $14$ (Polynomial: `0x1021`, Initial: `0xFFFF`). Corrupted packets through concrete dust/multipath interference are immediately dropped. |

---

## 4. iOS Background Fallback Mapping (iBeacon Compatibility)

Due to Apple CoreBluetooth background limitations when the phone screen is locked:
* **UUID:** `4c494645-4243-4e30-5245-535155453031` (`"LIFEBCN0RESQUE01"`)
* **Major (16-bit):**
  * Bits 12-15 (4 bits): Version (`0x1`)
  * Bits 8-11 (4 bits): Vital Flags (Conscious, Trapped, Bleeding, Audio)
  * Bits 4-7 (4 bits): Blood Group ($0-8$)
  * Bits 0-3 (4 bits): Age Demographic & High-Risk
* **Minor (16-bit):**
  * Bits 9-15 (7 bits): Battery Percentage ($0-100\%$)
  * Bits 0-8 (9 bits): Truncated Ephemeral UID Hash

This ensures that iOS devices locked in victims' pockets continue to broadcast vital triage telemetry without violating Apple background power policies.

---

## 5. Propagation & Distance Estimation Model

Signal attenuation through debris differs drastically from free space. LifeBeacon scanners apply the **Debris Log-Distance Path Loss Model**:

$$RSSI(d) = RSSI_0 - 10 \cdot n \cdot \log_{10}\left(\frac{d}{d_0}\right) - L_{\text{debris}}$$

Where:
* $RSSI_0$: Calibrated signal strength at $d_0 = 1\text{ meter}$ (typically $-59\text{ dBm}$ to $-65\text{ dBm}$).
* $n$: Path loss exponent ($2.0$ in free space, $3.5 - 4.5$ in concrete rubble).
* $L_{\text{debris}}$: Additional attenuation from collapsed structural elements ($\approx 10\text{ dB} - 25\text{ dB}$ per solid reinforced concrete slab).
* Scanners use a **1D Adaptive Kalman Filter** to smooth out multipath reflection spikes before computing distance and heading.
