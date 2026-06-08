/goal

# PoE2 国际服 0.5 套利策略与预测分析工具 — Codex 执行 Goal

## GOAL:
在当前仓库中实现一个 **非自动化交易脚本** 的 PoE2 国际服 0.5（Return of the Ancients / Runes of Aldur）套利策略与预测分析 MVP：

- 每小时从免费、公开、可校验的数据源刷新市场数据。
- 生成可手动执行的套利策略，包括跨币种倒货、3:1 重铸套利、三角/多跳换汇套利。
- 提供价格预测、流动性评估、金币手续费、滑点、数据陈旧度和“磨损”后的净收益估计。
- 同时提供 CLI 和网页端 UI；网页端要能展示实时/小时级数据变化、策略卡片、图表、干跑和回测结果。
- 预留 Vercel 部署路径；如果当前仓库尚未配置 Vercel，至少完成可部署的 Next.js/Web 配置、环境变量说明和部署文档。

衡量目标：完成后，本地运行一条命令即可刷新数据、扫描策略、输出 Top N 策略；打开网页端后能看到最近一次刷新时间、数据源健康状态、策略列表、策略详情、预测评分、净收益/磨损和回测结果。

---

## CONTEXT:

### 仓库、产品区域或 issue:
- 当前仓库：由 Codex 先自行检测。
- 如果是空仓库或没有明显前端/后端结构，默认新建一个 TypeScript-first 项目：
  - Web：Next.js App Router + TypeScript。
  - CLI：Node.js/TypeScript CLI，推荐 `tsx` 或 `node` 编译后运行。
  - 数据层：先实现本地文件/SQLite 适配，另预留 `DATABASE_URL` 以便后续迁移到 Postgres/Neon/Vercel Postgres/其它托管数据库。
  - 数据适配器、算法引擎、回测引擎应放在可被 CLI 和 Web API 共同复用的 `src/lib` 或 `packages/core`。
- 如果当前仓库已有框架，优先沿用现有技术栈，不要无故重构。

### 开始前必须阅读的文件、文档、日志、截图或计划:

Codex 开始前必须先阅读并记录要点：

1. 当前仓库：
   - `README.md`
   - `package.json` / `pnpm-lock.yaml` / `yarn.lock` / `package-lock.json`
   - `src/`、`app/`、`pages/`、`api/`、`server/`、`packages/` 等目录
   - 现有测试配置、lint 配置、CI 配置、Vercel 配置

2. 必读外部参考与数据源，先只读、验证，不要盲目接入：
   - POE2 Scout GitHub：`https://github.com/poe2scout/poe2scout`
     - 重点看：`apps/api`、`apps/workers/price-fetch`、`apps/workers/currency-exchange`、`packages/backend`、公开 API 说明。
     - 公开 API 文档入口：`https://api.poe2scout.com/swagger`
   - POE2 Scout 网站：`https://poe2scout.com/`
   - poe.ninja PoE2 Economy：`https://poe.ninja/poe2/economy`
     - 候选接口需验证，不要假设稳定：
       - `https://poe.ninja/poe2/api/economy/exchange/current/overview`
       - `https://poe.ninja/poe2/api/economy/stash/current/item/overview`
     - 同时查看 poe.ninja Data dumps / FAQ / Discord 说明，确认可用性和限制。
   - PoE2DB / 流放之路2编年史：
     - Economy 页面：`https://poe2db.tw/us/` 下的 Economy 入口。
     - Reforging Bench / 3:1 配方：`https://poe2db.tw/us/Reforging_Bench`
   - RePoE PoE2 数据导出：`https://repoe-fork.github.io/`
     - 重点看 PoE2 data export、`base_items.json`、`mods.json`、`essences.json`、`stat_translations.json`。
   - Divine Tendies：
     - 首页：`https://divine-tendies.vercel.app/`
     - About：`https://divine-tendies.vercel.app/about`
     - Changelog：`https://divine-tendies.vercel.app/changelog`
     - 用作产品功能和算法展示参考；未确认公开 API 或授权时不要作为自动采集主源。
   - Path of Trading：`https://github.com/rzhadev1/PathOfTrading`
     - 只作为套利建模参考，不作为 PoE2 0.5 数据源。
     - 重点参考：order book CSV、`have / want / ratio / stock / gold_cost` 模型、最优换汇/套利路径思想。
   - PoE2 Stats / DillaPoE2Stat：`https://github.com/DoofDilla/dillapoe2stat`
     - 用作 session analytics、收益统计、价格缓存、报告展示参考。
     - 注意其 README 中的 API 可用性警告；不要依赖失效的 inventory API。
   - poe2scout-mcp：`https://github.com/vanzan01/poe2scout-mcp`
     - 用作市场信号、流动性、套利检测和 AI 分析层参考。
   - poe2-mcp-server：`https://github.com/sergeyklay/poe2-mcp-server`
     - 用作公开 API 聚合、poe.ninja / poe2scout / poe2db / RePoE 组合方式参考。
   - GGG 官方开发者文档：
     - Authorization：`https://www.pathofexile.com/developer/docs/authorization`
     - API Reference：`https://www.pathofexile.com/developer/docs/reference`
     - Currency Exchange API 需要 `service:cxapi`，且是 hourly historical digests，不提供当前小时数据；实现为 optional provider，默认关闭，不作为 MVP blocker。
   - PoE2 0.5 官方 patch notes：`https://www.pathofexile.com/forum/view-thread/3932540`
     - 当前 0.5 环境是 Return of the Ancients / Runes of Aldur fresh economy，新增/改变的 Runes、Verisium、Alloys、Remnants、Expedition 等内容会影响策略标的。

