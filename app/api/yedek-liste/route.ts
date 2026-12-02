// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 5 — Yedek Liste
// POST /api/yedek-liste   { bransId, hastaneId?, aciliyet?, sikayet? }  [OTURUM]
//   → Giriş yapmış hastayı sıraya yazar (hasta_id oturumdan; mükerrer → 409)
// GET  /api/yedek-liste?bransId=11   [MAKİNE ANAHTARI / PERSONEL]
//   → Branşın aktif sırası (hasta adları içerir → personel/webhook görünümü;
//      Authorization: Bearer CRON_SECRET gerekir)
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum, makineSifresiDogrula } from "@/lib/oturum";

interface KayitGovdesi {
  bransId?: number;
  hastaneId?: number;
  aciliyet?: string;
  sikayet?: string;
}

export async function POST(istek: Request) {
  const { aktifHasta } = await oturum(istek);
  if (!aktifHasta) {
    return Response.json(
      { hata: "Yedek listeye kaydolmak için giriş yapmalısınız (/giris)." },
      { status: 401 },
    );
  }

  let govde: KayitGovdesi;
  try {
    govde = (await istek.json()) as KayitGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const bransId = Number(govde.bransId);
  const hastaneId = Number(govde.hastaneId) || null;
  const aciliyet =
    govde.aciliyet === "yuksek" || govde.aciliyet === "acil" ? govde.aciliyet : "normal";

  if (!Number.isInteger(bransId) || bransId <= 0) {
    return Response.json({ hata: "Geçerli bir bransId gerekli." }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const hastaId = aktifHasta.id;

  // Aynı branşta aktif yedeği var mı?
  const { count: aktifKayit } = await sb
    .from("yedek_liste")
    .select("id", { count: "exact", head: true })
    .eq("hasta_id", hastaId)
    .eq("brans_id", bransId)
    .in("durum", ["bekliyor", "teklif_gonderildi"]);
  if ((aktifKayit ?? 0) > 0) {
    return Response.json(
      { hata: "Bu branş için yedek sırasındasınız; yeni kayıt gerekmez." },
      { status: 409 },
    );
  }

  const { data, error } = await sb
    .from("yedek_liste")
    .insert({
      hasta_id: hastaId,
      brans_id: bransId,
      ...(hastaneId ? { hastane_id: hastaneId } : {}),
      aciliyet,
      ...(govde.sikayet ? { sikayet: govde.sikayet.slice(0, 300) } : {}),
      en_erkene_tarih: new Date().toISOString().slice(0, 10),
      durum: "bekliyor",
    })
    .select("id")
    .limit(1);

  if (error || !data || data.length === 0) {
    const mesaj = error?.message ?? "Yedek kaydı oluşturulamadı.";
    return Response.json(
      { hata: mesaj.includes("foreign key") ? "Branş bulunamadı." : mesaj },
      { status: mesaj.includes("foreign key") ? 404 : 500 },
    );
  }

  return Response.json(
    {
      ok: true,
      id: data[0].id,
      mesaj: "Yedek listeye kaydoldunuz. Boş randevu oluştuğunda aciliyet ve konuma göre sırayla teklif göndereceğiz.",
    },
    { status: 201 },
  );
}

interface ListeSatiri {
  id: number;
  aciliyet: string;
  durum: string;
  sikayet: string | null;
  kayit_zamani: string;
  teklif_bitis_zamani: string | null;
  hastalar: { ad: string; soyad: string; il: string | null; ilce: string | null } | null;
  hastaneler: { ad: string } | null;
}

const ACILYET_SIRASI: Record<string, number> = { acil: 3, yuksek: 2, normal: 1 };

export async function GET(istek: Request) {
  // Personel/webhook görünümü — makine anahtarı zorunlu
  if (!makineSifresiDogrula(istek)) {
    return Response.json({ hata: "Bu görünüm için makine anahtarı gerekir." }, { status: 401 });
  }

  const bransId = Number(new URL(istek.url).searchParams.get("bransId"));
  if (!Number.isInteger(bransId) || bransId <= 0) {
    return Response.json({ hata: "Geçerli bir bransId gerekli." }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb
    .from("yedek_liste")
    .select(
      `id, aciliyet, durum, sikayet, kayit_zamani, teklif_bitis_zamani,
       hastalar(ad, soyad, il, ilce), branslar(ad), hastaneler(ad)`,
    )
    .eq("brans_id", bransId)
    .in("durum", ["bekliyor", "teklif_gonderildi"])
    .limit(100);
  if (error) {
    return Response.json({ hata: "Yedek liste okunamadı." }, { status: 500 });
  }

  const sirali = ((data ?? []) as ListeSatiri[])
    .sort((a, b) => {
      const puanA = ACILYET_SIRASI[a.aciliyet] ?? 1;
      const puanB = ACILYET_SIRASI[b.aciliyet] ?? 1;
      if (puanA !== puanB) return puanB - puanA;
      return a.kayit_zamani.localeCompare(b.kayit_zamani);
    })
    .map((r) => ({
      id: r.id,
      hasta: r.hastalar ? `${r.hastalar.ad} ${r.hastalar.soyad}` : null,
      konum: r.hastalar?.il ?? null,
      aciliyet: r.aciliyet,
      durum: r.durum,
      sikayet: r.sikayet,
      hastaneTercihi: r.hastaneler?.ad ?? "herhangi bir hastane",
      kayit_zamani: r.kayit_zamani,
      teklif_bitis_zamani: r.teklif_bitis_zamani,
    }));

  return Response.json({ bransId, adet: sirali.length, yedekler: sirali });
}
