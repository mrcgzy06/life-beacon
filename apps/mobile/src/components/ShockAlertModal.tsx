/**
 * ShockAlertModal (Türkiye Deprem Erken Uyarı ve Acil Durum Modalı)
 *
 * Türkiye'deki Google Deprem Uyarıları Sistemi & AFAD standartlarında:
 * 1. P-Dalgası tespitinde sarsıntı gelmeden önce 12 saniyelik erken uyarı, çift tonlu siren ve görsel ilerleme çubuğu.
 * 2. Resmi "ÇÖK, KAPAN, TUTUN" görsel şeması ve net hayati talimatlar.
 * 3. Sarsıntı sonrası durum kontrolü (Güvendeyim vs Enkaz Altındayım).
 * 4. Kazazede baygınsa veya yanıt vermezse otomatik 110dB düdük ve feneri başlatır.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Vibration,
  Image,
  Animated,
  Easing,
  ScrollView,
  Platform,
} from 'react-native';
import { EarthquakeAlertEvent } from '../services/shockSensorService';
import { startEarthquakeSiren, stopEarthquakeSiren } from '../services/audioWhistle';

interface ShockAlertModalProps {
  visible: boolean;
  alertEvent: EarthquakeAlertEvent | null;
  onCancel: () => void;
  onConfirmSos: () => void;
}

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export const ShockAlertModal: React.FC<ShockAlertModalProps> = ({
  visible,
  alertEvent,
  onCancel,
  onConfirmSos,
}) => {
  // Aşama 1: 'COUNTDOWN' (Sarsıntı Gelmeden Önce Erken Uyarı)
  // Aşama 2: 'CHECK_STATUS' (Sarsıntı Sırasında / Sonrasında Durum Kontrolü)
  const [phase, setPhase] = useState<'COUNTDOWN' | 'CHECK_STATUS'>('COUNTDOWN');
  const [totalCountdown, setTotalCountdown] = useState<number>(12);
  const [countdown, setCountdown] = useState<number>(12);
  const [autoSosTimer, setAutoSosTimer] = useState<number>(20);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const onConfirmSosRef = useRef(onConfirmSos);
  onConfirmSosRef.current = onConfirmSos;

  // Yanıp sönen kırmızı/sarı uyarı çerçevesi animasyonu
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const stopAllAlerts = () => {
    try {
      Vibration.cancel();
    } catch {}
    stopEarthquakeSiren();
  };

  useEffect(() => {
    if (!visible || !alertEvent) {
      stopAllAlerts();
      setPhase('COUNTDOWN');
      setTotalCountdown(12);
      setCountdown(12);
      setAutoSosTimer(20);
      setIsMuted(false);
      return;
    }

    const initialCountdown =
      alertEvent.estimatedSecondsUntilShaking > 0
        ? alertEvent.estimatedSecondsUntilShaking
        : 0;

    setTotalCountdown(Math.max(1, initialCountdown));
    setCountdown(initialCountdown);
    setAutoSosTimer(20);
    setPhase(initialCountdown > 0 ? 'COUNTDOWN' : 'CHECK_STATUS');
    setIsMuted(false);

    // Çift tonlu AFAD/Google EEW alarm sireni
    startEarthquakeSiren();

    // Güçlü alarm titreşimi (Türkiye AFAD/Google uyarısı ritmi)
    try {
      Vibration.vibrate([0, 600, 200, 600, 200, 800], true);
    } catch {}

    // Nabız animasyonu
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.03,
          duration: 550,
          easing: Easing.out(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 550,
          easing: Easing.in(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    pulseLoop.start();

    return () => {
      stopAllAlerts();
      pulseLoop.stop();
    };
  }, [visible, alertEvent]);

  // Erken Uyarı Geri Sayımı
  useEffect(() => {
    if (!visible || phase !== 'COUNTDOWN') return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setPhase('CHECK_STATUS');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [visible, phase]);

  // Durum Kontrolü Otomatik Kurtarma Sayacı (Cevap verilmezse otomatik acil fener başlatır)
  useEffect(() => {
    if (!visible || phase !== 'CHECK_STATUS') return;

    const autoTimer = setInterval(() => {
      setAutoSosTimer((prev) => {
        if (prev <= 1) {
          clearInterval(autoTimer);
          stopAllAlerts();
          onConfirmSosRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(autoTimer);
  }, [visible, phase]);

  const toggleMute = () => {
    if (isMuted) {
      startEarthquakeSiren();
      setIsMuted(false);
    } else {
      stopEarthquakeSiren();
      setIsMuted(true);
    }
  };

  if (!visible || !alertEvent) return null;

  const isSevere = alertEvent.magnitude >= 5.5 || alertEvent.type === 'IMPACT_SHOCK';
  const progressPercent = Math.max(0, Math.min(100, (countdown / totalCountdown) * 100));
  const autoSosPercent = Math.max(0, Math.min(100, (autoSosTimer / 20) * 100));

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <Animated.View
          style={[
            styles.modalContainer,
            isSevere ? styles.containerRed : styles.containerAmber,
            { transform: [{ scale: pulseAnim }] },
          ]}
        >
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Üst Uyarı Başlığı */}
            <View style={[styles.headerBanner, isSevere ? styles.bannerRed : styles.bannerAmber]}>
              <Text style={styles.bannerIcon}>🚨</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.bannerTitle}>
                  {phase === 'COUNTDOWN'
                    ? 'DEPREM UYARISI (SARSINTI BEKLENİYOR!)'
                    : 'DEPREM ALGILANDI // DURUM KONTROLÜ'}
                </Text>
                <Text style={styles.bannerSub}>
                  Tahmini Büyüklük: M {alertEvent.magnitude.toFixed(1)} • {alertEvent.locationDesc || 'Bölgesel Fay'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.muteBtn}
                onPress={toggleMute}
                activeOpacity={0.8}
                accessibilityLabel={isMuted ? 'Siren sesini aç' : 'Siren sesini kapat'}
              >
                <Text style={styles.muteBtnText}>{isMuted ? '🔇' : '🔊'}</Text>
              </TouchableOpacity>
            </View>

            {phase === 'COUNTDOWN' ? (
              /* ======================================================== */
              /* AŞAMA 1: ERKEN UYARI & ÇÖK KAPAN TUTUN EKRANI            */
              /* ======================================================== */
              <View style={styles.contentBody}>
                {/* Büyük Geri Sayım Saati ve Canlı İlerleme Çubuğu */}
                <View style={styles.countdownBadge}>
                  <View style={styles.waveTagRow}>
                    <View style={styles.wavePill}>
                      <Text style={styles.wavePillText}>P-DALGASI TESPİT EDİLDİ</Text>
                    </View>
                    <Text style={styles.gForceText}>{alertEvent.gMagnitude.toFixed(2)}g</Text>
                  </View>
                  <Text style={styles.countdownNumber}>{countdown}</Text>
                  <Text style={styles.countdownLabel}>SANİYE İÇİNDE YIKICI SARSINTI ULAŞABİLİR</Text>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${progressPercent}%`,
                          backgroundColor: countdown <= 4 ? '#EF4444' : '#FACC15',
                        },
                      ]}
                    />
                  </View>
                </View>

                {/* Resmi Çök Kapan Tutun Görsel Şeması */}
                <View style={styles.graphicCard}>
                  <Image
                    source={require('../../assets/cok_kapan_tutun.jpg')}
                    style={styles.guideImage}
                    resizeMode="contain"
                  />
                  <View style={styles.instructionsBox}>
                    <Text style={styles.ruleItem}>
                      1. <Text style={styles.ruleBold}>ÇÖK:</Text> Sağlam bir masa veya koltuğun yanına çökün.
                    </Text>
                    <Text style={styles.ruleItem}>
                      2. <Text style={styles.ruleBold}>KAPAN:</Text> Baş ve ensenizi ellerinizle koruyun.
                    </Text>
                    <Text style={styles.ruleItem}>
                      3. <Text style={styles.ruleBold}>TUTUN:</Text> Sarsıntı bitene kadar eşyaya sıkıca tutunun.
                    </Text>
                    <Text style={styles.ruleWarning}>
                      ⚠️ Balkona çıkmayın, asansöre ve merdivenlere koşmayın!
                    </Text>
                  </View>
                </View>

                {/* Aksiyon Butonları */}
                <View style={styles.btnRow}>
                  <TouchableOpacity
                    style={styles.dismissBtn}
                    onPress={() => {
                      stopAllAlerts();
                      onCancel();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dismissBtnText}>UYARIYI KAPAT</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.immediateSosBtn}
                    onPress={() => {
                      stopAllAlerts();
                      onConfirmSos();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.immediateSosBtnText}>ACİL FENERİ AÇ 🚨</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* ======================================================== */
              /* AŞAMA 2: SARSINTI SONRASI DURUM KONTROLÜ                */
              /* ======================================================== */
              <View style={styles.contentBody}>
                <View style={styles.statusQuestionBox}>
                  <Text style={styles.statusIcon}>🛡️</Text>
                  <Text style={styles.statusTitle}>GÜVENDE MİSİNİZ?</Text>
                  <Text style={styles.statusDesc}>
                    Sarsıntı sonlandı. Herhangi bir göçük, enkaz veya yaralanma altında mısınız?
                  </Text>
                </View>

                {/* Otomatik Kurtarma Sayacı Bildirimi + İlerleme Çubuğu */}
                <View style={styles.autoSosNotice}>
                  <Text style={styles.autoSosText}>
                    Yanıt vermezseniz <Text style={styles.autoSosBold}>{autoSosTimer} saniye</Text> sonra enkaz altında olduğunuz varsayılacak ve 110dB düdük ile acil yardım sinyali otomatik başlayacaktır.
                  </Text>
                  <View style={[styles.progressTrack, { marginTop: 8 }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${autoSosPercent}%`, backgroundColor: '#EF4444' },
                      ]}
                    />
                  </View>
                </View>

                {/* İki Büyük Dokunmatik Seçenek */}
                <TouchableOpacity
                  style={styles.safeBtn}
                  onPress={() => {
                    stopAllAlerts();
                    onCancel();
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.safeBtnIcon}>✅</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.safeBtnTitle}>İYİYİM / GÜVENDEYİM</Text>
                    <Text style={styles.safeBtnSub}>Sarsıntı geçti, hasar yok, alarmı kapat.</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.trappedBtn}
                  onPress={() => {
                    stopAllAlerts();
                    onConfirmSos();
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.trappedBtnIcon}>🚨</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.trappedBtnTitle}>ENKAZ ALTINDAYIM (YARDIM ET!)</Text>
                    <Text style={styles.trappedBtnSub}>
                      110dB düdük, 2G Acil SMS ve radyo fenerini anında başlat.
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalContainer: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '92%',
    backgroundColor: '#070C16',
    borderRadius: 20,
    borderWidth: 2.5,
    overflow: 'hidden',
  },
  containerRed: {
    borderColor: '#DC2626',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.8,
    shadowRadius: 24,
    elevation: 20,
  },
  containerAmber: {
    borderColor: '#D97706',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.8,
    shadowRadius: 24,
    elevation: 20,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  bannerRed: {
    backgroundColor: '#B91C1C',
  },
  bannerAmber: {
    backgroundColor: '#B45309',
  },
  bannerIcon: {
    fontSize: 26,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  bannerSub: {
    color: '#FEF3C7',
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 2,
    fontFamily: 'monospace',
  },
  muteBtn: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 10,
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  muteBtnText: {
    fontSize: 18,
  },
  contentBody: {
    padding: 16,
    gap: 12,
  },

  /* Geri Sayım Rozeti */
  countdownBadge: {
    backgroundColor: '#1E1B4B',
    borderWidth: 1.5,
    borderColor: '#818CF8',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  waveTagRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  wavePill: {
    backgroundColor: 'rgba(250, 204, 21, 0.16)',
    borderWidth: 1,
    borderColor: '#FACC15',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  wavePillText: {
    color: '#FDE047',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  gForceText: {
    color: '#A5B4FC',
    fontSize: 10,
    fontWeight: '800',
    fontFamily: 'monospace',
  },
  countdownNumber: {
    color: '#FACC15',
    fontSize: 40,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  countdownLabel: {
    color: '#E0E7FF',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 2,
    textAlign: 'center',
  },
  progressTrack: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },

  /* Grafik Kartı */
  graphicCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    overflow: 'hidden',
  },
  guideImage: {
    width: '100%',
    height: 175,
    backgroundColor: '#020617',
  },
  instructionsBox: {
    padding: 12,
    gap: 4,
    backgroundColor: '#0B1324',
  },
  ruleItem: {
    color: '#F1F5F9',
    fontSize: 12,
    lineHeight: 18,
  },
  ruleBold: {
    fontWeight: '900',
    color: '#38BDF8',
  },
  ruleWarning: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 6,
  },

  /* Butonlar */
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dismissBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#475569',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  dismissBtnText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
  },
  immediateSosBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  immediateSosBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },

  /* Aşama 2: Durum Kontrolü */
  statusQuestionBox: {
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  statusIcon: {
    fontSize: 48,
    marginBottom: 8,
  },
  statusTitle: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  statusDesc: {
    color: '#94A3B8',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  autoSosNotice: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 10,
    marginVertical: 4,
  },
  autoSosText: {
    color: '#FCA5A5',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  autoSosBold: {
    fontWeight: '900',
    color: '#FFFFFF',
  },
  safeBtn: {
    backgroundColor: '#064E3B',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  safeBtnIcon: {
    fontSize: 28,
  },
  safeBtnTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  safeBtnSub: {
    color: '#A7F3D0',
    fontSize: 11,
    marginTop: 2,
  },
  trappedBtn: {
    backgroundColor: '#7F1D1D',
    borderWidth: 2,
    borderColor: '#EF4444',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  trappedBtnIcon: {
    fontSize: 28,
  },
  trappedBtnTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  trappedBtnSub: {
    color: '#FECACA',
    fontSize: 11,
    marginTop: 2,
  },
});
