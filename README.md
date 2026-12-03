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
2. **Ortam değişkenleri:** `.env.local.example` dosyasını `.env.local` olarak
   kopyala, Project Settings → API bölümündeki anahtarları doldur.
3. **Şemayı kur** — üç yoldan biri:
   - **A (önerilen, tam otomatik):** hesabında Access Token oluştur
     (`dashboard/account/tokens`) → `.env.local`'a `SUPABASE_ACCESS_TOKEN=sbp_...`
     ekle → `npm run db:kur` → betik HTTPS üzerinden şemayı kurar.
   - **B (el ile):** Supabase → SQL Editor → `supabase/migrations/0001_sema.sql`
     içeriğini yapıştır → Run. (İstersen `0002_ornek_veriler.sql`'i de
     çalıştırabilirsin ama aşağıdaki üretici zaten daha kapsamlı veri atıyor.)
   - **C:** ağın 5432'ye izin veriyorsa `DATABASE_URL` ile `npm run db:kur`.
     > Not: birçok ağ 5432'yi içerik düzeyinde engeller (TCP açılır, protokol
     > yanıtlanmaz) — böylesi ağlarda A veya B yolunu kullan.
4. **Sentetik veriyi üret:**
   ```bash
   npm install
   npm run sentetik            # 2000 hasta (varsayılan)
   npm run sentetik -- 500     # hızlı deneme
   ```
   Betik REST (HTTPS) üzerinden çalışır → her ağta çalışır. Ahmet Yılmaz
   senaryosunu her koşulda birebir üretir ve sonunda tablo sayılarını raporlar.
5. **Geliştirme sunucusu:** `npm run dev` → http://localhost:3000

### Betikler

| Komut | Görevi |
|---|---|
| `npm run db:kur` | Şemayı kurar (yoksa) + bekleyen geçişleri (0003+) otomatik uygular |
| `npm run db:sifirla` | Şemayı **siler** ve sıfırdan kurar |
| `npm run sentetik` | Tüm sentetik veriyi yeniden üretir (eskiyi siler) |
| `npm run egit:no-show` | No-show modelini sentetik geçmişten eğitir → `lib/ai/model/no-show.json` |
| `npm run test:triyaj` | Modül 2 testleri: DeepSeek yolu + kural ağı + route (8 doğrulama) |
| `npm run test:randevu` | Modül 3 testleri: tahmin + overbooking + liste (8 doğrulama) |
| `npm run test:sohbet` | Modül 4 testleri: sohbet akışı + cron teyiti + Evet/İptal (19 doğrulama) |
| `npm run test:yedek` | Modül 5 testleri: iptal → sıralı teklif → ilk onay kazanan (20 doğrulama) |
| `npm run test:panel` | Modül 6 testleri: istatistik paketi + HTTP ucu (11 doğrulama) |
| `npm run demo-hesaplar` | Demo giriş hesaplarını oluşturur/bağlar (idempotent) |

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

1. ✅ **Modül 1a** — veritabanı şeması + proje iskeleti
2. ✅ **Modül 1b** — sentetik veri üretici: `npm run sentetik`
   (yüklü: 2002 hasta, 8.765 randevu [1.488 no-show etiketli], 21.907 slot,
   136 yedek liste kaydı, 373 triyaj analizi, 544 bildirim, 100 sohbet kaydı)
3. ✅ **Modül 2** — AI triyaj: `POST /api/triyaj` çalışıyor
   (DeepSeek-V4.1-Flash JSON modu + kural tabanlı güvenlik ağı; acil tespit,
   acil_uyari bildirimi, 7 günlük boş kapasite raporu — 8/8 test: `npm run test:triyaj`)