### 当前基线或已知失败现象:
- 目前尚无可靠的项目内数据采集、套利扫描、预测、干跑、回测和 UI 输出。
- 官方 Currency Exchange API 可能难以直接获取；不要把官方 API 作为 MVP 的硬依赖。
- 第三方网页可能无正式 API；不能无脑爬取或假设接口稳定。
- PoE2 国际服 0.5 刚进入新经济环境，历史价格、旧赛季套利标的和 PoE1 假设都可能失效。
- 价格数据多为小时级或准实时，不是当前盘口；策略必须显示数据时间戳和陈旧风险。

### 项目约定:
- 所有策略均为“手动执行建议”，不执行游戏内输入、自动挂单、自动点击、自动交易。
- 数据源必须通过 `SourceAdapter` 抽象层接入，每个数据源必须有健康检查、刷新时间、错误记录和可追溯原始响应样本。
- 算法必须可被 CLI、Web API、测试、回测共同调用，不要把核心逻辑写死在页面组件里。
- 所有预测结果必须显示置信度和风险原因，不要输出“必赚”“稳赚”等表述。
- 所有金额统一可折算为 Exalted、Divine、Chaos；内部建议使用 `price_ex` 作为主归一化单位，保留源数据原始单位。

---

## CONSTRAINTS:

### 不要修改:
- 不要改动与本任务无关的现有功能、认证逻辑、部署配置和业务模块。
- 不要删除现有测试、lint、CI、README、license 或环境变量模板。
- 不要修改用户的 GitHub/Vercel 集成配置，除非是新增必要的部署文档或可选配置文件。
- 不要提交任何真实账号 Cookie、POESESSID、OAuth token、API secret 或本地私有数据。

### 必须保留:
- 手动执行边界：工具只能分析、展示、导出策略，不得自动交易。
- 数据源可追溯性：每条策略必须能追溯到参与计算的数据源、数据时间戳、价格字段和转换过程。
- 数据源降级能力：某个数据源失败时，系统应显示 degraded 状态，不应崩溃。
- CLI 和 Web 共用同一算法核心。
- Vercel 部署兼容性：Web 端必须可被 Vercel 构建；如果使用本地 SQLite 或文件缓存，必须说明 Vercel 环境需要替换为外部数据库或 KV。

### 安全、数据、测试或产品约束:
- 不得实现或暗示以下能力：
  - 自动点击、自动挂单、自动撤单、自动交易。
  - 读取游戏内存、修改客户端、注入 DLL、模拟封包。
  - 绕过 API rate limit、大规模未授权 scraping。
  - RMT、现金交易、代刷、代练、账号共享。
- 对所有第三方接口实现：
  - 显式 User-Agent。
  - 本地缓存。
  - 指数退避 retry。
  - 速率限制。
  - 失败回退。
  - 数据源健康状态展示。
