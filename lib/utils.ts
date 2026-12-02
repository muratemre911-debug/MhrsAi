/** Tarihi Türkçe yerel biçiminde gösterir: "2 Ara 2026 14:00" */
export function tarihSaatTR(d: string | Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

/** Sayıyı Türkçe yüzde olarak gösterir: 0.305 → "%30,5" */
export function yuzdeTR(o: number, basamak = 1): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "percent",
    minimumFractionDigits: basamak,
    maximumFractionDigits: basamak,
  }).format(o);
}
