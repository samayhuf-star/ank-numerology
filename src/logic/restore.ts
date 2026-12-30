// Rebuilds locally-saved report access from what the server's purchase ledger says was bought.
// Local profile ids do not survive a reinstall, so profiles are matched on name + date of birth.
export type RestoredProfile = { fp: string; name: string; day: number; month: number; year: number };
type P = { id: string; name: string; day: number; month: number; year: number };

const norm = (s: string) => String(s || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
const same = (a: P, r: RestoredProfile) => norm(a.name) === norm(r.name) && a.day === r.day && a.month === r.month && a.year === r.year;

/** Marks every restored profile as paid, adding any profile that is missing on this device. Pure and idempotent. */
export function mergeRestored<T extends P>(profiles: T[], paidProfiles: string[], restored: RestoredProfile[]): { profiles: T[]; paidProfiles: string[] } {
  const out = [...profiles];
  const paid = new Set(paidProfiles);
  for (const r of restored) {
    const hit = out.find((p) => same(p, r));
    if (hit) { paid.add(hit.id); continue; }
    const added = { id: `r${r.fp}`, name: r.name, day: r.day, month: r.month, year: r.year } as T;
    out.push(added);
    paid.add(added.id);
  }
  return { profiles: out, paidProfiles: [...paid] };
}

type Access = { profiles: P[]; paidProfiles: string[]; ent: { pro: boolean; reportBuyer: boolean } };
/** Patch for the state as it is now, so profiles or Pro changed while the server was answering are kept. */
export function applyRestored<S extends Access>(cur: S, r: { profiles: RestoredProfile[]; unused: number }) {
  const m = mergeRestored(cur.profiles as S['profiles'][number][], cur.paidProfiles, r.profiles);
  const any = r.profiles.length > 0 || r.unused > 0;
  return { profiles: m.profiles as S['profiles'], paidProfiles: m.paidProfiles, unusedReports: r.unused, ent: any ? { ...cur.ent, reportBuyer: true } : cur.ent };
}