- 如果某个数据源没有明确公开 API 或稳定接口：
  - 默认只作为人工参考/benchmark。
  - 只有在确认允许程序化访问后，才实现 adapter。
- 所有交易策略输出必须包含：
  - 毛收益。
  - 金币手续费估算。
  - 滑点/价差磨损。
  - 数据陈旧磨损。
  - 来源不一致磨损。
  - 净收益。
  - 风险等级。
  - 最大建议规模。
  - 手动确认步骤。

### 范围边界和非目标:
- 本任务不是做完整自动交易机器人。
- 本任务不是做装备稀有词缀估价器；MVP 聚焦可堆叠通货、Rune、Essence、Emotion、Waystone、Catalyst、Fragment 等高流动性/可批量交易标的。
- 本任务不要求官方 GGG `service:cxapi` 申请成功；只需要预留 optional provider。
- 本任务不要求移动端 App；网页端响应式即可。
- 本任务不要求商业化、用户系统、付款系统。

---

## DONE WHEN:

1. 数据源层完成：
   - 至少实现并验证 2 个公开可用数据源 adapter：优先 POE2 Scout API 和 poe.ninja PoE2 Economy。
   - 实现 PoE2DB/RePoE 静态规则 adapter，用于 3:1 recipe 和物品静态映射。
   - Divine Tendies、poe2fun、GGG CX API 作为 optional/reference source 记录在 source registry 中；未确认 API 权限时不做自动采集。
   - 每次刷新会写入 `price_snapshots`、`source_health`、`raw_samples` 或等价结构。

2. 套利策略完成：
   - 实现 cross-currency flip scanner。
   - 实现 3:1 recipe arbitrage scanner。
   - 实现 triangular / multi-hop currency conversion scanner，参考 Path of Trading 的 order book graph 思路。
   - 每条策略输出手续费、金币磨损、滑点磨损、陈旧度磨损、净 ROI、最大建议规模、风险等级、手动执行 playbook。

3. 预测功能完成：
   - 实现 baseline 预测模型，不要求复杂机器学习：至少包含 EWMA/EMA、momentum、volatility、spread persistence、source disagreement、liquidity score。
   - 每条策略输出 `prediction_score`、`fill_probability_estimate`、`expected_net_roi_next_1h`、`risk_reasons`。
   - 预测结果必须可解释，不允许只输出黑盒数字。

4. CLI 完成：
   - 提供可运行命令，名称可按项目实际情况调整，但功能必须覆盖：
     - `sources validate`
     - `data refresh`
     - `scan --dry-run`
     - `backtest`
     - `report`
   - CLI 能输出 Markdown、JSON、CSV 至少一种机器可读格式和一种人类可读格式。

5. 网页端完成：
   - 提供 Dashboard 页面：显示 source health、last refresh、league、Top strategies、风险过滤器。
   - 提供 Strategy Detail 页面或展开面板：显示计算过程、价格来源、手续费/磨损分解、手动执行步骤、预测解释。
   - 提供 Backtest 页面或区块：显示收益率、胜率、最大回撤、资金占用、金币消耗、按策略类型分组结果。
   - UI 至少支持手动刷新按钮；如项目支持后端 cron，则新增每小时刷新 job/API。

6. 干跑与回测完成：
   - `dry-run` 不产生任何真实交易行为，只根据最新快照生成策略，并标记下一小时可验证项。
   - `backtest` 能在历史快照上模拟策略，输出净收益率、胜率、最大回撤、手续费消耗、失败原因分布。
   - 至少提供 fixture 数据，使没有外网或数据源失败时也能运行单元测试。

7. 部署准备完成：
   - Vercel 可构建。
   - 提供 `README` 或 `docs/deployment.md`，说明环境变量、数据刷新方式、Vercel Cron 配置、数据库/缓存选择。
   - 如果需要外部 DB/KV，说明本地 fallback 和生产推荐配置。

---

## VERIFY:

### 运行:
Codex 必须根据实际包管理器调整命令。若项目未使用这些命令，应在输出中说明等价命令。

