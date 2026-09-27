import {
  LifeBeaconPayload,
  TriageAssessment,
  TriagePriority,
  BloodGroupLabels,
  AgeGroup,
  AgeGroupLabels,
} from './types.js';

/**
 * Evaluates survivor distress level using an adapted START
 * (Simple Triage and Rapid Treatment) algorithm for rubble search & rescue.
 */
export function assessTriage(payload: LifeBeaconPayload): TriageAssessment {
  let score = 20; // Base score
  const flags: string[] = [];

  // 1. Bilinç ve Kanama (En kritik durumlar)
  if (!payload.isConscious) {
    score += 45;
    flags.push('BİLİNÇSİZ / HAREKETSİZ');
  }

  if (payload.hasSevereBleeding) {
    score += 40;
    flags.push('AĞIR KANAMA / HAYATİ TRAVMA');
  }

  // 2. Enkaz altında sıkışma durumu
  if (payload.isTrapped) {
    score += 25;
    flags.push('ENKAZ ALTINDA SIKIŞMIŞ');
  }

  // 3. Akustik ses algılandı mı? (Yardım çığlığı / taşa vurma)
  if (payload.audioDistressDetected) {
    score += 15;
    flags.push('AKUSTİK SES/ÇIĞLIK ALGILANDI');
  }

  // 4. Birlikte mahsur kalanlar
  if (payload.companionCount > 0) {
    score += Math.min(20, payload.companionCount * 5);
    flags.push(`YANINDA +${payload.companionCount} KİŞİ DAHA VAR`);
  }

  // 5. Kronik hastalık / İlaç bağımlılığı
  if (payload.hasChronicCondition) {
    score += 15;
    flags.push('KRONİK HASTA / İLAÇ İHTİYACI (Diyabet vb.)');
  }

  // 6. Hassas yaş grubu (Bebek, Çocuk, Yaşlı)
  if (payload.ageGroup === AgeGroup.INFANT) {
    score += 20;
    flags.push('BEBEK (0-2 Yaş)');
  } else if (payload.ageGroup === AgeGroup.CHILD) {
    score += 15;
    flags.push('ÇOCUK (2-12 Yaş)');
  } else if (payload.ageGroup === AgeGroup.ELDERLY) {
    score += 10;
    flags.push('YAŞLI (65+)');
  }

  // 7. Batarya kritikliği (Sinyal kaybolmak üzere mi?)
  if (payload.batteryPercent <= 15) {
    score += 10;
    flags.push(`KRİTİK BATARYA: %${payload.batteryPercent} (Sinyal kesilmek üzere)`);
  }

  // 0 - 100 arasına sınırla
  const urgencyScore = Math.min(100, Math.max(0, score));

  // Triyaj Sınıflandırması
  let priority: TriagePriority;
  let recommendedAction: string;

  if (!payload.isConscious || payload.hasSevereBleeding || urgencyScore >= 80) {
    priority = TriagePriority.IMMEDIATE_RED;
    recommendedAction = 'ACİL MÜDAHALE (KIRMIZI): Enkaz kaldırma ve medikal ekip hemen yönlendirilmeli. Kan Grubu: ' + BloodGroupLabels[payload.bloodGroup];
  } else if (payload.isTrapped || urgencyScore >= 50) {
    priority = TriagePriority.DELAYED_YELLOW;
    recommendedAction = 'ÖNCELİKLİ KURTARMA (SARI): Sıkışmış kazazede. Akustik dinleme ile konum teyidi yapılmalı.';
  } else {
    priority = TriagePriority.MINOR_GREEN;
    recommendedAction = 'GÖZLEM / HAFİF (YEŞİL): Durumu stabil veya hafif yaralı, tahliye koridoru açılmalı.';
  }

  return {
    priority,
    urgencyScore,
    flagsSummary: flags,
    recommendedAction,
  };
}
