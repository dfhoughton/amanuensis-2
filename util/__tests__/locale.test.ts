import { detectLocale, localeFromIso3 } from "../locale"

describe("cross-browser extension utilities", () => {
  it("converts ISO 639-3 codes to Amanuensis locales", () => {
    expect(localeFromIso3("eng")).toBe("en")
    expect(localeFromIso3("fra")).toBe("fr")
    expect(localeFromIso3("cmn")).toBe("zh")
    expect(localeFromIso3("arb")).toBe("ar")
    expect(localeFromIso3("pes")).toBe("fa")
    expect(localeFromIso3("prs")).toBe("fa")
    expect(localeFromIso3("quz")).toBe("qu")
    expect(localeFromIso3("zlm")).toBe("ms")
    expect(localeFromIso3("und")).toBe("und")
    expect(localeFromIso3("not-a-language")).toBe("und")
  })

  it("uses the highest-percentage native detection result", async () => {
    const detectLanguage = jest.fn().mockResolvedValue({
      languages: [
        { language: "fr", percentage: 35 },
        { language: "en", percentage: 65 },
      ],
    })

    await expect(
      detectLocale("text", { i18n: { detectLanguage } }),
    ).resolves.toBe("en")
    expect(detectLanguage).toHaveBeenCalledWith("text")
  })

  it("uses the bundled detector when the native API is unavailable", async () => {
    await expect(
      detectLocale("This is an English sentence.", null),
    ).resolves.toBe("en")
  })

  it("maps franc's Arabic and Persian variants to supported locales", async () => {
    await expect(
      detectLocale("هذا نص عربي واضح وطويل بما يكفي لتحديد اللغة.", null),
    ).resolves.toBe("ar")
    await expect(
      detectLocale("این یک جمله فارسی روشن و به اندازه کافی بلند است.", null),
    ).resolves.toBe("fa")
  })

  it("returns und when franc cannot identify short text", async () => {
    await expect(detectLocale("hi", null)).resolves.toBe("und")
  })
})