```bash
# 安装
npm install

# 类型检查
npm run typecheck

# lint
npm run lint

# 单元测试
npm test

# 构建网页端
npm run build

# 数据源校验
npm run cli -- sources validate

# 手动刷新一次数据
npm run cli -- data refresh --league "Runes of Aldur" --realm poe2

# 干跑策略扫描
npm run cli -- scan --dry-run --league "Runes of Aldur" --top 20 --format markdown

# 回测
npm run cli -- backtest --from <YYYY-MM-DD> --to <YYYY-MM-DD> --league "Runes of Aldur" --capital-ex 1000 --format markdown

# 本地网页端
npm run dev
```

### 检查:
- 检查 `sources validate` 是否列出每个 source 的：
  - `status`
  - `last_checked_at`
  - `freshness`
  - `rate_limit_policy`
  - `sample_item_count`
  - `error_message`
- 检查 `data refresh` 是否写入至少一个可查询快照，并记录原始响应样本摘要。
- 检查 `scan --dry-run` 是否输出至少 3 类策略中的可用结果；若数据不足，必须输出明确原因。
- 检查 `backtest` 是否能在 fixture 或真实历史快照上运行并产生报告。
- 检查网页端是否展示：
  - 数据源状态。
  - 最近刷新时间。
  - 策略表。
  - 策略详情。
  - 手续费/磨损分解。
  - 预测解释。
  - 回测结果。
- 检查所有策略是否都有“用户手动确认”提示，且无自动交易行为。

### 截取或记录:
- 记录 CLI 输出样例：
  - `sources validate`
  - `scan --dry-run --top 20`
  - `backtest` summary
- 记录网页端截图或文字描述：
  - Dashboard
  - Strategy detail
  - Backtest panel
  - Source health panel
- 记录 Vercel build 是否通过；如果没有实际部署权限或环境变量，记录具体阻塞。

### 如果无法验证，停下来说明具体阻塞:
- 外部数据源不可访问。
- API 返回结构变化。
- 数据源服务条款不允许程序化访问。
- 缺少数据库/缓存环境变量。
- Vercel 构建缺少必要 secret。
- 当前仓库技术栈与建议架构冲突。

---

## OUTPUT:

Codex 完成后必须输出：

### 修改的文件:
- 列出新增/修改文件路径。
- 按模块分组：data sources、algorithms、CLI、web UI、tests、docs、deployment。

### 关键决策:
- 最终选用的数据源和拒绝/暂缓的数据源。
- 数据刷新频率和缓存策略。
- 持久化方案：local file / SQLite / Postgres / KV。
- CLI 命令设计。
- Web UI 信息架构。
- 预测模型选择。
- 手续费/磨损计算方式。

### 验证结果:
- `typecheck` 结果。
- `lint` 结果。
- `test` 结果。
- `build` 结果。
- `sources validate` 结果。
- `dry-run` 样例结果。
- `backtest` 汇总结果。

### 剩余风险:
- 数据源稳定性。
- 第三方接口权限和 rate limit。
- 价格数据滞后。
- 官方 0.5 patch 后经济变化。
- 金币手续费公式是否需要人工校准。
- 回测成交假设是否过于乐观。

### 后续事项:
- 申请 GGG `service:cxapi` confidential client，作为官方小时级数据源。
- 增加更多数据源 adapter，但必须先验证可用性和许可边界。
- 加入用户自定义 watchlist。
- 加入 Discord/Telegram 推送。
- 增加更精确的 fill model。
- 增加历史数据下载/导入。
- Vercel 上线并设置 Cron 每小时刷新。

---

## STOP RULES:

立即停止并说明阻塞，不要继续猜测或硬编码，若出现以下任一情况：

1. 需要用户的真实 POESESSID、账号 Cookie、OAuth secret 或其它私密凭据。
2. 任何实现会变成自动交易、自动点击、自动挂单、客户端注入或读取游戏内存。
3. 数据源明确禁止程序化访问，而当前实现需要访问该源。
4. 关键数据源全部失败，且没有 fixture 可完成测试。
5. 发现当前联赛名称、realm、数据字段与假设不一致，且无法通过公开来源确认。
6. Vercel 部署需要未提供的数据库或 secret，且没有本地 fallback。
7. 回测结果无法解释或明显依赖未来数据泄漏。
8. 算法输出“高收益”但没有足够成交量、时间戳、手续费或来源校验支撑。

---

# Implementation Notes for Codex

## 1. Recommended architecture

