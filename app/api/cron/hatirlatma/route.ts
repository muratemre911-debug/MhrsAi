// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 (CRON) — Randevudan ~24 saat önce teyit mesajı
// Vercel Cron bu ucu çağırır (bkz. vercel.json); Authorization: Bearer CRON_SECRET
//
// Akış:
//   1. 23-25 saat sonrası içinde slot_zamanı olan AKTİF randevuları bul
//   2. Her randevu için: zaten teyit bildirimi gönderilmiş mi? (tekrar engeli)
//   3. Hastanın tercih ettiği kanala (web/whatsapp/telegram/sms) teyit bildirimi yaz:
//      "Randevunuz: 3 Ara 2026 14:00 — Kardiyoloji. Gelecek misiniz? (Evet / İptal Et)"
//
// NOT: Çapraşır hasta verisi taradığından service-role (admin) istemcisi kullanır
//      — RLS bypass edilir; bu kod yalnızca sunucu tarafında (cron) çalışır.
//      Vercel Hobby planı cron sıklığını günde 1'e kısıtlar; sık çalıştırma için
//      Pro plan veya harici zamanlayıcı (cron-job.org vb.) kullanın.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { tarihSaatTR } from "@/lib/utils";
import type { Kanal } from "@/types/database";

interface HatirlatmaAdayi {
  id: number;
  hasta_id: number;
  hastalar: { tercih_edilen_kanal: Kanal } | null;
  randevu_slotlari: {
    baslangic_zamani: string;
    poliklinikler: { branslar: { ad: string } | null } | null;
  } | null;
}

export async function GET(istek: Request) {
  // Vercel, CRON_SECRET varsa "Authorization: Bearer ..." başlığıyla çağırır.
  if (process.env.CRON_SECRET) {
    const yetki = istek.headers.get("authorization");
    if (yetki !== `Bearer ${process.env.CRON_SECRET}`) {
      return Response.json({ hata: "Yetkisiz cron isteği" }, { status: 401 });
    }
  }

  const sb = supabaseAdmin();

  // 1. 23-25 saat sonrası penceresindeki aktif randevular
  const simdi = Date.now();
  const pencereBas = new Date(simdi + 23 * 3600000).toISOString();
  const pencereSon = new Date(simdi + 25 * 3600000).toISOString();

  const { data: adaylar, error } = await sb
    .from("randevular")
    .select(
      `id, hasta_id,
       hastalar(tercih_edilen_kanal),
       randevu_slotlari!inner(baslangic_zamani, poliklinikler(branslar(ad)))`,
    )
    .eq("durum", "aktif")
    .gte("randevu_slotlari.baslangic_zamani", pencereBas)
    .lte("randevu_slotlari.baslangic_zamani", pencereSon)
    .order("id")
    .limit(200);
  if (error) {
    return Response.json({ hata: `Tarama başarısız: ${error.message}` }, { status: 500 });
  }
  const secilenler = (adaylar ?? []) as HatirlatmaAdayi[];

  // 2. Daha önce teyit gönderilenler
  const oncekiBildirimler = new Set<number>();
  if (secilenler.length > 0) {
    const { data: eskiBildirimler } = await sb
      .from("bildirimler")
      .select("ilgili_randevu_id")
      .eq("tur", "teyit")
      .in("ilgili_randevu_id", secilenler.map((r) => r.id));
    for (const b of (eskiBildirimler ?? []) as Array<{ ilgili_randevu_id: number | null }>) {
      if (b.ilgili_randevu_id !== null) oncekiBildirimler.add(b.ilgili_randevu_id);
    }
  }

  // 3. Teyit bildirimleri
  let gonderilen = 0;
  let atlanan = 0;
  let hatalar = 0;
  for (const randevu of secilenler) {
    if (oncekiBildirimler.has(randevu.id)) {
      atlanan++;
      continue;
    }
    const slot = randevu.randevu_slotlari;
    const bransAdi = slot?.poliklinikler?.branslar?.ad ?? "poliklinik";
    const mesaj = `Randevunuz: ${tarihSaatTR(slot?.baslangic_zamani ?? "")} — ${bransAdi}. Gelecek misiniz? (Evet / İptal Et)`;
    const { error: eklemeHatasi } = await sb.from("bildirimler").insert({
      hasta_id: randevu.hasta_id,
      kanal: randevu.hastalar?.tercih_edilen_kanal ?? "web",
      tur: "teyit",
      mesaj_metni: mesaj,
      ilgili_randevu_id: randevu.id,
    });
    if (eklemeHatasi) {
      hatalar++;
      continue;
    }
    gonderilen++;
  }

  return Response.json({
    ok: true,
    pencere: { bas: pencereBas, son: pencereSon },
    tarama: { aday: secilenler.length, gonderilen, atlanan, hatalar },
    not: "Yanıtlar POST /api/bildirim/[id]/yanit ucundan işlenir (Evet / İptal).",
  });
}
