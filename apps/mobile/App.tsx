/**
 * LifeBeacon Mobile Master Application Entrypoint
 * Cross-Platform Android & iOS Emergency USAR Telemetry System
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  LogBox,
  Image,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SurvivorScreen } from './src/SurvivorScreen';
import { RadarScreen } from './src/RadarScreen';
import { SurvivalGuide } from './src/SurvivalGuide';

// Sarı uyarı kutularının afet ve test anında ekranı kaplamasını engelle
LogBox.ignoreAllLogs(true);

type AppMode = 'SURVIVOR' | 'RADAR' | 'GUIDE' | 'INFO';

export default function App() {
  const [currentMode, setCurrentMode] = useState<AppMode>('SURVIVOR');

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor="#070B12" />

        {/* Main Screen Content */}
        <View style={styles.container}>
          {currentMode === 'SURVIVOR' && <SurvivorScreen />}
          {currentMode === 'RADAR' && <RadarScreen />}
          {currentMode === 'GUIDE' && <SurvivalGuide />}
          {currentMode === 'INFO' && <InfoScreen />}
        </View>

      {/* Bottom Tactical Navigation Bar */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navTab, currentMode === 'SURVIVOR' ? styles.navTabActiveRed : null]}
          onPress={() => setCurrentMode('SURVIVOR')}
        >
          <Text style={styles.navIcon}>📡</Text>
          <Text
            style={[
              styles.navText,
              currentMode === 'SURVIVOR' ? styles.navTextActiveRed : null,
            ]}
          >
            AFET FENERİ
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, currentMode === 'RADAR' ? styles.navTabActiveCyan : null]}
          onPress={() => setCurrentMode('RADAR')}
        >
          <Text style={styles.navIcon}>🔍</Text>
          <Text
            style={[
              styles.navText,
              currentMode === 'RADAR' ? styles.navTextActiveCyan : null,
            ]}
          >
            ENKAZ RADARI
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, currentMode === 'GUIDE' ? styles.navTabActiveGreen : null]}
          onPress={() => setCurrentMode('GUIDE')}
        >
          <Text style={styles.navIcon}>📖</Text>
          <Text
            style={[
              styles.navText,
              currentMode === 'GUIDE' ? styles.navTextActiveGreen : null,
            ]}
          >
            İLK YARDIM
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navTab, currentMode === 'INFO' ? styles.navTabActiveBlue : null]}
          onPress={() => setCurrentMode('INFO')}
        >
          <Text style={styles.navIcon}>ℹ️</Text>
          <Text
            style={[
              styles.navText,
              currentMode === 'INFO' ? styles.navTextActiveBlue : null,
            ]}
          >
            SİSTEM BİLGİSİ
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
    </SafeAreaProvider>
  );
}

function InfoScreen() {
  return (
    <ScrollView style={styles.infoContainer} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <View style={{ alignItems: 'center', marginBottom: 16 }}>
        <Image
          source={require('./assets/lifebeacon_emblem.jpg')}
          style={{ width: 64, height: 64, borderRadius: 14, borderWidth: 1.5, borderColor: '#0284C7', marginBottom: 12 }}
          resizeMode="cover"
        />
        <Text style={styles.infoTitle}>LİFEBEACON AFET EKOSİSTEMİ</Text>
        <Text style={styles.infoSub}>LCP-v1.0 (LifeBeacon Chirp Protocol // 2.4GHz USAR)</Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoCardHeader}>📡 NASIL ÇALIŞIR?</Text>
        <Text style={styles.infoCardText}>
          Bu uygulama internet, hücresel şebeke veya SIM kart gerektirmez. Deprem veya bina çökmesi durumunda telefonunuzun 2.4GHz BLE çipini kullanarak 17 baytlık optimize bir hayat sinyali fırlatır.
        </Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoCardHeader}>🔋 72-96 SAAT HAYATTA KALMA STRATEJİSİ</Text>
        <Text style={styles.infoCardText}>
          Fener modundayken ekran OLED siyahına çekilir, Wi-Fi ve hücresel çipler kapatılır. Her 2 saniyede bir 40ms süren mikro sinyal darbesi fırlatarak bataryayı 72+ saat boyunca korur.
        </Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoCardHeader}>📐 3D TRİANGÜLASYON VE RADAR</Text>
        <Text style={styles.infoCardText}>
          Arama kurtarma ekipleri enkaz üzerinde radarı açtığında, Kalman filtreli mesafe ve barometrik basınç farkıyla kurbanın enkaz altında kaç metre derinde olduğunu santimetre hassasiyetinde hesaplar.
        </Text>
      </View>

      <View style={styles.infoCard}>
        <Text style={styles.infoCardHeader}>🛡️ GİZLİLİK VE MAHREMİYET</Text>
        <Text style={styles.infoCardText}>
          İsim, telefon numarası veya kimlik bilgisi asla açık radyo bandında yayınlanmaz. Yalnızca 4 baytlık geçici UID ve tıbbi triyaj durumu (kan grubu vb.) iletilir.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#070B12',
  },
  container: {
    flex: 1,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#0D1321',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingVertical: 8,
    paddingHorizontal: 10,
    justifyContent: 'space-around',
  },
  navTab: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  navTabActiveRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  navTabActiveCyan: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
  },
  navTabActiveGreen: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
  },
  navTabActiveBlue: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
  },
  navIcon: {
    fontSize: 18,
    marginBottom: 2,
  },
  navText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  navTextActiveRed: {
    color: '#EF4444',
  },
  navTextActiveCyan: {
    color: '#38BDF8',
  },
  navTextActiveGreen: {
    color: '#22C55E',
  },
  navTextActiveBlue: {
    color: '#60A5FA',
  },
  infoContainer: {
    flex: 1,
    backgroundColor: '#070B12',
  },
  infoTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#38BDF8',
    letterSpacing: 1,
    textAlign: 'center',
  },
  infoSub: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 20,
    fontFamily: 'monospace',
  },
  infoCard: {
    backgroundColor: '#0F172A',
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 12,
  },
  infoCardHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#F8FAFC',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  infoCardText: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 18,
  },
});