```text
src/
  lib/
    sources/
      SourceAdapter.ts
      poe2scout.ts
      poeNinja.ts
      poe2db.ts
      repoe.ts
      gggCxOptional.ts
      sourceRegistry.ts
    market/
      normalize.ts
      currencyUnits.ts
      liquidity.ts
      fees.ts
      wear.ts
      snapshots.ts
    strategies/
      crossCurrencyFlip.ts
      recipe3to1.ts
      triangularArbitrage.ts
      multiHopSolver.ts
      ranking.ts
    prediction/
      features.ts
      ewma.ts
      momentum.ts
      volatility.ts
      score.ts
    simulation/
      dryRun.ts
      backtest.ts
      fillModel.ts
    reports/
      markdown.ts
      json.ts
      csv.ts
    storage/
      index.ts
      fileStore.ts
      sqliteStore.ts
      postgresStore.ts
  cli/
    index.ts
  app/
    page.tsx
    strategies/[id]/page.tsx
    backtest/page.tsx
    api/
      refresh/route.ts
      strategies/route.ts
      backtest/route.ts
      sources/route.ts
      cron/refresh/route.ts
  components/
    SourceHealthPanel.tsx
    StrategyTable.tsx
    StrategyCard.tsx
    StrategyDetail.tsx
    FeeWearBreakdown.tsx
    PriceChart.tsx
    BacktestSummary.tsx
  tests/
    fixtures/
    unit/
    integration/
```

If the repository already uses another structure, adapt this while preserving the same boundaries.

## 2. Data source policy

Create a typed source registry:

```ts
type DataSourceKind = "market" | "recipe" | "static" | "reference" | "optional-official";

type SourceReliability = "primary" | "secondary" | "reference-only" | "disabled";

type SourceRegistryEntry = {
  id: string;
  name: string;
  kind: DataSourceKind;
  reliability: SourceReliability;
  baseUrl: string;
  hasDocumentedApi: boolean;
  allowedForAutomatedFetch: boolean | "unknown";
  refreshCadenceMinutes: number | null;
  requiresAuth: boolean;
  notes: string;
};
```

Recommended initial source registry:

| id | role | use | status |
|---|---|---|---|
| `poe2scout` | primary | prices, history, categories, API-first market data | implement |
| `poe_ninja` | secondary | normalized prices, cross-source validation, category overview | implement if endpoint validates |
| `poe2db` | static/rules | Reforging Bench recipes, 0.5 static item data | implement static parser/cache |
| `repoe` | static/rules | datamined JSON for item/mod/base metadata | implement if needed |
| `divine_tendies` | reference | product/strategy display reference | do not scrape by default |
| `poe2fun` | reference/secondary | buy/sell/supply/demand UI reference | only implement if allowed and stable |
| `ggg_cxapi` | optional-official | hourly historical currency exchange digests | disabled unless credentials provided |

## 3. Market normalization model

Use internal normalized records similar to:

```ts
type MarketSnapshot = {
  source: string;
  league: string;
  realm: "poe2";
  capturedAt: string;
  assetId: string;
  assetName: string;
  category: string;
  priceEx?: number;
  priceDiv?: number;
  priceChaos?: number;
  buyPrice?: number;
  sellPrice?: number;
  buyCurrency?: string;
  sellCurrency?: string;
  volume1h?: number;
  volume24h?: number;
  supply?: number;
  demand?: number;
  confidence?: number;
  raw?: unknown;
};
```

Keep raw responses or raw response excerpts for reproducibility. Do not discard source-specific fields prematurely.

## 4. Strategy output schema

```ts
type Strategy = {
  id: string;
  type: "cross_currency_flip" | "recipe_3_to_1" | "triangular" | "multi_hop";
  league: string;
  generatedAt: string;
  freshnessMinutes: number;
  steps: StrategyStep[];
  capitalRequiredEx: number;
  grossProfitEx: number;
  grossRoi: number;
  goldCost: number;
  goldCostExEquivalent: number;
  slippageWearEx: number;
  staleDataWearEx: number;
  sourceDisagreementWearEx: number;
  volatilityWearEx: number;
  netProfitEx: number;
  netRoi: number;
  maxRecommendedSizeEx: number;
  liquidityScore: number;
  predictionScore: number;
  fillProbabilityEstimate: number;
  riskLevel: "low" | "medium" | "high";
  riskReasons: string[];
  sourceRefs: SourceRef[];
  manualExecution: string[];
};
```

