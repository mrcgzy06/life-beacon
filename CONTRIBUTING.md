# Katkıda Bulunma Rehberi (Contributing to LifeBeacon)

LifeBeacon, insan hayatını korumayı hedefleyen **%100 açık kaynaklı ve kâr amacı gütmeyen** bir afet teknolojisidir. Kod, algoritma, donanım veya dokümantasyon katkılarınız bir insanın enkaz altından çıkarılmasına vesile olabilir.

---

## 🌟 Temel İlkelerimiz

1. **Sıfır İnternet ve Sıfır SIM Bağımlılığı:** Geliştirilen hiçbir özellik internet, sunucu veya kimlik doğrulaması gerektirmemelidir. Her şey doğrudan radyo dalgaları (BLE) ile çalışmalıdır.
2. **Sıfır Bellek Sızıntısı (Zero-Allocation in Hot Loops):** Arama motorunun tarama ve yayın döngülerinde (Update/Loop) çöp toplayıcı (GC) duraksamalarına yol açacak gereksiz bellek tahsisatları yapılamaz.
3. **Gizlilik ve Mahremiyet (Zero PII):** Kazazedelerin adı, telefon numarası veya kimlik numarası asla telsiz dalgalarıyla açık yayınlanamaz. Yalnızca 4 baytlık geçici dinamik ID (Ephemeral UID) ve tıbbi triyaj bilgisi yayınlanır.

---

## 🛠️ Geliştirme Ortamı ve Testler

### 1. Depoyu Klonlama ve Kurulum
```bash
cd D:\Antigravity\life-beacon\packages\core
npm install
npm test
```

### 2. İnteraktif Simülatörü Çalıştırma
```bash
cd D:\Antigravity\life-beacon\apps\web-radar
npm install
npm run dev
```

### 3. Kod Standartları ve Kontrol Listesi
Bir Pull Request (PR) açmadan önce:
* [ ] Tüm testler eksiksiz geçmeli (`npm test`).
* [ ] Kod TypeScript `strict` modunda derlenebilmeli (`npx tsc`).
* [ ] Yeni bir özellik veya RF algoritması eklendiyse `tests/` altına birim testi yazılmalı.
* [ ] Protokol bayt formatında değişiklik yapıldıysa `spec/PROTOCOL_SPEC.md` güncellenmeli.

---

## 📜 Lisans ve Haklar
Depoya gönderilen tüm kodlar **Apache 2.0** lisansı kapsamında açık kaynak olarak insanlığın hizmetine sunulur.
