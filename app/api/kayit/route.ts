// ─────────────────────────────────────────────────────────────────────────────
// KAYIT — yeni hasta hesabı (Supabase Auth + profil oluşturma)
// POST /api/kayit   { email, parola, ad, soyad, dogumTarihi, cinsiyet }
//
// Sunucu tarafında çalışır:
//   1. admin.createUser (e-posta doğrulaması otomatik onaylı — demo politikası)
//   2. Sentetik TC/telefon üretir ve hasta profilini auth hesabına bağlar
// Kullanıcı ardından /giris'ten oturum açar.
// ─────────────────────────────────────────────────────────────────────────────

import { supabaseAdmin } from "@/lib/supabase/admin";
import { oturum } from "@/lib/oturum";

interface KayitGovdesi {
  email?: string;
  parola?: string;
  ad?: string;
  soyad?: string;
  dogumTarihi?: string;
  cinsiyet?: string;
}

function gecerliTcUret(tcKullanim: Set<string>): string {
  const rakam = () => Math.floor(Math.random() * 10);
  for (;;) {
    const h = [1 + Math.floor(Math.random() * 9), ...Array.from({ length: 8 }, rakam)];
    const tekToplam = h[0] + h[2] + h[4] + h[6] + h[8];
    const ciftToplam = h[1] + h[3] + h[5] + h[7];
    const d10 = ((tekToplam * 7 - ciftToplam) % 10 + 10) % 10;
    const d11 = (tekToplam + ciftToplam + d10) % 10;
    const tc = [...h, d10, d11].join("");
    if (!tcKullanim.has(tc)) {
      tcKullanim.add(tc);
      return tc;
    }
  }
}

export async function POST(istek: Request) {
  let govde: KayitGovdesi;
  try {
    govde = (await istek.json()) as KayitGovdesi;
  } catch {
    return Response.json({ hata: "Geçersiz JSON gövde" }, { status: 400 });
  }

  const email = (govde.email ?? "").trim().toLowerCase();
  const parola = govde.parola ?? "";
  const ad = (govde.ad ?? "").trim();
  const soyad = (govde.soyad ?? "").trim();
  const dogumTarihi = (govde.dogumTarihi ?? "").trim();
  const cinsiyet = govde.cinsiyet === "K" ? "K" : govde.cinsiyet === "E" ? "E" : null;

  const epostaGeçerli = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!epostaGeçerli || parola.length < 8 || ad.length < 2 || soyad.length < 2 || !cinsiyet || !/^\d{4}-\d{2}-\d{2}$/.test(dogumTarihi)) {
    return Response.json(
      { hata: "Alanlar eksik/geçersiz: e-posta, parola (≥8), ad, soyad, doğum tarihi (YYYY-AA-GG), cinsiyet." },
      { status: 400 },
    );
  }

  const admin = supabaseAdmin();

  // 1. Auth kullanıcısı (e-posta doğrulaması onaylı — demo)
  const { data: yeniKullanici, error: kullaniciHatasi } = await admin.auth.admin.createUser({
    email,
    password: parola,
    email_confirm: true,
  });
  if (kullaniciHatasi || !yeniKullanici.user) {
    const mesaj = kullaniciHatasi?.message ?? "Kullanıcı oluşturulamadı.";
    return Response.json(
      { hata: mesaj.includes("already") ? "Bu e-posta ile bir hesap zaten var." : mesaj },
      { status: mesaj.includes("already") ? 409 : 500 },
    );
  }
  const uid = yeniKullanici.user.id;

  // 2. Hasta profili — sentetik TC/telefon ile
  const tcKullanim = new Set<string>();
  let telefon = "";
  let profilHatasi: string | null = null;
  for (let deneme = 0; deneme < 5; deneme++) {
    telefon = `+905${String(30 + Math.floor(Math.random() * 30)).padStart(2, "0")}${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`;
    const { error: eklemeHatasi } = await admin.from("hastalar").insert({
      tc_kimlik_no: gecerliTcUret(tcKullanim),
      ad,
      soyad,
      dogum_tarihi: dogumTarihi,
      cinsiyet,
      telefon,
      kronik_hastaliklar: [],
      tercih_edilen_kanal: "web",
      auth_user_id: uid,
    });
    if (!eklemeHatasi) {
      profilHatasi = null;
      break;
    }
    profilHatasi = eklemeHatasi.message;
    if (!eklemeHatasi.message.includes("duplicate")) break;
  }

  if (profilHatasi) {
    // Profil oluşturulamadıysa auth kullanıcısını geri al (yetim hesap kalmasın)
    await admin.auth.admin.deleteUser(uid);
    return Response.json({ hata: `Profil oluşturulamadı: ${profilHatasi}` }, { status: 500 });
  }

  return Response.json(
    {
      ok: true,
      mesaj: `Hesabınız oluşturuldu (${ad} ${soyad}). Şimdi giriş yapabilirsiniz.`,
    },
    { status: 201 },
  );
}

// GET /api/kayit — mevcut oturum bilgisi (kayıt formunun yönlendirmesi için)
export async function GET(istek: Request) {
  const { girisYapmis } = await oturum(istek);
  return Response.json({ giris: girisYapmis });
}
