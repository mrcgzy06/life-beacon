/**
 * IceCardModal (Tıbbi Acil Durum Kimlik Kartı & Aile Numaraları)
 * Allows survivors and rescue workers to view and edit critical medical identity,
 * chronic diseases, allergies, and family phone contacts offline.
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Linking,
  Image,
} from 'react-native';
import {
  IceProfile,
  loadIceProfile,
  saveIceProfile,
  DEFAULT_ICE_PROFILE,
} from '../services/iceService';

interface IceCardModalProps {
  visible: boolean;
  onClose: () => void;
  onProfileUpdated?: (profile: IceProfile) => void;
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', '0+', '0-'];

export const IceCardModal: React.FC<IceCardModalProps> = ({
  visible,
  onClose,
  onProfileUpdated,
}) => {
  const [profile, setProfile] = useState<IceProfile>(DEFAULT_ICE_PROFILE);
  const [isEditing, setIsEditing] = useState<boolean>(false);

  useEffect(() => {
    if (visible) {
      loadIceProfile().then((data) => setProfile(data));
      setIsEditing(false);
    }
  }, [visible]);

  const handleSave = async () => {
    const success = await saveIceProfile(profile);
    if (success) {
      setIsEditing(false);
      onProfileUpdated?.(profile);
      Alert.alert('Kaydedildi', 'Tıbbi acil durum kimlik bilgileriniz telefona güvenle kaydedildi.');
    } else {
      Alert.alert('Hata', 'Bilgiler kaydedilemedi.');
    }
  };

  const handleCall = (phone: string) => {
    if (!phone.trim()) return;
    Linking.openURL(`tel:${phone.trim()}`).catch(() => {
      Alert.alert('Hata', 'Arama başlatılamadı.');
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <View style={styles.container}>
        {/* Taktiksel Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Image
              source={require('../../assets/lifebeacon_emblem.jpg')}
              style={styles.headerEmblem}
              resizeMode="cover"
            />
            <View>
              <View style={styles.headerTitleRow}>
                <Text style={styles.headerTitle}>TIBBİ ACİL DURUM KİMLİĞİ</Text>
                <View style={styles.iceBadge}>
                  <Text style={styles.iceBadgeText}>ICE</Text>
                </View>
              </View>
              <Text style={styles.headerSub}>İnternetsiz Enkaz ve Triyaj Sağlık Kartı</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.8}>
            <Text style={styles.closeBtnText}>KAPAT ✕</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Rescue Notice Banner */}
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeIcon}>ℹ️</Text>
            <Text style={styles.noticeText}>
              Bu kart enkazdan çıkarıldığınızda kurtarma ekiplerinin ve hekimlerin müdahale kararı için doğrudan okunabilir.
            </Text>
          </View>

          {isEditing ? (
            /* ======================================================== */
            /* 1. DÜZENLEME FORMU                                       */
            /* ======================================================== */
            <View style={styles.formContainer}>
              <Text style={styles.sectionTitle}>👤 KİŞİSEL BİLGİLER</Text>
              <Text style={styles.label}>Ad Soyad:</Text>
              <TextInput
                style={styles.input}
                value={profile.fullName}
                onChangeText={(text) => setProfile({ ...profile, fullName: text })}
                placeholder="Örn: Ahmet Yılmaz"
                placeholderTextColor="#64748B"
              />

              {/* Hızlı Kan Grubu Seçici Çipleri */}
              <Text style={[styles.label, { marginTop: 10 }]}>Kan Grubu Seçin:</Text>
              <View style={styles.bloodChipsRow}>
                {BLOOD_GROUPS.map((bg) => (
                  <TouchableOpacity
                    key={bg}
                    style={[
                      styles.bloodSelectChip,
                      profile.bloodGroup === bg ? styles.bloodSelectChipActive : null,
                    ]}
                    onPress={() => setProfile({ ...profile, bloodGroup: bg })}
                  >
                    <Text
                      style={[
                        styles.bloodSelectChipText,
                        profile.bloodGroup === bg ? styles.bloodSelectChipTextActive : null,
                      ]}
                    >
                      {bg}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, { marginTop: 10 }]}>Doğum Yılı:</Text>
              <TextInput
                style={styles.input}
                value={profile.birthYear}
                onChangeText={(text) => setProfile({ ...profile, birthYear: text })}
                placeholder="Örn: 1988"
                placeholderTextColor="#64748B"
                keyboardType="numeric"
              />

              <Text style={[styles.sectionTitle, { marginTop: 18 }]}>📞 ACİL DURUM AİLE KİŞİLERİ</Text>
              <Text style={styles.label}>1. Yakın İsim ve Telefon:</Text>
              <TextInput
                style={styles.input}
                value={profile.primaryContactName}
                onChangeText={(text) => setProfile({ ...profile, primaryContactName: text })}
                placeholder="Örn: Eşi (Zeynep)"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={profile.primaryContactPhone}
                onChangeText={(text) => setProfile({ ...profile, primaryContactPhone: text })}
                placeholder="Telefon: 05xxxxxxxxx"
                placeholderTextColor="#64748B"
                keyboardType="phone-pad"
              />

              <Text style={[styles.label, { marginTop: 10 }]}>2. Yakın İsim ve Telefon (Yedek):</Text>
              <TextInput
                style={styles.input}
                value={profile.secondaryContactName}
                onChangeText={(text) => setProfile({ ...profile, secondaryContactName: text })}
                placeholder="Örn: Kardeşi (Mehmet)"
                placeholderTextColor="#64748B"
              />
              <TextInput
                style={[styles.input, { marginTop: 6 }]}
                value={profile.secondaryContactPhone}
                onChangeText={(text) => setProfile({ ...profile, secondaryContactPhone: text })}
                placeholder="Telefon: 05xxxxxxxxx"
                placeholderTextColor="#64748B"
                keyboardType="phone-pad"
              />

              <Text style={[styles.sectionTitle, { marginTop: 18 }]}>🏥 TIBBİ GEÇMİŞ VE İLAÇLAR</Text>
              <Text style={styles.label}>Kronik Hastalıklar (Diyabet, Kalp, Astım vb.):</Text>
              <TextInput
                style={styles.input}
                value={profile.chronicDiseases}
                onChangeText={(text) => setProfile({ ...profile, chronicDiseases: text })}
                placeholder="Örn: Tip 1 Diyabet, Hipertansiyon"
                placeholderTextColor="#64748B"
              />

              <Text style={[styles.label, { marginTop: 10 }]}>Alerjiler (Penisilin, İlaç vb.):</Text>
              <TextInput
                style={styles.input}
                value={profile.allergies}
                onChangeText={(text) => setProfile({ ...profile, allergies: text })}
                placeholder="Örn: Penisilin alerjisi, Arı zehri"
                placeholderTextColor="#64748B"
              />

              <Text style={[styles.label, { marginTop: 10 }]}>Düzenli Kullanılan İlaçlar:</Text>
              <TextInput
                style={styles.input}
                value={profile.medications}
                onChangeText={(text) => setProfile({ ...profile, medications: text })}
                placeholder="Örn: İnsülin, Kan sulandırıcı"
                placeholderTextColor="#64748B"
              />

              <Text style={[styles.label, { marginTop: 10 }]}>Ek Acil Durum Notları:</Text>
              <TextInput
                style={[styles.input, { height: 60 }]}
                value={profile.emergencyNotes}
                onChangeText={(text) => setProfile({ ...profile, emergencyNotes: text })}
                placeholder="Örn: Kalp pili var, sol kolda platin"
                placeholderTextColor="#64748B"
                multiline
              />

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.cancelBtn]}
                  onPress={() => setIsEditing(false)}
                >
                  <Text style={styles.btnText}>İPTAL</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.saveBtn]}
                  onPress={handleSave}
                >
                  <Text style={styles.btnText}>KAYDET ✓</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* ======================================================== */
            /* 2. OKUMA MODU: ŞIK TIBBİ KİMLİK KARTI                    */
            /* ======================================================== */
            <View style={styles.cardContainer}>
              {/* Identity Header Card */}
              <View style={styles.idCard}>
                <View style={styles.idCardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.idName}>
                      {profile.fullName.trim() || 'İSİM BELİRTİLMEDİ'}
                    </Text>
                    {profile.birthYear ? (
                      <Text style={styles.idBirth}>Doğum Yılı: {profile.birthYear}</Text>
                    ) : null}
                    <Text style={styles.triageStatusText}>● SAĞLIK DURUMU KAYITLI</Text>
                  </View>
                  <View style={styles.bloodBadge}>
                    <Text style={styles.bloodLabel}>KAN GRUBU</Text>
                    <Text style={styles.bloodText}>{profile.bloodGroup || '0+'}</Text>
                  </View>
                </View>
              </View>

              {/* Family Contacts Card */}
              <View style={styles.sectionCard}>
                <Text style={styles.cardSectionTitle}>📞 ACİL DURUM AİLE KİŞİLERİ</Text>
                {profile.primaryContactPhone ? (
                  <View style={styles.contactRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactName}>
                        {profile.primaryContactName || '1. Acil Yakın'}
                      </Text>
                      <Text style={styles.contactPhone}>{profile.primaryContactPhone}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() => handleCall(profile.primaryContactPhone)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.callBtnText}>ARA 📞</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={styles.emptyField}>1. Aile yakını girilmedi.</Text>
                )}

                {profile.secondaryContactPhone ? (
                  <View style={[styles.contactRow, { marginTop: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.contactName}>
                        {profile.secondaryContactName || '2. Acil Yakın (Yedek)'}
                      </Text>
                      <Text style={styles.contactPhone}>{profile.secondaryContactPhone}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() => handleCall(profile.secondaryContactPhone)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.callBtnText}>ARA 📞</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>

              {/* Medical Critical Info */}
              <View style={styles.sectionCard}>
                <Text style={styles.cardSectionTitle}>⚠️ TIBBİ UYARILAR VE HASTALIKLAR</Text>

                <View style={styles.medItem}>
                  <Text style={styles.medLabel}>Kronik Hastalıklar:</Text>
                  <Text
                    style={[
                      styles.medValue,
                      profile.chronicDiseases ? styles.alertText : null,
                    ]}
                  >
                    {profile.chronicDiseases || 'Belirtilmedi (Yok)'}
                  </Text>
                </View>

                <View style={styles.medItem}>
                  <Text style={styles.medLabel}>Alerjiler:</Text>
                  <Text
                    style={[
                      styles.medValue,
                      profile.allergies ? styles.alertTextRed : null,
                    ]}
                  >
                    {profile.allergies || 'Bilinen alerji yok'}
                  </Text>
                </View>

                <View style={styles.medItem}>
                  <Text style={styles.medLabel}>Düzenli İlaçlar:</Text>
                  <Text style={styles.medValue}>
                    {profile.medications || 'Düzenli ilaç yok'}
                  </Text>
                </View>

                {profile.emergencyNotes ? (
                  <View style={styles.medItem}>
                    <Text style={styles.medLabel}>Ek Notlar:</Text>
                    <Text style={styles.medValue}>{profile.emergencyNotes}</Text>
                  </View>
                ) : null}
              </View>

              <TouchableOpacity
                style={styles.editBtn}
                onPress={() => setIsEditing(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.editBtnText}>✏️ BİLGİLERİ DÜZENLE</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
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
    paddingVertical: 14,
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
  headerTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  iceBadge: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  iceBadgeText: {
    color: '#FEE2E2',
    fontSize: 9,
    fontWeight: '900',
  },
  headerSub: {
    color: '#94A3B8',
    fontSize: 10,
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
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    borderWidth: 1,
    borderColor: '#0284C7',
    borderRadius: 10,
    padding: 10,
    gap: 8,
    marginBottom: 14,
  },
  noticeIcon: {
    fontSize: 18,
  },
  noticeText: {
    flex: 1,
    color: '#BAE6FD',
    fontSize: 11,
    lineHeight: 16,
  },
  formContainer: {
    gap: 6,
  },
  sectionTitle: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  label: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#F8FAFC',
    fontSize: 13,
  },
  bloodChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  bloodSelectChip: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  bloodSelectChipActive: {
    backgroundColor: '#DC2626',
    borderColor: '#EF4444',
  },
  bloodSelectChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
  },
  bloodSelectChipTextActive: {
    color: '#FFFFFF',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  saveBtn: {
    backgroundColor: '#16A34A',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  cardContainer: {
    gap: 12,
  },
  idCard: {
    backgroundColor: '#0B1324',
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderRadius: 14,
    padding: 16,
  },
  idCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  idName: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  idBirth: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  triageStatusText: {
    color: '#22C55E',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
    fontFamily: 'monospace',
  },
  bloodBadge: {
    backgroundColor: '#DC2626',
    borderWidth: 2,
    borderColor: '#F87171',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
  },
  bloodLabel: {
    color: '#FEE2E2',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  bloodText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  sectionCard: {
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  cardSectionTitle: {
    color: '#38BDF8',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  contactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#070C16',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 10,
    padding: 10,
  },
  contactName: {
    color: '#F1F5F9',
    fontSize: 13,
    fontWeight: '800',
  },
  contactPhone: {
    color: '#38BDF8',
    fontSize: 12,
    marginTop: 2,
    fontFamily: 'monospace',
  },
  callBtn: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyField: {
    color: '#64748B',
    fontSize: 11,
    fontStyle: 'italic',
  },
  medItem: {
    borderBottomWidth: 0.8,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
    paddingVertical: 6,
  },
  medLabel: {
    color: '#94A3B8',
    fontSize: 10.5,
    fontWeight: '700',
  },
  medValue: {
    color: '#E2E8F0',
    fontSize: 12.5,
    marginTop: 2,
  },
  alertText: {
    color: '#FBBF24',
    fontWeight: '700',
  },
  alertTextRed: {
    color: '#F87171',
    fontWeight: '700',
  },
  editBtn: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#0284C7',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 20,
  },
  editBtnText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
