/**
 * RadarScreen (Kurtarma / Arama Modu Ekranı)
 * Search & Rescue mobile radar interface with real-time BLE & Mesh scanning,
 * Kalman distance estimation, START triage sorting, and Live Emergency Haptic/Alert Notifications.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  StatusBar,
  Vibration,
  Switch,
  Linking,
  Image,
  Animated,
  Easing,
} from 'react-native';
import {
  DecodedBeacon,
  BloodGroupLabels,
  BloodGroup,
  TriagePriority,
  GpsLocation,
} from '@lifebeacon/core';
import { MobileScannerService } from './scannerService';
import { TacticalCompass } from './components/TacticalCompass';
import { initGpsTracker, getLastCachedGps } from './services/gpsService';

export const RadarScreen: React.FC = () => {
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [detectedSurvivors, setDetectedSurvivors] = useState<DecodedBeacon[]>([]);
  const [scannerService] = useState<MobileScannerService>(() => new MobileScannerService());
  const [vibrationEnabled, setVibrationEnabled] = useState<boolean>(true);
  const [activeCompassSurvivor, setActiveCompassSurvivor] = useState<DecodedBeacon | null>(null);
  const [rescuerLocation, setRescuerLocation] = useState<GpsLocation | null>(null);
  const prevCountRef = useRef<number>(0);

  // Sonar Tarama Animasyonu
  const sweepAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    initGpsTracker().then((loc) => {
      setRescuerLocation(loc || getLastCachedGps());
    });
  }, []);

  useEffect(() => {
    let loopAnim: Animated.CompositeAnimation | null = null;
    if (isScanning) {
      loopAnim = Animated.loop(
        Animated.timing(sweepAnim, {
          toValue: 1,
          duration: 2200,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      loopAnim.start();
    } else {
      sweepAnim.setValue(0);
    }

    return () => {
      loopAnim?.stop();
    };
  }, [isScanning]);

  useEffect(() => {
    scannerService.setUpdateListener((survivors) => {
      if (survivors.length > prevCountRef.current && vibrationEnabled) {
        try {
          Vibration.vibrate([0, 250, 100, 250]);
        } catch (_) {}
      }
      prevCountRef.current = survivors.length;
      setDetectedSurvivors([...survivors]);
    });

    scannerService.startScanning();

    return () => {
      scannerService.stopScanning();
    };
  }, [vibrationEnabled]);

  const toggleScanning = () => {
    if (isScanning) {
      scannerService.stopScanning();
      setIsScanning(false);
    } else {
      scannerService.startScanning();
      setIsScanning(true);
    }
  };

  const injectTestVictim = (priority: 'RED' | 'YELLOW') => {
    if (priority === 'RED') {
      scannerService.injectTestSurvivor(BloodGroup.A_POS, true, true);
    } else {
      scannerService.injectTestSurvivor(BloodGroup.O_POS, false, false);
    }
  };

  const nearestSurvivor = detectedSurvivors.length > 0 ? detectedSurvivors[0] : null;

  const sweepRotate = sweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const renderSurvivorCard = ({ item }: { item: DecodedBeacon }) => {
    const isRed = item.triage.priority === TriagePriority.IMMEDIATE_RED;
    const isYellow = item.triage.priority === TriagePriority.DELAYED_YELLOW;

    return (
      <View
        style={[
          styles.card,
          isRed ? styles.cardRed : isYellow ? styles.cardYellow : styles.cardGreen,
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={[styles.priorityBadge, isRed ? styles.badgeRed : styles.badgeYellow]}>
            <Text style={styles.priorityBadgeText}>
              {item.triage.priority} ({item.triage.urgencyScore} PUAN)
            </Text>
          </View>
          <Text style={styles.distanceText}>
            ~{item.estimatedDistanceMeters?.toFixed(1)} Metre
          </Text>
        </View>

        <View style={styles.grid}>
          <View style={styles.gridItem}>
            <Text style={styles.gridLabel}>Kan Grubu:</Text>
            <Text style={styles.bloodValue}>{BloodGroupLabels[item.bloodGroup]}</Text>
          </View>
          <View style={styles.gridItem}>
            <Text style={styles.gridLabel}>Sinyal (Kalman):</Text>
            <Text style={styles.gridValue}>{item.filteredRssi} dBm</Text>
          </View>
          <View style={styles.gridItem}>
            <Text style={styles.gridLabel}>Batarya:</Text>
            <Text style={styles.gridValue}>
              %{item.batteryPercent} (~{item.estimatedBatteryHours}s)
            </Text>
          </View>
          <View style={styles.gridItem}>
            <Text style={styles.gridLabel}>Tahmini Derinlik:</Text>
            <Text style={styles.gridValue}>
              {item.barometricDeltaMeters ? `${item.barometricDeltaMeters.toFixed(1)}m` : 'Bilinmiyor'}
            </Text>
          </View>
        </View>

        {/* Triage Flags */}
        <View style={styles.flagsRow}>
          {item.triage.flagsSummary.map((f, i) => (
            <Text key={i} style={styles.flagChip}>
              {f}
            </Text>
          ))}
        </View>

        {/* GNSS / Uydu Konumu */}
        {item.gpsLocation && (
          <View style={styles.gpsCardRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.gpsTitle}>📍 GNSS / GPS UYDU KONUMU</Text>
              <Text style={styles.gpsCoords}>
                {item.gpsLocation.latitude.toFixed(6)}, {item.gpsLocation.longitude.toFixed(6)}
              </Text>
              {item.gpsLocation.accuracyMeters != null && (
                <Text style={styles.gpsAccuracy}>
                  Hassasiyet: ±{item.gpsLocation.accuracyMeters.toFixed(1)}m
                  {item.gpsLocation.altitudeMeters != null ? ` • Rakım: ${item.gpsLocation.altitudeMeters.toFixed(0)}m` : ''}
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={styles.openMapBtn}
              onPress={() => {
                const lat = item.gpsLocation!.latitude;
                const lng = item.gpsLocation!.longitude;
                Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`).catch(() => {});
              }}
            >
              <Text style={styles.openMapBtnText}>HARİTADA AÇ ↗</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 360° Taktik Pusula Butonu */}
        <TouchableOpacity
          style={styles.compassCardBtn}
          onPress={() => setActiveCompassSurvivor(item)}
        >
          <Text style={styles.compassCardBtnText}>🧭 360° TAKTİK PUSULA İLE YÖN BUL</Text>
        </TouchableOpacity>

        <Text style={styles.actionNote}>👉 {item.triage.recommendedAction}</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#070B12" />

      {/* 360° Taktik Pusula HUD Modalı */}
      {activeCompassSurvivor && (
        <TacticalCompass
          survivor={activeCompassSurvivor}
          rescuerLocation={rescuerLocation}
          onClose={() => setActiveCompassSurvivor(null)}
        />
      )}

      {/* CANLI ACİL BİLDİRİM ÇUBUĞU (Kazazede bulunduğunda otomatik parlar) */}
      {nearestSurvivor && (
        <View style={styles.alertBanner}>
          <Text style={styles.alertBannerIcon}>🚨</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.alertBannerTitle}>
              CANLI BİLDİRİM: ENKAZ ALTINDA HAYAT SİNYALİ!
            </Text>
            <Text style={styles.alertBannerSub}>
              En yakın kurban: ~{nearestSurvivor.estimatedDistanceMeters?.toFixed(1)}m mesafede ({BloodGroupLabels[nearestSurvivor.bloodGroup]})
            </Text>
          </View>
        </View>
      )}

      {/* Taktiksel HUD Başlığı */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={require('../assets/lifebeacon_emblem.jpg')}
            style={styles.headerEmblem}
            resizeMode="cover"
          />
          <View>
            <View style={styles.headerTitleRow}>
              <Text style={styles.hudTitle}>ENKAZ TRİYAJ RADARI</Text>
              <View style={styles.usarBadge}>
                <Text style={styles.usarBadgeText}>USAR SAR</Text>
              </View>
            </View>
            <Text style={styles.hudSubtitle}>
              {isScanning ? '● 2.4GHz BLE & Mesh Radar Aktif' : '○ Tarama Duraklatıldı'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.scanBtn, isScanning ? styles.scanBtnActive : null]}
          onPress={toggleScanning}
          activeOpacity={0.8}
        >
          <Text style={styles.scanBtnText}>{isScanning ? 'DURDUR' : 'BAŞLAT'}</Text>
        </TouchableOpacity>
      </View>

      {/* Titreşim ve Bildirim Ayarı */}
      <View style={styles.vibeBar}>
        <Text style={styles.vibeText}>🔔 Kazazede Yakalandığında Titreşimle Bildir:</Text>
        <Switch
          value={vibrationEnabled}
          onValueChange={setVibrationEnabled}
          thumbColor={vibrationEnabled ? '#22C55E' : '#64748B'}
          trackColor={{ false: '#334155', true: '#15803D' }}
        />
      </View>

      {/* Sonar Tarama Banner & Hızlı Test Aksiyonları */}
      <View style={styles.banner}>
        <View style={styles.bannerLeft}>
          {isScanning && (
            <View style={styles.sonarMiniDisplay}>
              <View style={styles.sonarCircle1} />
              <View style={styles.sonarCircle2} />
              <Animated.View
                style={[
                  styles.sonarSweepLine,
                  {
                    transform: [{ rotate: sweepRotate }],
                  },
                ]}
              />
            </View>
          )}
          <Text style={styles.bannerText}>
            Tespit Edilen: <Text style={styles.bannerBold}>{detectedSurvivors.length}</Text>
          </Text>
        </View>

        <View style={styles.testActions}>
          <TouchableOpacity
            style={styles.quickTestBtnRed}
            onPress={() => injectTestVictim('RED')}
          >
            <Text style={styles.quickTestText}>+ Test (Acil Kırmızı)</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.quickTestBtnYellow}
            onPress={() => injectTestVictim('YELLOW')}
          >
            <Text style={styles.quickTestText}>+ Test (Sarı)</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Kurban Kartları Listesi */}
      <FlatList
        data={detectedSurvivors}
        keyExtractor={(item) => item.uid.toString()}
        renderItem={renderSurvivorCard}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          /* Askeri Sonar Scope Kartı */
          <View style={styles.sonarScopeCard}>
            <View style={styles.sonarScopeHeader}>
              <Text style={styles.sonarScopeTitle}>🎯 USAR MESH RADAR SKOPU (1.5km)</Text>
              <Text style={styles.sonarScopeStatus}>
                {isScanning ? 'CANLI TARAMA // 2.4GHz' : 'BEKLEMEDE'}
              </Text>
            </View>
            <View style={styles.sonarImageContainer}>
              <Image
                source={require('../assets/sonar_hud.jpg')}
                style={styles.sonarImage}
                resizeMode="cover"
              />
              {/* Canlı Kurban Hedef Blip'leri */}
              {detectedSurvivors.map((s, idx) => {
                const isRed = s.triage.priority === TriagePriority.IMMEDIATE_RED;
                return (
                  <View key={s.uid || idx} style={styles.blipTarget}>
                    <View style={[styles.blipDot, isRed ? styles.blipDotRed : styles.blipDotYellow]} />
                    <Text style={[styles.blipText, isRed ? styles.blipTextRed : styles.blipTextYellow]}>
                      K-{idx + 1} ({s.estimatedDistanceMeters ? `${s.estimatedDistanceMeters.toFixed(1)}m` : 'YAKIN'})
                    </Text>
                  </View>
                );
              })}
            </View>
            <View style={styles.sonarScopeFooter}>
              <Text style={styles.sonarScopeFooterText}>
                Kalman Filtreli RSSI & Barometrik USAR Taraması: %85 Yapısal Penetrasyon
              </Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>📡</Text>
            <Text style={styles.emptyText}>Menzilde LifeBeacon Sinyali Bekleniyor...</Text>
            <Text style={styles.emptySub}>
              Diğer telefonunuzda "AFET FENERİ" sekmesindeki büyük kırmızı butona basın. Sinyal fırlatıldığı anda buraya canlı bildirim, triyaj kartı ve mesafe düşecektir.
            </Text>
            <TouchableOpacity
              style={styles.bigTestBtn}
              onPress={() => injectTestVictim('RED')}
              activeOpacity={0.8}
            >
              <Text style={styles.bigTestBtnText}>🧪 Anında Test Kazazedesi Fırlat (Kırmızı)</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070B12',
  },
  alertBanner: {
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#991B1B',
  },
  alertBannerIcon: {
    fontSize: 24,
  },
  alertBannerTitle: {
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 0.5,
  },
  alertBannerSub: {
    color: '#FEE2E2',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0D1321',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerEmblem: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0284C7',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hudTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#38BDF8',
    letterSpacing: 0.5,
  },
  usarBadge: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 0.8,
    borderColor: '#0284C7',
  },
  usarBadgeText: {
    color: '#38BDF8',
    fontSize: 8.5,
    fontWeight: '800',
  },
  hudSubtitle: {
    fontSize: 10.5,
    color: '#22C55E',
    marginTop: 2,
    fontWeight: '600',
  },
  scanBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  scanBtnActive: {
    backgroundColor: '#DC2626',
  },
  scanBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 11,
    letterSpacing: 0.5,
  },
  vibeBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    backgroundColor: '#0B1120',
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  vibeText: {
    color: '#94A3B8',
    fontSize: 11,
  },
  banner: {
    backgroundColor: '#111827',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sonarMiniDisplay: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#0284C7',
    backgroundColor: '#081426',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  sonarCircle1: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 0.8,
    borderColor: 'rgba(56, 189, 248, 0.4)',
  },
  sonarCircle2: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22C55E',
  },
  sonarSweepLine: {
    position: 'absolute',
    width: 22,
    height: 1.5,
    backgroundColor: '#38BDF8',
    opacity: 0.8,
  },
  bannerText: {
    color: '#94A3B8',
    fontSize: 12,
  },
  bannerBold: {
    color: '#38BDF8',
    fontWeight: '800',
  },
  testActions: {
    flexDirection: 'row',
    gap: 6,
  },
  quickTestBtnRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  quickTestBtnYellow: {
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  quickTestText: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '700',
  },
  listContainer: {
    padding: 14,
    gap: 12,
  },

  /* Sonar Scope Kartı */
  sonarScopeCard: {
    backgroundColor: '#0B1324',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#0284C7',
    overflow: 'hidden',
    marginBottom: 12,
  },
  sonarScopeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#070F1E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(56, 189, 248, 0.2)',
  },
  sonarScopeTitle: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  sonarScopeStatus: {
    color: '#22C55E',
    fontSize: 9.5,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  sonarImageContainer: {
    width: '100%',
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
    position: 'relative',
  },
  sonarImage: {
    width: 220,
    height: 220,
  },
  blipTarget: {
    position: 'absolute',
    top: 50,
    right: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.8,
    borderColor: '#EF4444',
  },
  blipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  blipDotRed: {
    backgroundColor: '#EF4444',
  },
  blipDotYellow: {
    backgroundColor: '#F59E0B',
  },
  blipText: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  blipTextRed: {
    color: '#FCA5A5',
  },
  blipTextYellow: {
    color: '#FDE68A',
  },
  sonarScopeFooter: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#070E1A',
  },
  sonarScopeFooterText: {
    color: '#64748B',
    fontSize: 10,
    textAlign: 'center',
  },

  /* Kart Stilleri */
  card: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1.5,
  },
  cardRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderColor: '#EF4444',
  },
  cardYellow: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderColor: '#F59E0B',
  },
  cardGreen: {
    backgroundColor: 'rgba(34, 197, 94, 0.08)',
    borderColor: '#22C55E',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  priorityBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  badgeRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    color: '#FCA5A5',
  },
  badgeYellow: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    color: '#FDE68A',
  },
  distanceText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  gridItem: {
    width: '48%',
    backgroundColor: '#0F172A',
    padding: 8,
    borderRadius: 6,
  },
  gridLabel: {
    color: '#64748B',
    fontSize: 10,
    marginBottom: 2,
  },
  gridValue: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  bloodValue: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '800',
  },
  flagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  flagChip: {
    backgroundColor: '#1E293B',
    color: '#94A3B8',
    fontSize: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  actionNote: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    color: '#64748B',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },
  bigTestBtn: {
    marginTop: 16,
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  bigTestBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  gpsCardRow: {
    backgroundColor: '#022C22',
    borderWidth: 1,
    borderColor: '#059669',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gpsTitle: {
    color: '#34D399',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  gpsCoords: {
    color: '#F0FDF4',
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  gpsAccuracy: {
    color: '#A7F3D0',
    fontSize: 10,
    marginTop: 2,
  },
  openMapBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  openMapBtnText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  compassCardBtn: {
    backgroundColor: '#0369A1',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 6,
  },
  compassCardBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
