import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadNews, MAX_NEWS, mixNews, parseFeed, plainText } from "@/lib/nachrichten";
import type { Headline } from "@/wohnung/vertrag";

/** Gebaut wie die echten Feeds von Tagesschau und WDR am 1. Januar 2027. */
const RSS = `<?xml version='1.0' encoding='UTF-8'?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
  <title>tagesschau.de</title><link>https://www.tagesschau.de/</link><description>Die aktuellen Beiträge</description>
  <item>
    <title>Nach Auslaufen des &quot;Tankrabatts&quot; &#8211; Preise gestiegen </title>
    <link>https://www.tagesschau.de/wirtschaft/benzin-100.html</link>
    <description>Benzin &amp;amp; Diesel sind teurer.</description>
    <pubDate>Fri, 01 Jan 2027 13:24:25 +0100</pubDate>
    <content:encoded><![CDATA[<p><img src="x.jpg"/>Mehr</p>]]></content:encoded>
  </item>
  <item><title>Nur ein Video</title><link>https://www.tagesschau.de/video/1.html</link><description>Nur ein Video</description><pubDate>Fri, 01 Jan 2027 12:00:00 +0100</pubDate></item>
  <item><title>Böse</title><link>javascript:alert(1)</link><description>Text</description><pubDate>Fri, 01 Jan 2027 12:00:00 +0100</pubDate></item>
  <item><title>Ohne Zeit</title><link>https://www.tagesschau.de/2.html</link><description>Text</description></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Rheinland</title><link rel="alternate" href="https://www1.wdr.de/r.html" />
  <entry>
    <title>Verkehr, Kosten, Konzerte</title>
    <link rel="self" href="https://www1.wdr.de/falsch.feed" /><link rel="alternate" href="https://www1.wdr.de/bonn-100.html?a=1&amp;b=2" />
    <updated>2027-01-01T05:01:00Z</updated><published>2027-01-01T08:03:09Z</published>
    <content type="html">Das erwartet Bonn.</content><summary>Das erwartet Bonn.</summary>
  </entry></feed>`;

const NOW = Date.parse("2027-01-01T16:00:00Z");
const story = (source: string, index: number, hours = index): Headline => ({
  id: `${source}${index}`, title: `${source} ${index}`, text: "Text", source, href: `https://example.org/${source}/${index}`, at: new Date(NOW - hours * 3_600_000).toISOString(),
});

describe("parseFeed", () => {
  it("liest RSS und lässt weg, was sich nicht vorlesen lässt", () => {
    expect(parseFeed(RSS, "Tagesschau")).toEqual([
      {
        id: "https://www.tagesschau.de/wirtschaft/benzin-100.html", href: "https://www.tagesschau.de/wirtschaft/benzin-100.html", source: "Tagesschau",
        title: 'Nach Auslaufen des "Tankrabatts" – Preise gestiegen', text: "Benzin & Diesel sind teurer.", at: "2027-01-01T12:24:25.000Z",
      },
    ]);
  });

  it("liest Atom mit der Zeit der Meldung und dem richtigen Verweis", () => {
    expect(parseFeed(ATOM, "WDR")).toEqual([
      { id: "https://www1.wdr.de/bonn-100.html?a=1&b=2", href: "https://www1.wdr.de/bonn-100.html?a=1&b=2", source: "WDR", title: "Verkehr, Kosten, Konzerte", text: "Das erwartet Bonn.", at: "2027-01-01T05:01:00.000Z" },
    ]);
  });

  it("kommt mit Unfug zurecht", () => {
    for (const text of ["", "<html>Wartung</html>", "<item>", "<item><title>", "{}", "<item></item>".repeat(500)]) expect(parseFeed(text, "X")).toEqual([]);
  });
});

it("macht aus Auszeichnung schlichten Text und lässt die Worte, wie sie sind", () => {
  expect(plainText("<![CDATA[<p>Ein <b>Satz</b><script>alert(1)</script> &amp; noch&nbsp;einer.</p>]]>")).toBe("Ein Satz & noch einer.");
  expect(plainText("&lt;img src=x onerror=alert(1)&gt;Bild")).toBe("Bild");
  expect(plainText("5 &lt; 7, K&ouml;ln &#x1F600; &unbekannt; &#0;&#xD800;")).toBe("5 < 7, Köln 😀 &unbekannt;");
  expect(plainText("  viel\n  Luft\u202e ")).toBe("viel Luft");
});

describe("mixNews", () => {
  it("nimmt auf zwei aus der Welt eine von nebenan, das Neueste zuerst", () => {
    const mixed = mixNews([[3, 1, 2, 4].map((n) => story("T", n)), [2, 1].map((n) => story("W", n))], NOW);
    expect(mixed.map(({ id }) => id)).toEqual(["T1", "T2", "W1", "T3", "T4", "W2"]);
  });

  it("bringt höchstens zwölf, nichts doppelt und nichts Altes", () => {
    const many = Array.from({ length: 30 }, (_, index) => story("T", index));
    expect(mixNews([many, []], NOW)).toHaveLength(MAX_NEWS);
    expect(mixNews([many.slice(0, 2), [{ ...story("W", 1), title: "t 1" }]], NOW)).toHaveLength(2);
    expect(mixNews([[story("T", 1, 50)], []], NOW)).toEqual([]);
  });
});

describe("loadNews", () => {
  const answer = vi.fn<(url: string) => Promise<Response>>();
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", answer);
    answer.mockReset().mockImplementation(async (url) => new Response(url.includes("tagesschau") ? RSS : ATOM));
    delete (globalThis as { damonNachrichten?: unknown }).damonNachrichten;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const sources = async () => (await loadNews()).map(({ source }) => source);

  it("holt beide Quellen und hält sie eine Viertelstunde", async () => {
    expect(await Promise.all([sources(), sources()])).toEqual([["Tagesschau", "WDR"], ["Tagesschau", "WDR"]]);
    expect(answer).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOW + 14 * 60_000);
    await loadNews();
    expect(answer).toHaveBeenCalledTimes(2);
    vi.setSystemTime(NOW + 16 * 60_000);
    await loadNews();
    expect(answer).toHaveBeenCalledTimes(4);
  });

  it("zeigt, was da ist, wenn eine Quelle ausfällt, und sonst nichts", async () => {
    answer.mockImplementation(async (url) => (url.includes("wdr") ? new Response(ATOM) : new Response("", { status: 503 })));
    expect(await sources()).toEqual(["WDR"]);
    delete (globalThis as { damonNachrichten?: unknown }).damonNachrichten;
    answer.mockRejectedValue(new Error("kein Netz"));
    expect(await sources()).toEqual([]);
    // Nicht bei jedem Antippen von Neuem.
    expect(await sources()).toEqual([]);
    expect(answer).toHaveBeenCalledTimes(4);
  });

  it("behält die Zeitung von eben, wenn die nächste ausbleibt", async () => {
    await loadNews();
    answer.mockRejectedValue(new Error("kein Netz"));
    vi.setSystemTime(NOW + 60 * 60_000);
    expect(await sources()).toHaveLength(2);
    vi.setSystemTime(NOW + 4 * 60 * 60_000);
    expect(await sources()).toEqual([]);
  });
});