## 5. Fee and wear model

Implement a conservative model. If exact gold fees cannot be derived from public data, make them configurable and visible.

```text
gross_profit_ex = expected_sell_value_ex - expected_buy_cost_ex

gold_cost_ex_equivalent = gold_cost * user_config.gold_to_ex_rate

slippage_wear_ex = expected_trade_value_ex * slippage_bps / 10_000

stale_data_wear_ex = expected_trade_value_ex * stale_penalty_bps / 10_000
where stale_penalty_bps increases after 60 minutes freshness.

source_disagreement_wear_ex = expected_trade_value_ex * source_disagreement_penalty_bps / 10_000
where penalty rises when POE2 Scout and poe.ninja disagree beyond configured threshold.

volatility_wear_ex = expected_trade_value_ex * volatility_24h_bps / 10_000 * risk_multiplier

net_profit_ex = gross_profit_ex
              - gold_cost_ex_equivalent
              - slippage_wear_ex
              - stale_data_wear_ex
              - source_disagreement_wear_ex
              - volatility_wear_ex

net_roi = net_profit_ex / capital_required_ex
```

Expose every component in CLI and UI. Do not hide fees inside one number.

## 6. Strategy algorithms

### 6.1 Cross-currency flip

Detect cases where the same asset is cheaper in one settlement currency and more expensive in another after normalization.

Minimum filters:
- net ROI > configurable threshold, default 5%.
- liquidity score >= configurable threshold.
- freshness <= 90 minutes.
- source disagreement <= configurable threshold.
- recommended size <= 10–20% of observed recent volume.

### 6.2 3:1 recipe arbitrage

Use PoE2DB/RePoE static recipes, especially Runes, Essences, Liquid Emotions, Waystones and other current 0.5-relevant categories.

Formula:

```text
input_cost_ex = 3 * input_buy_price_ex
output_value_ex = output_sell_price_ex
net_profit_ex = output_value_ex - input_cost_ex - wear
```

Reject if input or output volume is low, output has only one anomalous price, or source data is stale.

### 6.3 Triangular / multi-hop arbitrage

Build a graph:

```text
node = currency or asset
edge = trade direction
weight = -log(rate_after_fee_and_wear)
capacity = observed stock/volume proxy
```

Start with 2-hop and 3-hop enumeration before adding generic negative-cycle detection. Reference Path of Trading for order book modeling, but adapt to PoE2 0.5 data and public source limitations.

### 6.4 Prediction scoring

Do not overfit. MVP prediction should be a transparent scoring model:

```text
prediction_score = weighted_sum(
  spread_persistence,
  liquidity_score,
  source_agreement,
  positive_momentum_1h_4h,
  low_volatility,
  freshness,
  historical_fill_proxy
)
```

Required features:
- price change 1h / 4h / 24h
- volume 1h / 24h
- spread now vs spread moving average
- spread persistence count
- volatility 24h
- source disagreement
- data freshness
- league age and 0.5 patch flag, if available

## 7. Dry-run design

Dry-run should simulate strategy generation and expected execution without any trade automation.

Outputs:
- Generated strategy list.
- Assumed buy/sell prices.
- Assumed max size.
- Fee/wear breakdown.
- Manual execution checklist.
- Next snapshot validation target.

A dry-run strategy is valid only if it can explain:
- why the opportunity exists,
- why it might be fillable,
- how much can be safely attempted,
- when it should be discarded.

## 8. Backtest design

Backtest should use locally stored historical snapshots or fixtures.

Minimum metrics:
- total gross ROI
- total net ROI
- win rate
- average net ROI
- median net ROI
- max drawdown
- capital utilization
- gold consumed
- strategies generated
- strategies rejected by filter
- false-positive rate proxy
- performance by strategy type

Avoid look-ahead bias:
- A strategy generated at hour T may only use data available at or before T.
- Validation/fill simulation may use T+1 or later.
- Do not use future prices to rank strategies at T.

## 9. CLI requirements

Example interface; adapt names if needed:

```bash
poe2arb sources validate
poe2arb data refresh --league "Runes of Aldur" --realm poe2
poe2arb scan --dry-run --league "Runes of Aldur" --top 20 --min-roi 0.05
poe2arb backtest --from 2026-06-01 --to 2026-06-07 --capital-ex 1000
poe2arb report --latest --format markdown
```

