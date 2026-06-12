import Link from "next/link";
import { Activity, Database, Search, Tags } from "lucide-react";
import { AppChrome } from "@/components/AppChrome";
import { MarketMoversPanel } from "@/components/MarketMoversPanel";
import { MarketTable } from "@/components/MarketTable";
import { filterMarketAssets, getMarketBrowserData, marketMovers, parseMarketPriceUnit, parseMarketSortKey, sortMarketAssets } from "@/lib/market/browser";
import { localeHref, resolveLocale, uiText } from "@/lib/i18n";

function valueFromParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function marketHref(params: { locale: ReturnType<typeof resolveLocale>; category?: string; q?: string; unit?: string; sort?: string }): string {
  const search = new URLSearchParams();
  if (params.locale === "zh-Hant") {
    search.set("lang", "zh-Hant");
  }
  if (params.category) {
    search.set("category", params.category);
  }
  if (params.q) {
    search.set("q", params.q);
  }
  if (params.unit && params.unit !== "ex") {
    search.set("unit", params.unit);
  }
  if (params.sort && params.sort !== "volume") {
    search.set("sort", params.sort);
  }
  const query = search.toString();
  return `/market${query ? `?${query}` : ""}`;
}

export default async function MarketPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = resolveLocale(params);
  const t = uiText[locale];
  const { state, assets, categories } = await getMarketBrowserData();
  const category = valueFromParam(params.category);
  const query = valueFromParam(params.q);
  const unit = parseMarketPriceUnit(params.unit);
  const sort = parseMarketSortKey(params.sort);
  const matchingAssets = filterMarketAssets(assets, { category, query });
  const movers = marketMovers(matchingAssets, 5);
  const filtered = sortMarketAssets(matchingAssets, sort, unit).slice(0, 160);
  const latest = assets.reduce((max, asset) => Math.max(max, Date.parse(asset.latestCapturedAt)), 0);

  return (
    <AppChrome locale={locale} active="market" league={state.league} updatedAt={latest ? new Date(latest).toISOString() : state.refreshedAt}>
      <header className="workspaceHeader">
        <div>
          <p className="eyebrow">Market browser</p>
          <h1>Market</h1>
        </div>
        <Link className="textLink" href={localeHref("/", locale)}>{t.dashboard}</Link>
      </header>

      <section className="statusStrip">
        <div className="metric">
          <Database aria-hidden />
          <span><strong>{assets.length}</strong><small>tracked assets</small></span>
        </div>
        <div className="metric">
          <Tags aria-hidden />
          <span><strong>{categories.length}</strong><small>categories</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{filtered.length}</strong><small>visible rows</small></span>
        </div>
        <div className="metric">
          <Search aria-hidden />
          <span><strong>{query || "all"}</strong><small>search</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{unit.toUpperCase()}</strong><small>price unit</small></span>
        </div>
        <div className="metric">
          <Activity aria-hidden />
          <span><strong>{sort}</strong><small>sort</small></span>
        </div>
      </section>

      <MarketMoversPanel category={category} locale={locale} movers={movers} unit={unit} />

      <section className="panel">
        <div className="panelHeader marketFilters">
          <form action="/market" className="filterBar">
            {locale === "zh-Hant" ? <input type="hidden" name="lang" value="zh-Hant" /> : null}
            <label>
              Search
              <input name="q" defaultValue={query ?? ""} placeholder="orb, rune, essence" />
            </label>
            <label>
              Category
              <select name="category" defaultValue={category ?? ""}>
                <option value="">All</option>
                {categories.map((item) => (
                  <option key={item.category} value={item.category}>
                    {item.category} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Unit
              <select name="unit" defaultValue={unit}>
                <option value="ex">Exalted</option>
                <option value="div">Divine</option>
                <option value="chaos">Chaos</option>
              </select>
            </label>
            <label>
              Sort
              <select name="sort" defaultValue={sort}>
                <option value="volume">Volume</option>
                <option value="price">Price</option>
                <option value="updated">Updated</option>
                <option value="confidence">Confidence</option>
                <option value="spread">Source spread</option>
                <option value="name">Name</option>
              </select>
            </label>
            <button className="iconButton" type="submit"><Search aria-hidden size={16} />Apply</button>
          </form>
        </div>
        <div className="categoryStrip">
          <Link className={!category ? "active" : ""} href={marketHref({ locale, q: query, unit, sort })}>All</Link>
          {categories.slice(0, 18).map((item) => (
            <Link
              className={category === item.category ? "active" : ""}
              href={marketHref({ locale, category: item.category, q: query, unit, sort })}
              key={item.category}
            >
              {item.category}<small>{item.count}</small>
            </Link>
          ))}
        </div>
        <MarketTable assets={filtered} locale={locale} unit={unit} />
      </section>
    </AppChrome>
  );
}
