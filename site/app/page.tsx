const principles = [
  ["Source-aware", "Every candidate keeps its market source and freshness context."],
  ["Manual only", "The console explains opportunities; it never places trades."],
  ["Dry-run first", "Refresh, scans, migrations, and reports have inspectable safe modes."],
  ["Evidence over hype", "Fees, liquidity, wear, and backtest limits stay visible."],
] as const;

const workflow = [
  ["01", "Ingest", "Normalize public market snapshots and source health."],
  ["02", "Rank", "Score explainable baseline and experimental candidates."],
  ["03", "Validate", "Simulate next-window outcomes without look-ahead ranking."],
  ["04", "Report", "Share the same evidence through web, CLI, JSON, Markdown, and CSV."],
] as const;

const demoRows = [
  ["Currency route A → B", "Cross-market spread", "Review", "Freshness + fees"],
  ["Fragment bundle", "Bulk discount", "Watch", "Depth + fill risk"],
  ["Crafting input basket", "Cost basis", "Avoid", "Wear + liquidity"],
] as const;

export default function Home() {
  return (
    <main className="siteShell">
      <aside className="sideRail">
        <a className="brand" href="#top" aria-label="POT home">
          <span>POT</span>
          <strong>Market Research</strong>
        </a>

        <div className="previewBadge">
          <i aria-hidden="true" />
          Read-only showcase
        </div>

        <nav aria-label="Showcase sections">
          <a href="#overview">Overview</a>
          <a href="#workflow">Workflow</a>
          <a href="#workspace">Workspace</a>
          <a href="#guardrails">Guardrails</a>
        </nav>

        <p className="sideNote">
          No live market calls, account access, database writes, or automated trading.
        </p>
      </aside>

      <div className="workspace" id="top">
        <header className="hero" id="overview">
          <div>
            <p className="eyebrow">Path of Exile 2 · research console</p>
            <h1>Manual arbitrage,<br />explained.</h1>
            <p className="heroCopy">
              POT turns public market snapshots into reviewable strategy candidates,
              surfaces its key assumptions, and keeps the final decision with the player.
            </p>
          </div>

          <div className="heroSignal" aria-label="Preview status">
            <span>SHOWCASE MODE</span>
            <strong>Interface online</strong>
            <small>Live data intentionally disconnected</small>
          </div>
        </header>

        <section className="principleGrid" aria-label="Product principles">
          {principles.map(([title, description]) => (
            <article key={title}>
              <span aria-hidden="true" />
              <h2>{title}</h2>
              <p>{description}</p>
            </article>
          ))}
        </section>

        <section className="panel" id="workflow">
          <div className="sectionHeading">
            <div>
              <p className="eyebrow">One research loop</p>
              <h2>From public data to a decision you can audit</h2>
            </div>
            <span className="sectionTag">LOCAL-FIRST</span>
          </div>

          <ol className="workflow">
            {workflow.map(([number, title, description]) => (
              <li key={number}>
                <span>{number}</span>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="workspaceGrid" id="workspace">
          <article className="panel tablePanel">
            <div className="sectionHeading compact">
              <div>
                <p className="eyebrow">Illustrative snapshot</p>
                <h2>Candidate review</h2>
              </div>
              <span className="sectionTag muted">DEMO DATA</span>
            </div>

            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Research family</th>
                    <th>Signal</th>
                    <th>Primary check</th>
                  </tr>
                </thead>
                <tbody>
                  {demoRows.map(([candidate, family, signal, check]) => (
                    <tr key={candidate}>
                      <td>{candidate}</td>
                      <td>{family}</td>
                      <td><span className={`signal signal${signal}`}>{signal}</span></td>
                      <td>{check}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <aside className="decisionPanel">
            <p className="eyebrow">Decision frame</p>
            <h2>Profit is not a verdict.</h2>
            <p>
              A promising spread still has to survive fees, market depth,
              freshness, fill probability, and an explicit abort condition.
            </p>
            <dl>
              <div><dt>Automation</dt><dd>None</dd></div>
              <div><dt>Execution</dt><dd>Player controlled</dd></div>
              <div><dt>Evidence</dt><dd>Inspectable</dd></div>
            </dl>
          </aside>
        </section>

        <section className="guardrail" id="guardrails">
          <div>
            <p className="eyebrow">Product boundary</p>
            <h2>Research assistance, never a trading bot.</h2>
          </div>
          <p>
            POT does not click, place orders, read game memory, inject code, or
            execute in-game actions. This Sites edition is an intentionally static
            product tour; the full console continues to run in its isolated local environment.
          </p>
        </section>

        <footer>
          <span>POT · PoE2 Manual Arbitrage Console</span>
          <span lang="zh-CN">只读展示 · 不连接生产数据</span>
        </footer>
      </div>
    </main>
  );
}