If using npm scripts:

```bash
npm run cli -- sources validate
npm run cli -- data refresh --league "Runes of Aldur"
npm run cli -- scan --dry-run --top 20
npm run cli -- backtest --from 2026-06-01 --to 2026-06-07
```

## 10. Web UI requirements

### Dashboard
- Header:
  - League: Runes of Aldur / 0.5.
  - Realm: poe2 international server.
  - Last refresh timestamp.
  - Next scheduled refresh.
  - Source health status.
- Main table:
  - Strategy type.
  - Asset / route.
  - Gross ROI.
  - Net ROI.
  - Gold cost.
  - Wear total.
  - Liquidity score.
  - Prediction score.
  - Risk level.
  - Freshness.
- Filters:
  - strategy type
  - category
  - minimum net ROI
  - minimum liquidity
  - maximum risk
  - data source
  - hide stale data

### Strategy detail
- Route/playbook steps.
- Price source table.
- Fee/wear waterfall.
- Prediction explanation.
- Liquidity/volume analysis.
- Manual in-game verification checklist.
- Reject conditions.

### Backtest page/panel
- Equity curve.
- Strategy type breakdown.
- Net ROI distribution.
- Drawdown.
- Gold consumed.
- Failure reasons.

### Source health page/panel
- Source name.
- Status.
- Last success.
- Last failure.
- Freshness.
- Sample record count.
- Rate-limit state.
- Notes about allowed/unknown automated access.

## 11. Vercel deployment notes

Implement or document:
- `vercel.json` only if needed.
- Environment variables:
  - `DATABASE_URL` optional.
  - `POE2ARB_STORAGE=sqlite|file|postgres` or equivalent.
  - `POE2ARB_REFRESH_SECRET` for cron endpoint protection.
  - `POE2ARB_USER_AGENT` required for sustained public API calls.
- Vercel Cron endpoint:
  - `GET /api/cron/refresh`
  - validate secret header/query.
  - refresh market snapshots.
  - do not execute strategies or trades.
- If DB is not available in Vercel:
  - Web should still render fixture/demo data.
  - README must clearly say production refresh needs external persistent storage.

## 12. Documentation requirements

Create or update:
- `README.md`
- `docs/data-sources.md`
- `docs/architecture.md`
- `docs/algorithms.md`
- `docs/backtesting.md`
- `docs/deployment.md`

`docs/data-sources.md` must include a table with:
- source id
- URL
- data type
- access method
- documented API yes/no
- auth required yes/no
- refresh cadence
- implemented yes/no
- validation status
- risk notes

## 13. Acceptance examples

A sample dry-run strategy should look like:

```text
Strategy: 3:1 Recipe Arbitrage
Asset: Lesser Storm Rune x3 -> Storm Rune x1
League: Runes of Aldur
Data as of: 2026-06-07T10:00:00Z

Buy input: 3 x Lesser Storm Rune @ 0.42 Ex each = 1.26 Ex
Sell output: 1 x Storm Rune @ 1.60 Ex
Gross profit: 0.34 Ex
Gold cost: 4200 gold = 0.03 Ex equivalent
Slippage wear: 0.05 Ex
Freshness wear: 0.02 Ex
Source disagreement wear: 0.01 Ex
Net profit: 0.23 Ex
Net ROI: 18.25%
Risk: Medium
Prediction score: 71/100
Max recommended size: 8 crafts
Manual checklist:
1. Verify current input buy price in Currency Exchange.
2. Verify output sell price in Currency Exchange.
3. Test one craft before scaling.
4. Abort if spread falls below 8% net ROI.
```

Numbers above are example placeholders; real output must use live/fixture data.

---

# Final reminders for Codex

- Treat Path of Trading as an algorithm reference, not a current PoE2 0.5 data project.
- Treat Divine Tendies as product/strategy-display reference, not a default data source.
- Treat POE2 Scout and poe.ninja as primary/secondary public market data candidates, but still validate current endpoints and rate behavior.
- Treat PoE2DB/RePoE as static rule/data sources.
- Build a useful MVP before adding more sources.
- Always show timestamp, source, fee, wear, and risk.
- Never automate in-game actions.
