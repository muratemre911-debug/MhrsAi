// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 5 (CRON) — İptalleri yedeklerle doldur + süresi geçen teklifleri temizle
// Vercel Cron bu ucu çağırır (bkz. vercel.json); Authorization: Bearer CRON_SECRET
//
// Görevler:
//   A) Süresi geçen yedek tekliflerini sıraya geri koy (teklif_bitis_zamani < now)
//   B) Son 10 dakikada iptal edilen randevuların (gelecek) slotlarını doldur:
//      motor (lib/yedek-doldur.ts) adayları sıralar, açık teklif varsa atlar.
//      NOT: iptal anında PATCH /api/randevu/[id] motoru zaten ÇALIŞTIRIR;
//      bu cron, kaçıran olayları yakalayan güvenlik ağıdır.
// ─────────────────────────────────────────────────────────────────────────────

import { yedekDoldur, suresiGecenTeklifleriTemizle } from "@/lib/yedek-doldur";
import { supabaseAdmin } from "@/lib/supabase/admin";

interface IptalSatiri {
  id: number;
  slot_id: number;
  randevu_slotlari: { baslangic_zamani: string } | null;
}

export async function GET(istek: Request) {
  if (process.env.CRON_SECRET) {
    const yetki = istek.headers.get("authorization");
    if (yetki !== `Bearer ${process.env.CRON_SECRET}`) {
      return Response.json({ hata: "Yetkisiz cron isteği" }, { status: 401 });
    }
  }

  const sb = supabaseAdmin();
  const simdiIso = new Date().toISOString();

  // A) Süresi geçen teklifler → sıraya geri
  const temizlenen = await suresiGecenTeklifleriTemizle();

  // B) Son 10 dakikada iptal edilen, slotu gelecekte olan randevular
  const { data: iptaller, error } = await sb
    .from("randevular")
    .select(`id, slot_id, randevu_slotlari!inner(baslangic_zamani)`)
    .eq("durum", "iptal")
    .gte("iptal_zamani", new Date(Date.now() - 10 * 60000).toISOString())
    .gt("randevu_slotlari.baslangic_zamani", simdiIso)
    .limit(50);
  if (error) {
    return Response.json({ hata: `Tarama başarısız: ${error.message}` }, { status: 500 });
  }

  const gecenSlotlar = [...new Set(((iptaller ?? []) as IptalSatiri[]).map((r) => r.slot_id))];
  const sonuclar = [];
  for (const slotId of gecenSlotlar) {
    sonuclar.push(await yedekDoldur(slotId));
  }

  return Response.json({
    ok: true,
    tarama: {
      temizlenenSurestiGecenTeklif: temizlenen,
      yeniIptalSlot: gecenSlotlar.length,
      doldurulan: sonuclar.filter((s) => s.teklifSayisi > 0).length,
      sonuclar,
    },
    not: "Motor, iptal anında PATCH ucundan da tetiklenir; bu koşu güvenlik ağıdır.",
  });
}
