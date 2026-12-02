// ─────────────────────────────────────────────────────────────────────────────
// MODÜL 4 — Bildirim yanıtı ("Evet / İptal Et")
// POST /api/bildirim/[id]/yanit   { yanit: 'EVET' | 'IPTAL' }
//
// TODO:
//   EVET  → randevu.durum='onaylandi', bildirime yanit yaz
//   IPTAL → randevu.durum='iptal' + Modül 5 yedek doldurma motorunu tetikle
// ─────────────────────────────────────────────────────────────────────────────

export async function POST(
  _istek: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return Response.json(
    { hata: "Henüz uygulanmadı", modul: `Bildirim yanıtı (id=${id})` },
    { status: 501 },
  );
}
