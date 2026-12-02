-- ============================================================================
-- MHRS-AI · 0003 — Modül 5: Yedek teklifi ↔ slot bağlantısı
-- ----------------------------------------------------------------------------
-- Yedek teklifi gönderildiğinde henüz randevu OLUŞMAZ ("ilk onaylayana atanır");
-- bu yüzden teklif bildirimi doğrudan SLOT'u işaret eder. Onay geldiğinde
-- randevu oluşturulur ve bildirim ilgili_randevu_id ile de bağlanır.
--
-- Kullanım: `npm run db:kur` bu dosyayı kolon yoksa otomatik uygular.
-- ============================================================================

BEGIN;

ALTER TABLE bildirimler
  ADD COLUMN ilgili_slot_id BIGINT REFERENCES randevu_slotlari(id) ON DELETE SET NULL;

COMMENT ON COLUMN bildirimler.ilgili_slot_id IS
  'Modül 5: yedek teklif bildiriminin hangi slota ait olduğu (teklif aşamasında randevu henüz yoktur).';

COMMIT;
