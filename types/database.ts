/**
 * MHRS-AI — Supabase veritabanı tipleri
 * supabase/migrations/0001_sema.sql ile birebir eşleşir.
 *
 * Not: Şema değiştiğinde `npx supabase gen types typescript --project-id <id>`
 * ile otomatik de üretebilirsiniz; bu dosya o çıktıyla aynı biçimdedir.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// ─── Enum karşılıkları ───────────────────────────────────────────────────────

export type Cinsiyet = "E" | "K";
export type RandevuDurumu = "aktif" | "onaylandi" | "iptal" | "gelmedi" | "tamamlandi";
export type Aciliyet = "normal" | "yuksek" | "acil";
export type YedekDurumu = "bekliyor" | "teklif_gonderildi" | "randevulandi" | "cikarildi";
export type Kanal = "web" | "whatsapp" | "telegram" | "sms";
export type MesajRolu = "hasta" | "asistan" | "sistem";
export type BildirimTuru = "hatirlatma" | "teyit" | "yedek_teklifi" | "acil_uyari";

export type Database = {
  public: {
    Tables: {
      branslar: {
        Row: {
          id: number;
          ad: string;
          aktif: boolean;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          ad: string;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          ad?: string;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      hastaneler: {
        Row: {
          id: number;
          ad: string;
          il: string;
          ilce: string | null;
          adres: string | null;
          enlem: number | null;
          boylam: number | null;
          aktif: boolean;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          ad: string;
          il: string;
          ilce?: string | null;
          adres?: string | null;
          enlem?: number | null;
          boylam?: number | null;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          ad?: string;
          il?: string;
          ilce?: string | null;
          adres?: string | null;
          enlem?: number | null;
          boylam?: number | null;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      poliklinikler: {
        Row: {
          id: number;
          hastane_id: number;
          brans_id: number;
          randevu_suresi_dk: number;
          aktif: boolean;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          hastane_id: number;
          brans_id: number;
          randevu_suresi_dk?: number;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          hastane_id?: number;
          brans_id?: number;
          randevu_suresi_dk?: number;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      doktorlar: {
        Row: {
          id: number;
          ad_soyad: string;
          unvan: string | null;
          poliklinik_id: number;
          aktif: boolean;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          ad_soyad: string;
          unvan?: string | null;
          poliklinik_id: number;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          ad_soyad?: string;
          unvan?: string | null;
          poliklinik_id?: number;
          aktif?: boolean;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      hastalar: {
        Row: {
          id: number;
          tc_kimlik_no: string;
          ad: string;
          soyad: string;
          dogum_tarihi: string;
          cinsiyet: Cinsiyet;
          telefon: string;
          il: string | null;
          ilce: string | null;
          kronik_hastaliklar: string[];
          tercih_edilen_kanal: Kanal;
          kayit_tarihi: string;
        };
        Insert: {
          id?: number;
          tc_kimlik_no: string;
          ad: string;
          soyad: string;
          dogum_tarihi: string;
          cinsiyet: Cinsiyet;
          telefon: string;
          il?: string | null;
          ilce?: string | null;
          kronik_hastaliklar?: string[];
          tercih_edilen_kanal?: Kanal;
          kayit_tarihi?: string;
        };
        Update: {
          id?: number;
          tc_kimlik_no?: string;
          ad?: string;
          soyad?: string;
          dogum_tarihi?: string;
          cinsiyet?: Cinsiyet;
          telefon?: string;
          il?: string | null;
          ilce?: string | null;
          kronik_hastaliklar?: string[];
          tercih_edilen_kanal?: Kanal;
          kayit_tarihi?: string;
        };
        Relationships: [];
      };
      randevu_slotlari: {
        Row: {
          id: number;
          doktor_id: number;
          poliklinik_id: number;
          baslangic_zamani: string;
          bitis_zamani: string;
          kapasite: number;
          esnek: boolean;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          doktor_id: number;
          poliklinik_id: number;
          baslangic_zamani: string;
          bitis_zamani: string;
          kapasite?: number;
          esnek?: boolean;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          doktor_id?: number;
          poliklinik_id?: number;
          baslangic_zamani?: string;
          bitis_zamani?: string;
          kapasite?: number;
          esnek?: boolean;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      randevular: {
        Row: {
          id: number;
          hasta_id: number;
          slot_id: number;
          poliklinik_id: number;
          doktor_id: number;
          durum: RandevuDurumu;
          olusturma_kaynagi: string;
          no_show_olasiligi: number | null;
          no_show_ozellikleri: Json | null;
          hava_durumu: string | null;
          olusturuldu: string;
          iptal_zamani: string | null;
          iptal_nedeni: string | null;
        };
        Insert: {
          id?: number;
          hasta_id: number;
          slot_id: number;
          poliklinik_id: number;
          doktor_id: number;
          durum?: RandevuDurumu;
          olusturma_kaynagi?: string;
          no_show_olasiligi?: number | null;
          no_show_ozellikleri?: Json | null;
          hava_durumu?: string | null;
          olusturuldu?: string;
          iptal_zamani?: string | null;
          iptal_nedeni?: string | null;
        };
        Update: {
          id?: number;
          hasta_id?: number;
          slot_id?: number;
          poliklinik_id?: number;
          doktor_id?: number;
          durum?: RandevuDurumu;
          olusturma_kaynagi?: string;
          no_show_olasiligi?: number | null;
          no_show_ozellikleri?: Json | null;
          hava_durumu?: string | null;
          olusturuldu?: string;
          iptal_zamani?: string | null;
          iptal_nedeni?: string | null;
        };
        Relationships: [];
      };
      yedek_liste: {
        Row: {
          id: number;
          hasta_id: number;
          brans_id: number;
          hastane_id: number | null;
          aciliyet: Aciliyet;
          sikayet: string | null;
          en_erkene_tarih: string;
          durum: YedekDurumu;
          teklif_randevu_id: number | null;
          teklif_bitis_zamani: string | null;
          kayit_zamani: string;
        };
        Insert: {
          id?: number;
          hasta_id: number;
          brans_id: number;
          hastane_id?: number | null;
          aciliyet?: Aciliyet;
          sikayet?: string | null;
          en_erkene_tarih?: string;
          durum?: YedekDurumu;
          teklif_randevu_id?: number | null;
          teklif_bitis_zamani?: string | null;
          kayit_zamani?: string;
        };
        Update: {
          id?: number;
          hasta_id?: number;
          brans_id?: number;
          hastane_id?: number | null;
          aciliyet?: Aciliyet;
          sikayet?: string | null;
          en_erkene_tarih?: string;
          durum?: YedekDurumu;
          teklif_randevu_id?: number | null;
          teklif_bitis_zamani?: string | null;
          kayit_zamani?: string;
        };
        Relationships: [];
      };
      semptom_analizleri: {
        Row: {
          id: number;
          hasta_id: number | null;
          sikayet_metni: string;
          onerilen_brans_id: number | null;
          aciliyet: Aciliyet;
          guven_skoru: number | null;
          model_adi: string | null;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          hasta_id?: number | null;
          sikayet_metni: string;
          onerilen_brans_id?: number | null;
          aciliyet?: Aciliyet;
          guven_skoru?: number | null;
          model_adi?: string | null;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          hasta_id?: number | null;
          sikayet_metni?: string;
          onerilen_brans_id?: number | null;
          aciliyet?: Aciliyet;
          guven_skoru?: number | null;
          model_adi?: string | null;
          olusturuldu?: string;
        };
        Relationships: [];
      };
      bildirimler: {
        Row: {
          id: number;
          hasta_id: number;
          kanal: Kanal;
          tur: BildirimTuru;
          mesaj_metni: string;
          ilgili_randevu_id: number | null;
          yanit: string | null;
          gonderim_zamani: string;
          yanit_zamani: string | null;
        };
        Insert: {
          id?: number;
          hasta_id: number;
          kanal?: Kanal;
          tur?: BildirimTuru;
          mesaj_metni: string;
          ilgili_randevu_id?: number | null;
          yanit?: string | null;
          gonderim_zamani?: string;
          yanit_zamani?: string | null;
        };
        Update: {
          id?: number;
          hasta_id?: number;
          kanal?: Kanal;
          tur?: BildirimTuru;
          mesaj_metni?: string;
          ilgili_randevu_id?: number | null;
          yanit?: string | null;
          gonderim_zamani?: string;
          yanit_zamani?: string | null;
        };
        Relationships: [];
      };
      sohbet_mesajlari: {
        Row: {
          id: number;
          oturum_kimligi: string;
          hasta_id: number | null;
          rol: MesajRolu;
          nijet: string | null;
          icerik: string;
          olusturuldu: string;
        };
        Insert: {
          id?: number;
          oturum_kimligi?: string;
          hasta_id?: number | null;
          rol: MesajRolu;
          nijet?: string | null;
          icerik: string;
          olusturuldu?: string;
        };
        Update: {
          id?: number;
          oturum_kimligi?: string;
          hasta_id?: number | null;
          rol?: MesajRolu;
          nijet?: string | null;
          icerik?: string;
          olusturuldu?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      vw_hasta_davranis: {
        Row: {
          hasta_id: number;
          ad_soyad: string;
          toplam_randevu: number;
          gelmeme_sayisi: number;
          iptal_sayisi: number;
          tamamlanan_sayisi: number;
          gelmeme_orani: number | null;
        };
        Relationships: [];
      };
      vw_poliklinik_performans: {
        Row: {
          poliklinik_id: number;
          hastane_id: number;
          brans_id: number;
          brans: string;
          slot_sayisi: number;
          aktif_randevu: number;
          gelmeme_sayisi: number;
          iptal_sayisi: number;
          gelmeme_orani: number | null;
        };
        Relationships: [];
      };
      vw_yedekten_kurtarilan: {
        Row: {
          ay: string;
          kurtarilan_randevu_sayisi: number;
        };
        Relationships: [];
      };
    };
    Functions: {};
    Enums: {
      cinsiyet_enum: Cinsiyet;
      randevu_durum_enum: RandevuDurumu;
      aciliyet_enum: Aciliyet;
      yedek_durum_enum: YedekDurumu;
      kanal_enum: Kanal;
      mesaj_rol_enum: MesajRolu;
      bildirim_tur_enum: BildirimTuru;
    };
    CompositeTypes: {};
  };
};

// ─── Sık kullanılan satır tipleri ─────────────────────────────────────────────

export type Brans = Database["public"]["Tables"]["branslar"]["Row"];
export type Hastane = Database["public"]["Tables"]["hastaneler"]["Row"];
export type Poliklinik = Database["public"]["Tables"]["poliklinikler"]["Row"];
export type Doktor = Database["public"]["Tables"]["doktorlar"]["Row"];
export type Hasta = Database["public"]["Tables"]["hastalar"]["Row"];
export type RandevuSlotu = Database["public"]["Tables"]["randevu_slotlari"]["Row"];
export type Randevu = Database["public"]["Tables"]["randevular"]["Row"];
export type YedekListeKaydi = Database["public"]["Tables"]["yedek_liste"]["Row"];
export type SemptomAnalizi = Database["public"]["Tables"]["semptom_analizleri"]["Row"];
export type Bildirim = Database["public"]["Tables"]["bildirimler"]["Row"];
export type SohbetMesaji = Database["public"]["Tables"]["sohbet_mesajlari"]["Row"];
