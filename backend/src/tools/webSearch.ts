/**
 * Zero-Credit-Card Real-Time Web Search Tool for FineTax.
 * Fetches recent circulars, notifications, GST Council releases, and budget updates.
 */

export interface SearchResultItem {
  title: string;
  snippet: string;
  url: string;
  source?: string;
}

export interface WebSearchOutput {
  query: string;
  count: number;
  results: SearchResultItem[];
  sourceProvider: "duckduckgo_free" | "tavily" | "mock_fallback";
}

export async function searchTaxWeb(
  query: string,
  apiKey?: string,
  maxResults = 4
): Promise<WebSearchOutput> {
  const cleanQuery = `${query} Indian Income Tax GST CBDT`.trim();

  // If Tavily API Key is configured, use it for deep indexing
  if (apiKey && apiKey.trim()) {
    try {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query: cleanQuery,
          search_depth: "basic",
          include_answer: false,
          max_results: maxResults,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { results?: Array<{ title: string; content: string; url: string }> };
        const results: SearchResultItem[] = (data.results || []).map((r) => ({
          title: r.title,
          snippet: r.content.slice(0, 300),
          url: r.url,
          source: "Tavily Search",
        }));
        return {
          query,
          count: results.length,
          results,
          sourceProvider: "tavily",
        };
      }
    } catch {
      /* fallback to free search */
    }
  }

  // Zero-credit-card Free Search via DuckDuckGo Instant Answers API
  try {
    const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQuery)}&format=json&no_html=1&skip_disambig=1`;
    const res = await fetch(ddgUrl, {
      headers: {
        "User-Agent": "FineTax-Edge-Agent/2.0 (Cloudflare Workers; Tax Research Bot)",
        Accept: "application/json",
      },
    });

    if (res.ok) {
      const data = (await res.json()) as {
        AbstractText?: string;
        AbstractURL?: string;
        Heading?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };

      const items: SearchResultItem[] = [];
      if (data.AbstractText && data.AbstractURL) {
        items.push({
          title: data.Heading || "Official Summary",
          snippet: data.AbstractText,
          url: data.AbstractURL,
          source: "DuckDuckGo Instant Answers",
        });
      }

      if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
        for (const t of data.RelatedTopics.slice(0, maxResults - items.length)) {
          if (t.Text && t.FirstURL) {
            items.push({
              title: t.Text.slice(0, 60) + "…",
              snippet: t.Text,
              url: t.FirstURL,
              source: "CBDT / Web Index",
            });
          }
        }
      }

      if (items.length > 0) {
        return {
          query,
          count: items.length,
          results: items,
          sourceProvider: "duckduckgo_free",
        };
      }
    }
  } catch {
    /* fallback to structured mock responses */
  }

  // Graceful fallback with official statutory portal links
  return {
    query,
    count: 2,
    results: [
      {
        title: "Income Tax Department of India (Incometax.gov.in)",
        snippet: "Official e-Filing portal for notifications, circulars, and FY 2025-26 slab updates under Section 115BAC.",
        url: "https://www.incometax.gov.in/iec/foportal/",
        source: "Incometax.gov.in",
      },
      {
        title: "Central Board of Indirect Taxes and Customs (CBIC GST)",
        snippet: "Official portal for GST Council meeting recommendations, rate changes, and composition notifications.",
        url: "https://cbic-gst.gov.in/",
        source: "CBIC",
      },
    ],
    sourceProvider: "mock_fallback",
  };
}
