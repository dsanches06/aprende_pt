import { PT_PT_LOCALE } from "./constants.js";

/** Normaliza texto para comparações sem diferenças de acentos ou maiúsculas. */
export function normalizeTextForComparison(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase(PT_PT_LOCALE);
}
