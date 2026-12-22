import { franc } from "franc"
import { iso6393To1 } from "iso-639-3"

type DetectedLanguages = {
  languages: Array<{ language: string; percentage: number }>
}

type LanguageDetectionApi = {
  i18n?: {
    detectLanguage?: (text: string) => Promise<DetectedLanguages>
  }
}

// ISO 639-3 individual languages whose macrolanguage has an ISO 639-1 code
// used by Amanuensis. These follow SIL's macrolanguage mappings; unrelated
// languages and variants without a supported parent intentionally remain und.
const macrolanguageLocales: Record<string, string> = {
  als: "sq",
  arb: "ar",
  ayr: "ay",
  azj: "az",
  ckb: "ku",
  cmn: "zh",
  ekk: "et",
  fuf: "ff",
  fuv: "ff",
  khk: "mn",
  knc: "kr",
  kng: "kg",
  koi: "kv",
  lvs: "lv",
  min: "ms",
  npi: "ne",
  pbu: "ps",
  pes: "fa",
  plt: "mg",
  prs: "fa",
  qug: "qu",
  quy: "qu",
  quz: "qu",
  src: "sc",
  swh: "sw",
  uzn: "uz",
  ydd: "yi",
  zlm: "ms",
  zyb: "za",
}

/** Convert franc's ISO 639-3 result to the ISO 639-1 codes used by Amanuensis. */
export function localeFromIso3(code: string): string {
  return macrolanguageLocales[code] ?? iso6393To1[code] ?? "und"
}

/**
 * Detect a locale with the native WebExtension API when available.
 *
 * Safari does not implement i18n.detectLanguage. The bundled franc fallback
 * keeps note capture working there. If franc cannot identify the text,
 * including input below its minimum length, the result is "und" and the user
 * can choose a language manually.
 */
export async function detectLocale(
  text: string,
  api: LanguageDetectionApi | null = browser,
): Promise<string> {
  const detect = api?.i18n?.detectLanguage
  if (detect) {
    try {
      const result = await detect.call(api.i18n, text)
      const detected = [...result.languages].sort(
        (a, b) => b.percentage - a.percentage,
      )[0]?.language
      if (detected) return detected
    } catch (error) {
      console.warn("Native language detection failed; using fallback", error)
    }
  }

  return localeFromIso3(franc(text))
}
