# 部署与上线

产品全称：《食谱成分小账本 / 轻食嘌呤速查台》。这是个人主体、工具类微信小程序，默认关闭支付和广告。账本先写在手机里，云开发只在你打开同步或拍照时使用。

## 本地运行

```bash
nvm use
npm install
python3 scripts/etl/build_pools.py
python3 scripts/emit_spot_check.py
python3 scripts/generate_cards.py
npm test
npm run build:mp-weixin
npm run dev:h5
```

H5 预览地址以终端为准，开发配置写在 `vite.config.ts`，端口 47231。微信开发者工具打开仓库根目录的 `project.config.json`，小程序目录指向 `dist/build/mp-weixin/`。当前 uni-app CLI 要求 Node ≥ 22.12 才能编译；`.nvmrc` 按工程约定写 20。

`src/config/runtime.ts` 里 `MOCK_MODE` 默认为 `true`。此时 14 个页面都能走完，不需要云环境密钥。

## 云开发：一键建集合

1. 微信开发者工具 → 云开发 → 数据库。
2. 新建三个集合：`ledger_sync`、`quota_orders`、`remote_config`。
3. 打开 `cloud_db/collections.json`，把 `seed.remote_config` 整段贴进 `remote_config`，文档 ID 用 `default`。
4. 权限按下面三块分别粘贴到集合的「权限设置」自定义安全规则。

`ledger_sync`：

```json
{
  "read": "auth.openid == doc._openid",
  "write": "auth.openid == doc._openid"
}
```

`quota_orders`（仅云函数，使用管理员权限写入）：

```json
{
  "read": false,
  "write": false
}
```

`remote_config`：

```json
{
  "read": true,
  "write": false
}
```

## 云函数

在 `cloudfunctions/vision-recognize`、`sync-data`、`quota-pay` 上右键「上传并部署：云端安装依赖」。

环境变量只放在云函数配置里，不要写进 `src/`：

| 变量 | 用途 |
| --- | --- |
| `ZHIPU_API_KEY` | 智谱 GLM-4.6V-Flash |
| `HUNYUAN_API_KEY` | 混元视觉，主调用失败时再用 |
| `MOCK_MODE` | 设为 `1` 时云函数也走离线返回 |
| `PAY_ENABLED` | 未设为 `1` 时支付函数直接拒绝 |

个人主体上线前保持 `remote_config.pay_enabled = false` 且 `ads_enabled = false`。用户文字先过本地词表，云端再调 `msgSecCheck`。

## 隐私与类目

`manifest` 已打开 `__usePrivacyCheck__`、`lazyCodeLoading: requiredComponents`，并关闭 `darkmode`。类目选工具。相机用途说明：用于拍摄食物以便对照食材。用户可见文案只谈成分和记录；拦截词表放在字符码里，不把功效或诊疗说法写进页面。

## 审核前

```bash
python3 scripts/doctor.py
npm run build:mp-weixin
python3 scripts/check_bundle.py
```

主包不超过 1.8MB，总包不超过 18MB。`DATA_SPOT_CHECK.md` 用固定种子抽查，不打进小程序包。
