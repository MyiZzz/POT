# Data Sources

| source id | URL | data type | access method | documented API | auth required | cadence | implemented | validation status | risk notes |
|---|---|---|---|---|---|---:|---|---|---|
| `poe2scout` | https://api.poe2scout.com/swagger | market prices, leagues, exchange pairs, item metadata | OpenAPI JSON and documented routes | yes | no | 60 min | yes | validated live through `/openapi.json`, `/Leagues`, `/Items/Categories`, `/Currencies/ByCategory`, `/Uniques/ByCategory`, `/SnapshotPairs` | public service can change schema or rate behavior |
| `poe_ninja` | https://poe.ninja/poe2/economy | market reference | candidate public endpoints | no | no | 60 min | yes, degraded-safe | current candidate endpoints returned 400/404 during validation | kept secondary and non-blocking until stable endpoint is confirmed |
| `poe2db` | https://poe2db.tw/us/Reforging_Bench | static recipe reference | static page status check plus local conservative rule generator | no | no | manual | yes | page reachable; no automatic scraping of page structure | generated 3:1 candidates require manual in-game verification |
| `repoe` | https://repoe-fork.github.io/ | static item metadata | future data export adapter | yes | no | manual | no | recorded only | not needed for MVP because POE2 Scout provides target metadata |
| `divine_tendies` | https://divine-tendies.vercel.app/ | product reference | manual reference only | no | no | n/a | no | not fetched by adapters | no confirmed public API |
| `poe2fun` | https://poe2.fun/ | product/reference | manual reference only | no | no | n/a | no | not fetched by adapters | no confirmed public API |
| `ggg_cxapi` | https://www.pathofexile.com/developer/docs/reference | official hourly currency exchange digest | OAuth confidential client with `service:cxapi` | yes | yes | 60 min | no | disabled without credentials | not a current-hour market source and not an MVP blocker |

All adapters send a User-Agent, use retry/backoff through the shared HTTP helper, store raw excerpts, and return degraded health instead of crashing.
