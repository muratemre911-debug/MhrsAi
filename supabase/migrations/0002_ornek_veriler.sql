-- ============================================================================
-- MHRS-AI  ·  ÖRNEK / DEMO VERİLERİ
-- ----------------------------------------------------------------------------
-- Kullanım : 0001_sema.sql ÇALIŞTIRILDIKTAN SONRA Supabase SQL Editor'de
--            bu dosyanın tamamını yapıştırıp Run'a basın.
--
-- Bu dosya sadece ŞEMAYI TANIMAK için küçük bir örnek setidir.
-- "Binlerce sentetik hasta" üretimi Modül 1'in bir sonraki adımıdır ve
-- scripts/sentetik-veri-uret.ts betiğiyle yapılacaktır.
--
-- YENİDEN ÇALIŞTIRMAK İSTERSENİZ önce şu satırı çalıştırın:
--   TRUNCATE TABLE sohbet_mesajlari, bildirimler, semptom_analizleri,
--     yedek_liste, randevular, randevu_slotlari, doktorlar, poliklinikler,
--     hastaneler, branslar, hastalar RESTART IDENTITY CASCADE;
-- ============================================================================

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- BRANŞLAR
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO branslar (id, ad) VALUES
(1,  'Kardiyoloji'),
(2,  'Dahiliye (İç Hastalıkları)'),
(3,  'Nöroloji'),
(4,  'Göz Hastalıkları'),
(5,  'Kulak Burun Boğaz'),
(6,  'Ortopedi ve Travmatoloji'),
(7,  'Dermatoloji'),
(8,  'Çocuk Sağlığı ve Hastalıkları'),
(9,  'Kadın Hastalıkları ve Doğum'),
(10, 'Üroloji');
SELECT setval('branslar_id_seq', 10, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- HASTANELER (hayali kurumlar)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO hastaneler (id, ad, il, ilce, adres, enlem, boylam) VALUES
(1, 'Marmara Şehir Hastanesi',              'İstanbul', 'Ataşehir', 'Örnek Mah. Sağlık Cad. No:1', 40.9923, 29.1244),
(2, 'Anadolu Eğitim ve Araştırma Hastanesi', 'Ankara',   'Çankaya',  'Örnek Mah. Hastane Cad. No:12', 39.9075, 32.8541),
(3, 'Ege Şehir Hastanesi',                   'İzmir',    'Karşıyaka', 'Örnek Mah. Deniz Cad. No:7',  38.4637, 27.1124);
SELECT setval('hastaneler_id_seq', 3, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- POLİKLİNİKLER (hastane × branş)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO poliklinikler (id, hastane_id, brans_id, randevu_suresi_dk) VALUES
(1,  1, 1, 15),   -- Marmara  · Kardiyoloji
(2,  1, 2, 15),   -- Marmara  · Dahiliye
(3,  1, 3, 20),   -- Marmara  · Nöroloji
(4,  1, 4, 15),   -- Marmara  · Göz
(5,  2, 1, 15),   -- Anadolu  · Kardiyoloji
(6,  2, 2, 15),   -- Anadolu  · Dahiliye
(7,  2, 5, 15),   -- Anadolu  · KBB
(8,  2, 6, 20),   -- Anadolu  · Ortopedi
(9,  3, 1, 15),   -- Ege      · Kardiyoloji
(10, 3, 4, 15),   -- Ege      · Göz
(11, 3, 7, 15),   -- Ege      · Dermatoloji
(12, 3, 8, 15);   -- Ege      · Çocuk
SELECT setval('poliklinikler_id_seq', 12, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- DOKTORLAR
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO doktorlar (id, ad_soyad, unvan, poliklinik_id) VALUES
(1,  'Ayşe Yıldız',  'Prof. Dr.', 1),
(2,  'Mehmet Öztürk', 'Uzm. Dr.', 1),
(3,  'Zeynep Kaya',   'Uzm. Dr.', 2),
(4,  'Ali Şahin',     'Doç. Dr.', 3),
(5,  'Elif Demir',    'Uzm. Dr.', 4),
(6,  'Hakan Çelik',   'Uzm. Dr.', 5),
(7,  'Fatma Aydın',   'Uzm. Dr.', 6),
(8,  'Mustafa Arslan', 'Prof. Dr.', 7),
(9,  'Sultan Koç',    'Uzm. Dr.', 8),
(10, 'Emre Doğan',    'Uzm. Dr.', 9),
(11, 'Gül Özkan',     'Uzm. Dr.', 10),
(12, 'Burak Yılmaz',   'Doç. Dr.', 11),
(13, 'Ceren Aksoy',   'Uzm. Dr.', 12);
SELECT setval('doktorlar_id_seq', 13, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- ÖRNEK HASTALAR
-- Modül 1 senaryosu: "Ahmet Yılmaz, 45 yaşında, son 1 yılda 3 kez
-- randevusuna gitmedi, 2 kez Kardiyolojiye başvurdu."
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO hastalar (id, tc_kimlik_no, ad, soyad, dogum_tarihi, cinsiyet, telefon, il, ilce, kronik_hastaliklar, tercih_edilen_kanal) VALUES
(1, '10000000001', 'Ahmet', 'Yılmaz', '1981-03-15', 'E', '+905551112233', 'İstanbul', 'Ataşehir', '{hipertansiyon}', 'whatsapp'),
(2, '10000000002', 'Fatma', 'Kara',   '1968-07-02', 'K', '+905552223344', 'İstanbul', 'Kadıköy', '{}',             'web');
SELECT setval('hastalar_id_seq', 2, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- SLOT'LAR (son 1 yılı kapsayan geçmiş + yarının slot'u)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO randevu_slotlari (id, doktor_id, poliklinik_id, baslangic_zamani, bitis_zamani, kapasite, esnek) VALUES
(1, 1, 1, (current_date - 330) + time '09:00', (current_date - 330) + time '09:15', 1, false),
(2, 3, 2, (current_date - 300) + time '10:00', (current_date - 300) + time '10:15', 1, false),
(3, 4, 3, (current_date - 240) + time '11:00', (current_date - 240) + time '11:20', 1, false),
(4, 1, 1, (current_date - 150) + time '09:30', (current_date - 150) + time '09:45', 1, false),
(5, 5, 4, (current_date - 90)  + time '14:00', (current_date - 90)  + time '14:15', 1, false),
(6, 2, 1, (current_date + 1)   + time '14:00', (current_date + 1)   + time '14:15', 1, true);
-- 6 numaralı slot 'esnek=true': no-show olasılığı %30 olan bir hasta alındığı
-- için Modül 3 overbooking (çifte randevu) için işaretlemiş örnek.
SELECT setval('randevu_slotlari_id_seq', 6, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- RANDEVULAR (sentetik geçmiş + 1 aktif)
--   1 ve 4 → 2 kez Kardiyoloji başvurusu (tamamlandı)
--   2, 3, 5 → son 1 yılda 3 no-show
--   6      → yarın 14:00 Kardiyoloji (aktif, chatbot üzerinden alındı)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO randevular (id, hasta_id, slot_id, poliklinik_id, doktor_id, durum, olusturma_kaynagi, no_show_olasiligi, hava_durumu, olusturuldu) VALUES
(1, 1, 1, 1, 1, 'tamamlandi', 'web',     0.12, 'Açık',     (current_date - 345) + time '20:00'),
(2, 1, 2, 2, 3, 'gelmedi',    'web',     0.71, 'Yağmurlu', (current_date - 315) + time '20:00'),
(3, 1, 3, 3, 4, 'gelmedi',    'web',     0.55, 'Açık',     (current_date - 255) + time '20:00'),
(4, 1, 4, 1, 1, 'tamamlandi', 'web',     0.20, 'Açık',     (current_date - 165) + time '20:00'),
(5, 1, 5, 4, 5, 'gelmedi',    'web',     0.62, 'Karlı',    (current_date - 105) + time '20:00'),
(6, 1, 6, 1, 2, 'aktif',      'chatbot', 0.30, 'Yağmurlu', now());
SELECT setval('randevular_id_seq', 6, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MODÜL 2 — SEMPTOM ANALİZİ ÖRNEĞİ
-- "Gözlerimde kararma var, merdiven çıkarken göğsüm sıkışıyor" → Kardiyoloji
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO semptom_analizleri (id, hasta_id, sikayet_metni, onerilen_brans_id, aciliyet, guven_skoru, model_adi) VALUES
(1, 1, 'Gözlerimde kararma var, merdiven çıkarken göğsüm sıkışıyor', 1, 'yuksek', 0.87, 'kural_tabanli_v1');
SELECT setval('semptom_analizleri_id_seq', 1, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MODÜL 4 — BİLDİRİM ÖRNEĞİ (randevudan ~24 saat önce teyit mesajı)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO bildirimler (id, hasta_id, kanal, tur, mesaj_metni, ilgili_randevu_id) VALUES
(1, 1, 'whatsapp', 'teyit',
    'Yarın saat 14:00''te Kardiyoloji randevunuz var. Gelecek misiniz? (Evet / İptal Et)',
    6);
SELECT setval('bildirimler_id_seq', 1, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MODÜL 4 — CHATBOT DİYALOG GÜNLÜĞÜ ÖRNEĞİ
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO sohbet_mesajlari (id, oturum_kimligi, hasta_id, rol, nijet, icerik) VALUES
(1, '3f2a1b2c-1111-2222-3333-444455556666', 1, 'hasta',   'triyaj',       'Gözlerimde kararma var, merdiven çıkarken göğsüm sıkışıyor'),
(2, '3f2a1b2c-1111-2222-3333-444455556666', 1, 'asistan', NULL,           'Belirtileriniz kalp-dolaşım sistemiyle ilgili olabilir. Size Kardiyoloji branşını öneriyorum.');
SELECT setval('sohbet_mesajlari_id_seq', 2, true);

-- ─────────────────────────────────────────────────────────────────────────────
-- MODÜL 5 — YEDEK LİSTE ÖRNEĞİ
-- Fatma Kara, Marmara'da Kardiyoloji bulamadı ve yedek listeye kaydoldu.
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO yedek_liste (id, hasta_id, brans_id, hastane_id, aciliyet, sikayet, en_erkene_tarih, durum) VALUES
(1, 2, 1, 1, 'yuksek', 'Nefes darlığı ve merdiven çıkarken göğüs ağrısı', CURRENT_DATE, 'bekliyor');
SELECT setval('yedek_liste_id_seq', 1, true);

COMMIT;

-- ============================================================================
-- DOĞRULAMA — SQL Editor'de tek tek çalıştırıp sonucu görebilirsiniz:
--
--   SELECT * FROM vw_hasta_davranis;            -- Ahmet'in gelmeme oranı
--   SELECT * FROM randevular ORDER BY id;       -- sentetik geçmiş
--   SELECT * FROM vw_yedekten_kurtarilan;       -- Modül 6 metriği (şimdilik boş)
--
-- Overbooking testi: 6. slot'a (kapasite=1) ikinci aktif randevu eklemeye
-- çalışın — trigger reddedecek:
--   INSERT INTO randevular (hasta_id, slot_id, poliklinik_id, doktor_id)
--   VALUES (2, 6, 1, 2);                        -- ← hata vermesi GEREKİR
-- ============================================================================