4. ✅ **Modül 3** — No-show tahmini + akıllı çizelgeleme: `POST /api/randevu`
   (sıfırdan lojistik regresyon: `npm run egit:no-show` → AUC(test)=0.66,
   öğrenilen katsayılar üretici süreciyle uyumlu; %60+ riskli randevuda slot
   overbooking'e açılır [kapasite=2, esnek] — 8/8 test: `npm run test:randevu`)
5. ✅ **Modül 4** — Chatbot & teyit akışı çalışıyor
   (sohbet içinden triyaj → slot önerisi → randevu; her adım `sohbet_mesajlari`'na
   günlüklenir; `cron/hatirlatma` 24 saat önce tercih edilen kanala teyit
   bildirimi + tekrar engeli; "Evet/İptal" yanıtları randevu durumunu anında
   günceller — 19/19 test: `npm run test:sohbet`)
6. ✅ **Modül 5** — Yedek doldurma motoru çalışıyor
   (PATCH /api/randevu/[id] iptali ANINDA tetikler; adaylar aciliyet → konum →
   FIFO ile sıralanır, ilk onaylayana randevu atanır ['yedek_sistem' kaynağı —
   Modül 6 metriği beslenir]; ret eden sıraya geri döner; cron güvenlik ağı —
   21/21 test: `npm run test:yedek`)
7. ✅ **Modül 6** — Yönetim paneli canlı
   (`/panel` + `GET /api/istatistik` tek kaynaktan beslenir: **kurtarılan randevu
   sayısı** [spesifikasyon metriği], aylık trend grafiği, no-show oranları,
   triyaj aciliyet dağılımı, teyit yanıtları, model katsayıları — 11/11 test:
   `npm run test:panel`)

**Proje tamamlandı:** 6 modülün tümü uçtan uca çalışıyor; test suite'leri gerçek
kimlik doğrulama (Supabase Auth + RLS) altında yeşil. Üretim paketi hazır:
Vercel dağıtım şablonu, demo hesapları, haftalık model yeniden eğitimi
(GitHub Actions) ve kanal-webhook güvenlik modeli.

## Canlı Dağıtım

| | |
|---|---|
| **Üretim URL** | https://mhrs-ai.vercel.app |
| **Vercel projesi** | `mhrs-ai` (Hobby) |
| **Cron'lar** | hatırlatma 10:30 UTC · yedek-doldur 10:40 UTC (günlük) |
| **Otomatik dağıtım** | main'e her push canliya (`.github/workflows/deploy.yml`) |
| **Demo giriş** | `ahmet@mhrs-demo.local` / `Demo1234!` (diğerleri: fatma@, demo5@, demo6@) |

> Dağıtım zinciri: `git push` → derleme denetimi → Vercel `--prod`. Model
> yeniden eğitimi de değiştiğinde aynı zinciri kendisi tetikler (kullanıcı
> kimliğiyle commit → otomatik dağıtım). İleride GitHub↔Vercel resmî Git
> entegrasyonunu dashboard'dan bağlarsanız `deploy.yml` gereksizleşir (o zaman
> silebilirsiniz).

## Kimlik Doğrulama (üretim modu)

Demo RLS politikaları **KAPALI** (migration `0004_auth_rls`): anonim ziyaretçi
yalnız referans veri (branş/hastane/poliklinik/doktor/slot) görür; tüm hasta
verileri satır seviyesinde sahibine kilitli.

- **Giriş:** `/giris` · **Kayıt:** `/kayit` (profil sunucu tarafında sentetik TC/telefon ile kurulur — hiçbir gerçek veri toplanmaz)
- **Demo hesapları:** `npm run demo-hesaplar`
  `ahmet@mhrs-demo.local` · `fatma@mhrs-demo.local` · `demo5@` · `demo6@` — parola: `Demo1234!`
- **Yetkilendirme modeli:** "route doğrular, admin uygular" — kullanıcı
  bağlamından gelen her şey DB'de RLS ile de kilitli (defense in depth);
  güvenilir sunucu işlemleri (randevu çekirdeği, yedek motoru, cron) service-role ile
- **Kanal/webhook yolu:** `Authorization: Bearer CRON_SECRET` — cron, yedek motoru
  ve gelecekteki WhatsApp/SMS yanıtları bu yoldan işlenir
- **Oturum yenileme:** `proxy.ts` (Next 16 Proxy) her istekte çerezleri tazeler
- `vw_hasta_davranis` görünümü anonim erişime kapalıdır (hassas istatistik)

## Vercel'e dağıtım

1. Depoyu GitHub'a push'layın (tüm migration'lar + model + workflow dahil)
2. Vercel → **Add New → Project** → repo'yu seçin (Next.js otomatik algılanır)
3. **Environment Variables** (Production):
   `NEXT_PUBLIC_SUPABASE_URL` · `NEXT_PUBLIC_SUPABASE_ANON_KEY` ·
   `SUPABASE_SERVICE_ROLE_KEY` · `DEEPSEEK_API_KEY` · `DEEPSEEK_MODEL=deepseek-flash` ·
   `CRON_SECRET` (rastgele uzun metin)
4. Deploy → cron'lar `vercel.json`'dan devreye girer (Hobby planında günde 1;
   sık teyit penceresi için Pro plan veya harici zamanlayıcı önerilir)

## Canlı Model Yeniden Eğitimi (MLOps-lite)

`.github/workflows/model-yeniden-egit.yml` — her pazartesi 03:00 UTC (veya
manuel tetikleme): güncel randevu verisiyle `npm run egit:no-show` koşar,
model dosyası değiştiyse commit'ler → push → Vercel yeniden dağıtır.
Güvenlik eşiği: 1000 örnek altında mevcut model ezilmez.

**Gerekli GitHub Secrets:** `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`

## AI sağlayıcı: DeepSeek

Doğrulanan model **DeepSeek-V4.1-Flash** (`deepseek-flash`):
- 1M bağlam penceresi, metin+görsel girdi
- JSON modu (`response_format`) → triyaj çıktısı yapılandırılmış
- "reasoning" modeli → hız için `effort:"low"` kullanılıyor (bkz. `lib/ai/deepseek.ts`)
- Yanıtın `content` alanı okunur; `reasoning_content` bütçeyi tükettiğinde
  `max_tokens` artırılmalı (öntanımlı 1500)
