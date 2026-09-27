/**
 * TacticalCompass (360° Arama Kurtarma Yön ve Kerteriz Pusulası)
 * Military-grade circular HUD compass providing real-time bearing direction,
 * distance, depth, and orientation towards trapped survivors.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import * as Location from 'expo-location';
import { DecodedBeacon, GpsLocation, TriagePriority } from '@lifebeacon/core';

interface TacticalCompassProps {
  survivor: DecodedBeacon;
  rescuerLocation: GpsLocation | null;
  onClose: () => void;
}

const { width } = Dimensions.get('window');
const COMPASS_SIZE = Math.min(width - 64, 280);

export const TacticalCompass: React.FC<TacticalCompassProps> = ({
  survivor,
  rescuerLocation,
  onClose,
}) => {
  const [deviceHeading, setDeviceHeading] = useState<number>(0);
  const [headingAccuracy, setHeadingAccuracy] = useState<number>(0);

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;

    Location.watchHeadingAsync((headingData) => {
      // Use true heading if available, otherwise magnetic heading
      const heading = headingData.trueHeading >= 0 ? headingData.trueHeading : headingData.magHeading;
      setDeviceHeading(heading);
      setHeadingAccuracy(headingData.accuracy);
    }).then((sub) => {
      subscription = sub;
    }).catch((err) => {
      console.log('[Tactical Compass] Pusula izleme baslatilamadi:', err);
    });

    return () => {
      subscription?.remove();
    };
  }, []);

  // Calculate Forward Azimuth (Bearing) from rescuer to survivor GPS
  const calculateBearing = (start: GpsLocation, end: { latitude: number; longitude: number }): number => {
    const lat1 = (start.latitude * Math.PI) / 180;
    const lon1 = (start.longitude * Math.PI) / 180;
    const lat2 = (end.latitude * Math.PI) / 180;
    const lon2 = (end.longitude * Math.PI) / 180;

    const dLon = lon2 - lon1;
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x =
      Math.cos(lat1) * Math.sin(lat2) -
      Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

    let brng = (Math.atan2(y, x) * 180) / Math.PI;
    return (brng + 360) % 360;
  };

  const hasGps = !!(rescuerLocation && survivor.gpsLocation);
  const targetBearing = hasGps
    ? calculateBearing(rescuerLocation!, survivor.gpsLocation!)
    : 0;

  // The angle to rotate the needle relative to device orientation
  const relativeAngle = hasGps
    ? (targetBearing - deviceHeading + 360) % 360
    : (360 - deviceHeading) % 360;

  const isRed = survivor.triage.priority === TriagePriority.IMMEDIATE_RED;
  const isYellow = survivor.triage.priority === TriagePriority.DELAYED_YELLOW;
  const themeColor = isRed ? '#EF4444' : isYellow ? '#F59E0B' : '#22C55E';

  const getCardinalDirection = (deg: number): string => {
    const directions = ['K (Kuzey)', 'KD', 'D (Doğu)', 'GD', 'G (Güney)', 'GB', 'B (Batı)', 'KB'];
    const index = Math.round(((deg % 360) / 45)) % 8;
    return directions[index];
  };

  return (
    <View style={styles.overlay}>
      <View style={[styles.modalCard, { borderColor: themeColor }]}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: themeColor }]}>
              🧭 360° TAKTİK KERTERİZ PUSULASI
            </Text>
            <Text style={styles.subtitle}>
              UID: 0x{survivor.uid.toString(16).toUpperCase()} • {survivor.triage.priority}
            </Text>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Tactical Circular Compass HUD */}
        <View style={styles.compassContainer}>
          {/* Compass Outer Dial (Rotates opposite to device heading) */}
          <View
            style={[
              styles.dialCircle,
              {
                transform: [{ rotate: `${-deviceHeading}deg` }],
              },
            ]}
          >
            <Text style={[styles.cardinalText, styles.cardinalN]}>K</Text>
            <Text style={[styles.cardinalText, styles.cardinalE]}>D</Text>
            <Text style={[styles.cardinalText, styles.cardinalS]}>G</Text>
            <Text style={[styles.cardinalText, styles.cardinalW]}>B</Text>

            {/* Dial Crosshair lines */}
            <View style={styles.crosshairVertical} />
            <View style={styles.crosshairHorizontal} />
          </View>

          {/* Needle Layer (Points to Target Survivor) */}
          <View
            style={[
              styles.needleContainer,
              {
                transform: [{ rotate: `${relativeAngle}deg` }],
              },
            ]}
          >
            {/* Arrow Head */}
            <View style={[styles.arrowHead, { borderBottomColor: themeColor }]} />
            <View style={[styles.arrowShaft, { backgroundColor: themeColor }]} />
          </View>

          {/* Center Hub Display */}
          <View style={styles.centerHub}>
            <Text style={styles.hubDistance}>
              ~{survivor.estimatedDistanceMeters?.toFixed(1) || '?'}m
            </Text>
            <Text style={styles.hubLabel}>MESAFE</Text>
          </View>
        </View>

        {/* Telemetry Footer */}
        <View style={styles.telemetryGrid}>
          <View style={styles.telemetryItem}>
            <Text style={styles.telemetryLabel}>Pusula Yönü:</Text>
            <Text style={styles.telemetryVal}>
              {Math.round(deviceHeading)}° {getCardinalDirection(deviceHeading)}
            </Text>
          </View>
          <View style={styles.telemetryItem}>
            <Text style={styles.telemetryLabel}>Hedef Kerteriz:</Text>
            <Text style={[styles.telemetryVal, { color: themeColor }]}>
              {hasGps ? `${Math.round(targetBearing)}°` : 'Sinyal Gücü Bazlı'}
            </Text>
          </View>
          <View style={styles.telemetryItem}>
            <Text style={styles.telemetryLabel}>Tahmini Derinlik:</Text>
            <Text style={styles.telemetryVal}>
              {survivor.barometricDeltaMeters
                ? `${survivor.barometricDeltaMeters.toFixed(1)}m`
                : 'Zemin Seviyesi'}
            </Text>
          </View>
          <View style={styles.telemetryItem}>
            <Text style={styles.telemetryLabel}>Sinyal (Kalman):</Text>
            <Text style={styles.telemetryVal}>{survivor.filteredRssi} dBm</Text>
          </View>
        </View>

        {/* Tactical Guidance Banner */}
        <View style={[styles.guidanceBanner, { backgroundColor: `${themeColor}20` }]}>
          <Text style={[styles.guidanceText, { color: themeColor }]}>
            {hasGps
              ? '🎯 İBRENİN İŞARET ETTİĞİ YÖNE DOĞRU ENKAZI ARAYIN'
              : '📡 SİNYAL GÜCÜNÜN ARTTIĞI YÖNE DOĞRU İLERLEYİN'}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(7, 11, 18, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 9999,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 16,
    borderWidth: 2,
    padding: 16,
    alignItems: 'center',
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    paddingBottom: 10,
  },
  title: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
    fontFamily: 'monospace',
  },
  closeBtn: {
    backgroundColor: '#1E293B',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '900',
  },
  compassContainer: {
    width: COMPASS_SIZE,
    height: COMPASS_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  dialCircle: {
    width: COMPASS_SIZE,
    height: COMPASS_SIZE,
    borderRadius: COMPASS_SIZE / 2,
    borderWidth: 2,
    borderColor: '#334155',
    backgroundColor: '#0B1120',
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardinalText: {
    position: 'absolute',
    color: '#94A3B8',
    fontWeight: '800',
    fontSize: 13,
  },
  cardinalN: {
    top: 8,
    color: '#EF4444',
    fontWeight: '900',
  },
  cardinalE: {
    right: 10,
  },
  cardinalS: {
    bottom: 8,
  },
  cardinalW: {
    left: 10,
  },
  crosshairVertical: {
    position: 'absolute',
    width: 1,
    height: COMPASS_SIZE - 40,
    backgroundColor: '#1E293B',
  },
  crosshairHorizontal: {
    position: 'absolute',
    height: 1,
    width: COMPASS_SIZE - 40,
    backgroundColor: '#1E293B',
  },
  needleContainer: {
    width: 40,
    height: COMPASS_SIZE - 50,
    alignItems: 'center',
    position: 'absolute',
    justifyContent: 'flex-start',
  },
  arrowHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 14,
    borderRightWidth: 14,
    borderBottomWidth: 24,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  arrowShaft: {
    width: 4,
    height: COMPASS_SIZE / 2 - 40,
    borderRadius: 2,
  },
  centerHub: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#0F172A',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  hubDistance: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  hubLabel: {
    color: '#38BDF8',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  telemetryGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 12,
  },
  telemetryItem: {
    width: '48%',
    backgroundColor: '#1E293B',
    padding: 8,
    borderRadius: 6,
  },
  telemetryLabel: {
    color: '#64748B',
    fontSize: 10,
  },
  telemetryVal: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  guidanceBanner: {
    width: '100%',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  guidanceText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
});
