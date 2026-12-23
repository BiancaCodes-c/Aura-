// forget.ts — wipe identity material from an object in place.
// HONEST LIMIT: JS strings are immutable and the GC owns copies. This
// overwrites every reachable slot and deletes keys, the strongest
// in-process wipe available; it is not a guarantee against a memory dump
// taken mid-verification. Real protection is architectural: raw ID is
// never written to disk/DB, vault temp-store drops it at mint (60s ceiling).
export interface ForgetReceipt { fieldsWiped: string[]; wipedAt: string; }
export function forget(target: { [k: string]: unknown }): ForgetReceipt {
  const fieldsWiped: string[] = [];
  for (const key of Object.keys(target)) {
    const v = target[key];
    if (typeof v === "string") target[key] = "0".repeat(v.length);
    else if (v && typeof v === "object") { forget(v as { [k: string]: unknown }); target[key] = undefined; }
    else target[key] = undefined;
    delete target[key];
    fieldsWiped.push(key);
  }
  return { fieldsWiped, wipedAt: new Date().toISOString() };
}
