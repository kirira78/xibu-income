# 息簿 · 项目结构
- .github/workflows/update_market.yml 调度和发布
- scripts/ 抓取程序与公开证券池
- public/ Pages 发布目录
- miniprogram/ 原生应用，pages 下 assets、calendar、screen、progress、me 五个入口及 detail 详情，utils 计算与备份，components/spark 走势图
- tests/ 离线回归测试

## wx.setStorageSync
income.v1 单键保存私人账本。金额均为数字，日期 YYYY-MM-DD，税率与目标收益率均使用百分数值。证券键为 market:code，代码始终保留为字符串。
- assets[] 每笔独立 id、kind（0 股票、1 债券、2 存款、3 固定资产、4 股权、5 版税）、name、cost。证券另存 key、shares、buy、account，cost 为原币单价。其他资产存 annual、freq（每年次数）、date（首收日）、model、value（空串代表未填）。非证券以人民币计价。
- expenses[] id、name、amount、monthly
- groups[] name、keys[]，第一项自选。四个指数独立于私人分组。
- tax 按账户及 OTHER 存税率，fx 为手动覆盖值，levels 按证券键存档位数组。
- paid 按资产及事件键保存 {date,amount}，记录收款日期及人民币实收金额。无确认记录的款项保持待收。
quotes.v1 单独缓存同一批次的 market_data.json 与 indices.json，前者含 asof、fx、items，后者含 asof、groups。缓存不进入备份。公开脚本不接触账本。
