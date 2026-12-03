/**
 * SurvivalGuide (İnternetsiz Enkaz Hayatta Kalma ve İlk Yardım Rehberi)
 * Crucial medical protocols for victims trapped under rubble:
 * Crush syndrome, respiratory dust protection, hypothermia, acoustic tapping rhythms.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Image,
} from 'react-native';
import {
  startTappingRhythmGuide,
  stopTappingRhythmGuide,
} from './services/audioWhistle';

export const SurvivalGuide: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const [rhythmActive, setRhythmActive] = useState<boolean>(false);
  const [activeBeat, setActiveBeat] = useState<number>(-1);

  useEffect(() => {
    return () => {
      stopTappingRhythmGuide();
    };
  }, []);

  const toggleRhythmGuide = () => {
    if (rhythmActive) {
      stopTappingRhythmGuide();
      setRhythmActive(false);
      setActiveBeat(-1);
    } else {
      setRhythmActive(true);
      startTappingRhythmGuide((beatIndex, isPause) => {
        setActiveBeat(isPause ? -1 : beatIndex);
      });
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#070B12" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Image
            source={require('../assets/lifebeacon_emblem.jpg')}
            style={styles.headerEmblem}
            resizeMode="cover"
          />
          <View>
            <View style={styles.headerTitleRow}>
              <Text style={styles.title}>HAYATTA KALMA PROTOKOLLERİ</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>USAR MED</Text>
              </View>
            </View>
            <Text style={styles.sub}>İnternetsiz Enkaz ve Afet İlk Yardım Rehberi</Text>
          </View>
        </View>
        {onClose && (
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Taktiksel Görsel Diyagram Kartı (Hayat Üçgeni & 3-3-3 Vurma Ritmi) */}
        <View style={styles.diagramCard}>
          <View style={styles.diagramHeader}>
            <Text style={styles.diagramTag}>📐 TEKNİK ŞEMA // USAR PROTOKOLÜ</Text>
            <Text style={styles.diagramSubtag}>HAYAT BOŞLUĞU VE AKUSTİK DALGA YAYILIMI</Text>
          </View>
          <Image
            source={require('../assets/survival_diagram.jpg')}
            style={styles.diagramImage}
            resizeMode="contain"
          />
          <View style={styles.diagramFooter}>
            <Text style={styles.diagramFooterText}>
              Şema: Çöken tavanın sağlam nesneyle oluşturduğu koruyucu hayat üçgeni ve sismik dinleme mikrofonları için 3-3-3 akustik vurma ritmi.
            </Text>
          </View>
        </View>

        {/* Kural 1: Akustik 3'lü Vurma Ritmi */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleCyan}>
              <Text style={styles.cardIcon}>🔨</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>1. AKUSTİK SES KODU: 3'LÜ VURMA RİTMİ</Text>
              <Text style={styles.cardSubTitle}>Sismik mikrofonlara en hızlı sinyal</Text>
            </View>
          </View>
          <Text style={styles.cardText}>
            • Kurtarma ekipleri enkaz üstünde sismik-akustik dinleme sensörleri kullanır.{'\n'}
            • Bir taş, anahtarlık veya tokayla yakınınızdaki <Text style={styles.bold}>kalorifer borusuna veya betona</Text> ritmik vurun:{'\n'}
          </Text>
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>3 VURUŞ (TAK-TAK-TAK)</Text>
            <Text style={styles.codeSub}>↓ (1 saniye bekle)</Text>
            <Text style={styles.codeText}>3 VURUŞ (TAK-TAK-TAK)</Text>
            <Text style={styles.codeSub}>↓ (1 saniye bekle)</Text>
            <Text style={styles.codeText}>3 VURUŞ (TAK-TAK-TAK)</Text>
            <Text style={styles.codeWait}>⏱️ 10 SANİYE DİNLE VE TEKRARLA</Text>

            {/* İnteraktif 3-3-3 Vurma Ritmi Metronomu */}
            <View style={styles.rhythmDotsRow}>
              {[0, 1, 2].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.rhythmDot,
                    rhythmActive && activeBeat === idx ? styles.rhythmDotActive : null,
                  ]}
                />
              ))}
            </View>
            <TouchableOpacity
              style={[styles.rhythmBtn, rhythmActive ? styles.rhythmBtnStop : null]}
              onPress={toggleRhythmGuide}
              activeOpacity={0.8}
            >
              <Text style={styles.rhythmBtnText}>
                {rhythmActive ? '⏹️ RİTİM REHBERİNİ DURDUR' : '🔊 3-3-3 VURMA RİTMİNİ DİNLE'}
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.cardTextFoot}>
            • Akustik cihazlar rastgele gürültüyü değil, bu matematiksel ritmi tespit eder.
          </Text>
        </View>

        {/* Kural 2: Ezilme Sendromu (Kritik Tıbbi Uyarı) */}
        <View style={[styles.card, styles.cardRed]}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleRed}>
              <Text style={styles.cardIcon}>⚠️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, styles.redTitle]}>2. EZİLME SENDROMU (CRUSH SYNDROME)</Text>
              <Text style={styles.cardSubTitleRed}>HAYATİ TIBBİ UYARI: BETONU ANİDEN ÇEKTİRMEYİN</Text>
            </View>
          </View>
          <Text style={styles.cardText}>
            • Kolunuz veya bacağınız beton altında uzun süre sıkışmışsa, kaslarda toksik maddeler (potasyum, miyoglobin) birikir.{'\n'}
            • <Text style={styles.bold}>Kurtarma ekibi ulaştığında:</Text> Damar yolu açılıp serum/sıvı tedavisi başlatılmadan beton kütlesinin birden kaldırılması kalbi durdurabilir (Reperfüzyon Şoku).{'\n'}
            • Ekibe ilk sözünüz: <Text style={styles.highlightRed}>"Uzvum X saattir baskı altında!"</Text> olmalıdır.
          </Text>
        </View>

        {/* Kural 3: Toz ve Nefes Disiplini */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleOrange}>
              <Text style={styles.cardIcon}>🫁</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>3. TOZDAN KORUNMA VE NEFES DİSİPLİNİ</Text>
              <Text style={styles.cardSubTitle}>Ciğerleri koruyun, susuzluğu yavaşlatın</Text>
            </View>
          </View>
          <Text style={styles.cardText}>
            • <Text style={styles.bold}>Asla sürekli bağırmayın:</Text> Bağırmak ciğerlerinize asbest ve beton tozu çeker, solunum yolunu kapatır ve susuzluğu 3 kat hızlandırır.{'\n'}
            • Ağzınızı ve burnunuzu tişört, çorap veya kumaş parçasıyla sararak filtre yapın.{'\n'}
            • Dışarıdan doğrudan megafon veya insan sesi duymadıkça bağırmayın; ekrandaki <Text style={styles.highlight}>"110dB Düdük"</Text> butonunu kullanın.
          </Text>
        </View>

        {/* Kural 4: Hipotermi ve Vücut Isısı */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleBlue}>
              <Text style={styles.cardIcon}>❄️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>4. HİPOTERMİ VE SOĞUKTAN KORUNMA</Text>
              <Text style={styles.cardSubTitle}>Beton zemin vücut ısısını emer</Text>
            </View>
          </View>
          <Text style={styles.cardText}>
            • Enkaz altında en büyük ölüm nedenlerinden biri hipotermidir.{'\n'}
            • Vücudunuzu doğrudan soğuk betona temas ettirmeyin; altınıza kıyafet, karton veya kuru moloz toplayın.{'\n'}
            • Kollarınızı göğsünüzde birleştirip dizlerinizi karnınıza çekerek <Text style={styles.bold}>"Cenin Pozisyonu"</Text> alın; bu pozisyon ısı kaybını %40 azaltır.
          </Text>
        </View>

        {/* Kural 5: Su ve Enerji Yönetimi */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.iconCircleGreen}>
              <Text style={styles.cardIcon}>💧</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>5. SU VE ENERJİ KORUMA STRATEJİSİ</Text>
              <Text style={styles.cardSubTitle}>72-96 saatlik hayatta kalma penceresi</Text>
            </View>
          </View>
          <Text style={styles.cardText}>
            • Tükürüğünüzü yutun, dışarı tükürmeyin. Ağzınızı kapalı tutun.{'\n'}
            • Panik ve ani hareketler yapmayın; nabzınızı sakin tutmak oksijen tüketiminizi yarı yarıya düşürür.{'\n'}
            • Kurtarma çalışmaları 72-96 saat sürebilir; sakin kalan ve enerjisini koruyanlar enkazdan canlı çıkar.
          </Text>
        </View>

        <Text style={styles.footerNote}>
          LifeBeacon Çevrimdışı Hayatta Kalma Kılavuzu • AFAD & INSARAG USAR Standartları
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070B12',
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
    flex: 1,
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
  title: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#F8FAFC',
    letterSpacing: 0.5,
  },
  badge: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
    borderWidth: 0.8,
    borderColor: '#0284C7',
  },
  badgeText: {
    color: '#38BDF8',
    fontSize: 8.5,
    fontWeight: '800',
  },
  sub: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  closeBtn: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  closeBtnText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 14,
    gap: 12,
  },

  /* Şema Kartı */
  diagramCard: {
    backgroundColor: '#0B1324',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#0284C7',
    overflow: 'hidden',
  },
  diagramHeader: {
    backgroundColor: '#07101E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(56, 189, 248, 0.2)',
  },
  diagramTag: {
    color: '#38BDF8',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  diagramSubtag: {
    color: '#64748B',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 2,
  },
  diagramImage: {
    width: '100%',
    height: 190,
    backgroundColor: '#000000',
  },
  diagramFooter: {
    padding: 10,
    backgroundColor: '#070E1A',
  },
  diagramFooterText: {
    color: '#94A3B8',
    fontSize: 10.5,
    lineHeight: 14,
  },

  /* Genel Kartlar */
  card: {
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    padding: 14,
  },
  cardRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderColor: '#EF4444',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  iconCircleCyan: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    borderWidth: 1,
    borderColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleRed: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleOrange: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(249, 115, 22, 0.15)',
    borderWidth: 1,
    borderColor: '#EA580C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleBlue: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleGreen: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIcon: {
    fontSize: 16,
  },
  cardTitle: {
    color: '#F1F5F9',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  redTitle: {
    color: '#FCA5A5',
  },
  cardSubTitle: {
    color: '#64748B',
    fontSize: 9.5,
    marginTop: 1,
  },
  cardSubTitleRed: {
    color: '#F87171',
    fontSize: 9.5,
    fontWeight: '800',
    marginTop: 1,
  },
  cardText: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
  },
  cardTextFoot: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 6,
    fontStyle: 'italic',
  },
  bold: {
    fontWeight: '800',
    color: '#F8FAFC',
  },
  highlight: {
    color: '#38BDF8',
    fontWeight: '800',
  },
  highlightRed: {
    color: '#EF4444',
    fontWeight: '900',
  },
  codeBox: {
    backgroundColor: '#070C16',
    borderWidth: 1,
    borderColor: '#0284C7',
    borderRadius: 8,
    padding: 10,
    marginVertical: 8,
    alignItems: 'center',
  },
  codeText: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '900',
    fontFamily: 'monospace',
    letterSpacing: 1,
  },
  codeSub: {
    color: '#64748B',
    fontSize: 10,
    fontFamily: 'monospace',
    marginVertical: 2,
  },
  codeWait: {
    color: '#22C55E',
    fontSize: 11,
    fontWeight: '900',
    fontFamily: 'monospace',
    marginTop: 6,
    letterSpacing: 0.5,
  },
  rhythmDotsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    marginBottom: 8,
  },
  rhythmDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  rhythmDotActive: {
    backgroundColor: '#38BDF8',
    borderColor: '#BAE6FD',
  },
  rhythmBtn: {
    backgroundColor: 'rgba(14, 165, 233, 0.16)',
    borderWidth: 1,
    borderColor: '#0284C7',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 2,
  },
  rhythmBtnStop: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderColor: '#EF4444',
  },
  rhythmBtnText: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  footerNote: {
    color: '#475569',
    fontSize: 10,
    textAlign: 'center',
    fontFamily: 'monospace',
    marginTop: 6,
    marginBottom: 20,
  },
});
