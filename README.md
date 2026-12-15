# 息簿 · 微信原生小程序 v0.2

[原版 v0.1](https://github.com/kirira78/xibu-income/releases/tag/v0.1) · [线上行情](https://kirira78.github.io/xibu-income/market_data.json) · [更新说明](CHANGELOG.md)

## 1 目录和本地账本

[项目结构与 Schema](SCHEMA.md) 说明每个目录、存储键和字段。可直接用微信开发者工具导入本目录，内置真实抓取快照，无需 Node 依赖、云开发或服务器。未配置地址时仅使用内置快照。

资产、支出、账户、分组、已确认金额和设置仅存微信本地。行情更新只请求两个公共文件。不要把真实持仓 CSV、私人账本、密钥上传到仓库。备份是明文，发给自己后请妥善保管。

## 2 定时抓取

[工作流](.github/workflows/update_market.yml) 每天 UTC 22:37（北京时间次日 06:37，美股常规收盘后）运行。公开仓库使用 GitHub 托管标准 Linux runner。仅 public/ 会发布。行情、财报和指数各自可能滞后，asof 是抓取批次时间，标的 date 和汇率 date 是行情日期，节假日沿用最近交易日。汇率为运行时最新日线报价，非央行定盘价。

本地复现（在项目根目录执行，Python 3.9+）

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
.venv/bin/python scripts/update.py
.venv/bin/python scripts/snapshot.py
python3 tests/check.py
node --test tests/*.js
```

- [update.py](scripts/update.py) 获取中证成分表、天天基金持仓和净值、Yahoo Finance 日线及汇率。[enrich.py](scripts/enrich.py) 补充腾讯估值、东方财富年报和公告、Nasdaq 派息。不同接口并非同步，遇到限流、接口变化或停牌请看 Actions 日志。有效新价格少于证券池的 65%、所有指数均缺失或汇率不可用时不发布。单项失败可能回退至历史行情并显示旧行情，部分指标缺失显示横线。
- [market_data.json](public/market_data.json) 含 items 和 fx。[indices.json](public/indices.json) 含各指数名称、来源、日期、证券代码映射。前端只接受同批次文件。snapshot.py 将两者合并成供小程序首次启动使用的 JS，后续每日更新不必重新上传小程序。
- 证券池为三个中证指数 000922、H30269、930914，标普中国 A 股大盘红利低波 50 代理名单及 [universe.json](scripts/universe.json) 的并集。标普官方全表暂不可用，默认使用跟踪基金 515450 最近完整披露的前 50 只，可能与当前成分不同。可在仓库变量 SP50_URL 设置有权使用且可公开发布的真实成分 JSON 地址，格式为 {"date":"2026-12-01","names":{"A:600036":"招商银行"}}，需恰好 50 个证券键。配置后优先读取该表。
- 搜索仅覆盖已下载证券池。扩充时在 universe.json 添加类似 "A:600000":"浦发银行" 的键值并重新运行。A 与 ETF 使用六位代码，HK 五位，US 大写，FUND 六位场外基金代码。沪深上市基金按 ETF，海外 ETF 按交易市场。离开指数后仍需跟踪的标的应加入固定池。公开池不含账户和数量，但代码列表本身公开。
- ROE 优先年报数据。PE 优先腾讯，PB 使用行情或股东权益和股数结合汇率推算。利润图按可获得的最近最多五个年报归母利润绘制，不补零。ETF 与基金缺少公司财报时不生成虚构利润。实际行情、派息、复权与税额请核对券商记录。免费接口不保证可用性或再发布权，上线前请核对数据源许可。

## 3 使用小程序

- [资产](miniprogram/pages/assets/index.js) 首屏为六类总估值、本年税后预计收入、总分红率。零估值显示 0.00%。股票按最新价折人民币，固定资产按现价值、缺省取成本，其他按本金或成本。无行情的持仓保留并提示。点 ＋ 录入，展开分类查看和删除各笔资产。在持仓下点「加减仓 / 记录」，按日期录入数量变化，清仓后历史实收保留。
- [日历](miniprogram/pages/calendar/index.js) 按除息日判断买入资格，派息日决定收入年份。日历显示本年、上年未结款及历史实收，除息行不重复计钱。未公告时用去年同期推算，公告优先按期次逐笔替换，缺少期次时按前后 45 天最近日期匹配。未知派息日暂用除息日并标待定。无历史分红不推算。非证券从首收日起等额分期，月末日期自动夹到当月最后一天。点击确认收款可录入实际人民币金额，未确认不自动算入已收。实收金额不随汇率或税率修改，累计仅统计已确认记录。
- [选股](miniprogram/pages/screen/index.js) 搜索后点标的管理分组、设置目标股息率。[击球点](miniprogram/pages/detail/index.js) 用过去 12 个月每股税前分红除以目标股息率，按交易原币展示。点击 ＋ 创建分组。
- [进度条](miniprogram/pages/progress/index.js) 按录入顺序分配年度收入，进度数字可超过 100%。[我的](miniprogram/pages/me/index.js) 设置百分数税率、手动汇率和备份。税率为用户指定的计算假设。基金免税账户固定为 0%。[计算引擎](miniprogram/utils/core.js) · [迷你折线图](miniprogram/components/spark/index.js) · [CSV 工具](miniprogram/utils/csv.js)
- 持仓账单使用 UTF-8，保留前导零。以下可直接另存为 .csv。将文件发到微信聊天后在小程序内选择，预览后只追加选中行，重复行默认跳过。计税类型代码可用 A_SHARE、HK_CONNECT_H、HK_CONNECT_RED、HK_OFFSHORE、US、FUND_TAX_FREE。

```csv
code,name,market,account_type,shares,buy_date,cost_price
00700,腾讯控股,HK,HK_CONNECT_RED,200,2025-01-15,380.00
```

完整备份使用 section,json 两列，恢复前需确认覆盖。清理本地数据或换机前在「我的」导出，用手机微信分享给自己，在新设备同页导入。避免用表格软件重新保存备份。

## 4 部署

1. 建立 GitHub 免费公开仓库，将项目内容连同隐藏的 .github 目录提交到默认分支。不要将整个 ZIP 当作单个文件上传。进入 Settings → Pages → Build and deployment → Source，选择 GitHub Actions。参考 [GitHub Pages 自定义工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。
2. 进入 Actions → Market → Run workflow。成功后打开部署地址下的 market_data.json 和 indices.json，确认两个 asof 一致。定时任务可能排队，仓库长期无活动时检查是否停用。
3. 本项目已填入 kirira78 的 Pages 地址。自行部署时将 [miniprogram/config.js](miniprogram/config.js) 改为 `module.exports = 'https://用户名.github.io/仓库名'`，末尾不带 /。如使用用户主页仓库或自定义域名，直接填实际 Pages 根地址。
4. [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html) → 导入项目，选择含 project.config.json 的根目录。touristappid 仅用于本地预览，上传需换成自己小程序的 AppID，无需开通云开发。编译后，在「我的」点刷新，查看同步状态及汇率日期。
5. 开发工具「详情 → 本地设置」可勾选不校验合法域名。上传后在微信公众平台「版本管理」将开发版本设为体验版，添加体验成员。手机扫码打开，右上角「… → 开发调试 → 打开调试」后重新进入，确认同步状态。菜单与跳过校验能力取决于微信版本及成员权限，开发工具设置不会自动传到手机。若真机仍限制请求，需要配置可通过平台校验的 HTTPS request 合法域名，或用内置快照离线运行。无需提交正式发布审核。
