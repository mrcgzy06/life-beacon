/**
 * ShockAlertModal (Türkiye Deprem Erken Uyarı ve Acil Durum Modalı)
 * 
 * Türkiye'deki Google Deprem Uyarıları Sistemi & AFAD standartlarında:
 * 1. P-Dalgası tespitinde sarsıntı gelmeden önce 12 saniyelik erken uyarı ve geri sayım.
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
} from 'react-native';
import { EarthquakeAlertEvent } from '../services/shockSensorService';

interface ShockAlertModalProps {
  visible: boolean;
  alertEvent: EarthquakeAlertEvent | null;
  onCancel: () => void;
  onConfirmSos: () => void;
}

export const ShockAlertModal: React.FC<ShockAlertModalProps> = ({
  visible,
  alertEvent,
  onCancel,
  onConfirmSos,
}) => {
  // Aşama 1: 'COUNTDOWN' (Sarsıntı Gelmeden Önce Erken Uyarı)
  // Aşama 2: 'CHECK_STATUS' (Sarsıntı Sırasında / Sonrasında Durum Kontrolü)
  const [phase, setPhase] = useState<'COUNTDOWN' | 'CHECK_STATUS'>('COUNTDOWN');
  const [countdown, setCountdown] = useState<number>(12);
  const [autoSosTimer, setAutoSosTimer] = useState<number>(20);

  // Yanıp sönen kırmızı/sarı uyarı çerçevesi animasyonu
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible || !alertEvent) {
      setPhase('COUNTDOWN');
      setCountdown(12);
      setAutoSosTimer(20);
      return;
    }

    const initialCountdown = alertEvent.estimatedSecondsUntilShaking > 0
      ? alertEvent.estimatedSecondsUntilShaking
      : 0;

    setCountdown(initialCountdown);
    setPhase(initialCountdown > 0 ? 'COUNTDOWN' : 'CHECK_STATUS');

    // Güçlü alarm titreşimi (Türkiye AFAD/Google uyarısı ritmi)
    try {
      Vibration.vibrate([0, 600, 200, 600, 200, 800], true);
    } catch (_) {}

    // Nabız animasyonu
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 600,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    return () => {
      Vibration.cancel();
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
          Vibration.cancel();
          onConfirmSos();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(autoTimer);
  }, [visible, phase]);

  if (!visible || !alertEvent) return null;

  const isSevere = alertEvent.magnitude >= 5.5 || alertEvent.type === 'IMPACT_SHOCK';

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
            </View>

            {phase === 'COUNTDOWN' ? (
              /* ======================================================== */
              /* AŞAMA 1: ERKEN UYARI & ÇÖK KAPAN TUTUN EKRANI            */
              /* ======================================================== */
              <View style={styles.contentBody}>
                {/* Büyük Geri Sayım Saati */}
                <View style={styles.countdownBadge}>
                  <Text style={styles.countdownNumber}>{countdown}</Text>
                  <Text style={styles.countdownLabel}>SANİYE İÇİNDE SARSINTI BAŞLAYABİLİR</Text>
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
                      Vibration.cancel();
                      onCancel();
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.dismissBtnText}>ALERTI KAPAT</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.immediateSosBtn}
                    onPress={() => {
                      Vibration.cancel();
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

                {/* Otomatik Kurtarma Sayacı Bildirimi */}
                <View style={styles.autoSosNotice}>
                  <Text style={styles.autoSosText}>
                    Yanıt vermezseniz <Text style={styles.autoSosBold}>{autoSosTimer} saniye</Text> sonra enkaz altında olduğunuz varsayılacak ve 110dB düdük ile acil yardım sinyali otomatik başlayacaktır.
                  </Text>
                </View>

                {/* İki Büyük Dokunmatik Seçenek */}
                <TouchableOpacity
                  style={styles.safeBtn}
                  onPress={() => {
                    Vibration.cancel();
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
                    Vibration.cancel();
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
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  bannerRed: {
    backgroundColor: '#B91C1C',
  },
  bannerAmber: {
    backgroundColor: '#B45309',
  },
  bannerIcon: {
    fontSize: 28,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  bannerSub: {
    color: '#FEF3C7',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
    fontFamily: 'monospace',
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
  countdownNumber: {
    color: '#FACC15',
    fontSize: 38,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  countdownLabel: {
    color: '#E0E7FF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginTop: 2,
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
    height: 180,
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
