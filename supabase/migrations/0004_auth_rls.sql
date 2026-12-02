-- ============================================================================
-- MHRS-AI · 0004 — Modül "Üretim Güvenliği": Gerçek Kimlik Doğrulama + RLS
-- ----------------------------------------------------------------------------
-- Ne yapar?
--   1. hastalar.auth_user_id (Supabase Auth bağlantısı; FK atlanır — auth şeması
--      platform tarafından yönetilir, çapraz-şema FK taşıma risklidir)
--   2. DEMO politikalari KALDIRILIR (anon+authenticated tam erişimi kapanır)
--   3. Yeni politikalar:
--      · Referans veriler (branş/hastane/poliklinik/doktor/slot): herkese OKUNUR
--      · Hasta verileri (profil, randevu, bildirim, yedek, analiz, sohbet):
--        YALNIZ sahibi okur/yazar (auth_user_id = auth.uid() üzerinden)
--      · Yazma işlemlerinin bir kısmı güvenilir sunucu kodundan service-role
--        ile yapılır (randevuOlustur, yedek motoru, cron) — RLS bunları atlar
--   4. vw_hasta_davranis görünümü anon/authenticated'a KAPATILIR
--      (görünümler tablo RLS'i atlar; hasta bazlı istatistik hassastır;
--       service-role dashboard toplamlarında kullanır)
--
-- Etki: anonim ziyaretçi yalnız reference veri + kendi oturumunu görür.
-- ============================================================================

BEGIN;

-- 1. Auth bağlantı kolonu
ALTER TABLE hastalar ADD COLUMN auth_user_id UUID;
CREATE UNIQUE INDEX hastalar_auth_user_id_uniq ON hastalar (auth_user_id) WHERE auth_user_id IS NOT NULL;
COMMENT ON COLUMN hastalar.auth_user_id IS 'Supabase Auth kullanıcı kimliği (auth.users.id) — gerçek giriş ile hasta profilini bağlar.';

-- 2. Demo politikaları kaldır
DROP POLICY IF EXISTS demo_erisim_branslar           ON branslar;
DROP POLICY IF EXISTS demo_erisim_hastaneler        ON hastaneler;
DROP POLICY IF EXISTS demo_erisim_poliklinikler      ON poliklinikler;
DROP POLICY IF EXISTS demo_erisim_doktorlar         ON doktorlar;
DROP POLICY IF EXISTS demo_erisim_hastalar          ON hastalar;
DROP POLICY IF EXISTS demo_erisim_randevu_slotlari  ON randevu_slotlari;
DROP POLICY IF EXISTS demo_erisim_randevular        ON randevular;
DROP POLICY IF EXISTS demo_erisim_yedek_liste       ON yedek_liste;
DROP POLICY IF EXISTS demo_erisim_semptom_analizleri ON semptom_analizleri;
DROP POLICY IF EXISTS demo_erisim_bildirimler      ON bildirimler;
DROP POLICY IF EXISTS demo_erisim_sohbet_mesajlari  ON sohbet_mesajlari;

-- 3a. Referans veri: herkese okunur (yazma politika yok → yalnız service-role)
CREATE POLICY ref_okuma_branslar          ON branslar         FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY ref_okuma_hastaneler        ON hastaneler       FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY ref_okuma_poliklinikler      ON poliklinikler    FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY ref_okuma_doktorlar         ON doktorlar        FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY ref_okuma_randevu_slotlari  ON randevu_slotlari FOR SELECT TO anon, authenticated USING (true);

-- 3b. Hasta profili: yalnız sahibi
CREATE POLICY hasta_okuma ON hastalar FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());
CREATE POLICY hasta_ekleme ON hastalar FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = auth.uid());
CREATE POLICY hasta_guncelleme ON hastalar FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

-- 3c. Hasta verisi: sahiplik hasta_id üzerinden çözülür
CREATE POLICY randevu_okuma ON randevular FOR SELECT TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
CREATE POLICY randevu_ekleme ON randevular FOR INSERT TO authenticated
  WITH CHECK (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
CREATE POLICY randevu_guncelleme ON randevular FOR UPDATE TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()))
  WITH CHECK (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));

CREATE POLICY bildirim_okuma ON bildirimler FOR SELECT TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));

CREATE POLICY yedek_okuma ON yedek_liste FOR SELECT TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
CREATE POLICY yedek_ekleme ON yedek_liste FOR INSERT TO authenticated
  WITH CHECK (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
CREATE POLICY yedek_guncelleme ON yedek_liste FOR UPDATE TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()))
  WITH CHECK (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));

CREATE POLICY analiz_okuma ON semptom_analizleri FOR SELECT TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
-- kayıt: sahibi olarak VEYA anonim analiz (hasta_id NULL — giriş yapmadan triyaj)
CREATE POLICY analiz_ekleme ON semptom_analizleri FOR INSERT TO authenticated
  WITH CHECK (
    hasta_id IS NULL
    OR hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid())
  );

CREATE POLICY sohbet_okuma ON sohbet_mesajlari FOR SELECT TO authenticated
  USING (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));
CREATE POLICY sohbet_ekleme ON sohbet_mesajlari FOR INSERT TO authenticated
  WITH CHECK (hasta_id IN (SELECT id FROM hastalar WHERE auth_user_id = auth.uid()));

-- 3d. Politika notu
COMMENT ON POLICY randevu_ekleme ON randevular IS
  'Güvenilir sunucu kodu (service-role) RLS denetimini atlar; kullanıcı oturumu yalnız kendi adına randevu açar.';

-- 4. Hassas görünümü kapat
REVOKE SELECT ON vw_hasta_davranis FROM anon, authenticated;
-- (vw_poliklinik_performans ve vw_yedekten_kurtarilan toplamsal metriklerdir;
--  dashboard anon tarayıcısına açıktır — hasta kimliği içermezler)

COMMIT;
