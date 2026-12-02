# MHRS-AI — Yapay Zekâ Destekli Randevu Sistemi

KVKK uyumlu, **tamamı sentetik veri** üzerinde çalışan akıllı randevu platformu.
Tam yığın: **Next.js (App Router) · Supabase (PostgreSQL) · Vercel**.

> ⚠️ Sistemdeki hiçbir hasta verisi gerçektir; tüm profiller ve kayıtlar
> `scripts/sentetik-veri-uret.ts` betiğiyle üretilir.

---

## Modüller ve karşılık geldikleri dosyalar

| # | Modül | Veritabanı | Kod |
|---|-------|-----------|-----|
| 1 | Veri Yönetimi ve Sentetik Veri | tüm şema | `scripts/sentetik-veri-uret.ts` |
| 2 | Akıllı Semptom Analizi (AI Triyaj) | `semptom_analizleri` | `lib/ai/triyaj.ts`, `app/api/triyaj` |
| 3 | Akıllı Çizelgeleme + No-Show Tahmini | `randevu_slotlari`, `randevular` | `lib/ai/noShowTahmini.ts` |
| 4 | İletişim ve Diyalog Otomasyonu | `bildirimler`, `sohbet_mesajlari` | `app/api/bildirim`, `app/api/cron/hatirlatma`, `app/sohbet` |
| 5 | İptal, Akıllı Sıra ve Yedek Liste | `yedek_liste` | `app/api/yedek-liste`, `app/api/cron/yedek-doldur` |
| 6 | Sistem Mimarisi, API ve Dashboard | `vw_*` görünümleri | `app/api/istatistik`, `app/panel` |

## Kurulum (adım adım)

1. **Supabase projesi oluştur** → [supabase.com/dashboard](https://supabase.com/dashboard)
2. **Şemayı çalıştır:** SQL Editor → New query →
   `supabase/migrations/0001_sema.sql` içeriğini yapıştır → **Run**
3. **Örnek verileri çalıştır:** aynı şekilde
   `supabase/migrations/0002_ornek_veriler.sql` → **Run**
4. **Ortam değişkenleri:** `.env.local.example` dosyasını `.env.local` olarak
   kopyala, Project Settings → API bölümündeki anahtarları doldur.
5. **Bağımlılıklar ve geliştirme sunucusu:**
   ```bash
   npm install
   npm run dev        # http://localhost:3000
   ```

## Klasör yapısı

```
MhrsAi/
├── app/                          # Next.js App Router
│   ├── layout.tsx                # Kök yerleşim (lang="tr")
│   ├── page.tsx                  # Tanıtım sayfası
│   ├── globals.css               # Tailwind v4 girişi
│   ├── sohbet/page.tsx           # Hasta chatbot arayüzü   (Modül 4)
│   ├── panel/page.tsx           # Yönetim dashboard'ı      (Modül 6)
│   └── api/                      # Route Handler'lar (Vercel'de sunucu tarafı)
│       ├── triyaj/               #   semptom → branş        (Modül 2)
│       ├── musait-slotlar/       #   boş slot sorgusu
│       ├── randevu/              #   listele / oluştur
│       │   └── [id]/             #   iptal / durum güncelle (→ Modül 5 tetiği)
│       ├── yedek-liste/          #   yedeğe yazılma         (Modül 5)
│       ├── bildirim/             #   mesaj gönderimi        (Modül 4)
│       │   └── [id]/yanit/       #   "Evet / İptal" yanıtları
│       ├── cron/hatirlatma/      #   24 saat önce teyit     (Modül 4)
│       ├── cron/yedek-doldur/    #   iptalleri doldur       (Modül 5)
│       └── istatistik/           #   dashboard metrikleri  (Modül 6)
├── components/
│   ├── chatbot/SohbetPenceresi.tsx
│   └── panel/IstatistikKarti.tsx
├── lib/
│   ├── supabase/                 # 3 istemci: tarayıcı / sunucu / admin
│   │   ├── client.ts             #   anon anahtar (RLS etkili)
│   │   ├── server.ts             #   server component'ler (RLS etkili)
│   │   └── admin.ts              #   ⚠️ service role (RLS bypass) — sadece cron/motor
│   ├── ai/
│   │   ├── triyaj.ts             #   Modül 2 sınıflandırıcı
│   │   └── noShowTahmini.ts      #   Modül 3 olasılık modeli
│   └── utils.ts                  #   tr-TR biçimlendirme yardımcıları
├── types/
│   └── database.ts               # Şemayla birebir Supabase tipleri
├── scripts/
│   └── sentetik-veri-uret.ts     # Modül 1: binlerce sentetik hasta üretici
├── supabase/
│   └── migrations/
│       ├── 0001_sema.sql         # Tablolar, FK'lar, trigger, görünümler, RLS
│       └── 0002_ornek_veriler.sql# Tanıtım amaçlı küçük örnek set
├── .env.local.example            # Ortam değişkenleri şablonu
└── vercel.json                   # Cron tanımları (hatırlatma + yedek doldur)
```

## Veritabanı şeması özeti

```
branslar ──< poliklinikler >── hastaneler
   │              │
   │              └──< doktorlar ──< randevu_slotlari ──< randevular >── hastalar
   │                                                        │
   ├──< yedek_liste (teklif_randevu_id ──────────────────────┘ )
   ├──< semptom_analizleri (onerilen_brans_id)      [Modül 2]
   │
   ├──< bildirimler (ilgili_randevu_id)             [Modül 4]
   └──< sohbet_mesajlari (hasta_id)                 [Modül 4]
```

Önemli tasarım kararları:

- **Geçmiş kayıtlar ayrı tablo değil:** sentetik "geçmiş", `randevular`
  tablosunda `durum='tamamlandi' / 'gelmedi'` satırlarıdır → Modül 3 modeli
  tek tablodan hem özellik hem etiket çıkarır.
- **`randevu_slotlari.kapasite` (1-2):** overbooking'i (çifte randevu) şema
  seviyesinde tanımlar; bir trigger kapasite aşımını veritabanında engeller.
- **`randevular.olusturma_kaynagi='yedek_sistem'`:** Modül 6'nın "kurtarılan
  randevu" metriğinin kaynağı (`vw_yedekten_kurtarilan`).
- **RLS açık, politikalar DEMO amaçlı gevşek:** anon + authenticated tam
  erişir. Gerçek kimlik doğrulama eklendiğindepolitika'lar
  "hasta yalnız kendi satırlarını görür" şeklinde sıkılaştırılmalı.
- **`vw_hasta_davranis`** görünümü: hasta başına no-show sayısı/oranı —
  Modül 3'ün temel girdisi, hazır hesaplanmış durumda.

## Vercel'e dağıtım

```bash
npm run build        # yerelde doğrulama
vercel               # veya GitHub'a push edip Vercel'e bağla
```

- Ortam değişkenlerini Vercel projesine de ekle (`.env.local.example` referansı).
- `vercel.json` içindeki cron'lar **Hobby planda günde 1 kez** çalışır;
  daha sık kontrol gerekiyorsa Pro plan veya harici zamanlayıcı kullan.

## Geliştirme sırası

1. ✅ **Modül 1a** — veritabanı şeması + proje iskeleti (bu depo hali)
2. ⏳ **Modül 1b** — sentetik veri üretici (`npm run sentetik`)
3. Modül 2 — kural tabanlı triyaj → `lib/ai/triyaj.ts`
4. Modül 3 — no-show modeli + esnek slot atama
5. Modül 4 — chatbot arayüzü + teyit akışı
6. Modül 5 — iptal → yedek doldurma motoru
7. Modül 6 — panel grafikleri
