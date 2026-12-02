# 食谱成分小账本 / 轻食嘌呤速查台

微信小程序。用来查食材成分、记一餐，并对照烹饪得率、外食调查食物、品牌营养标示和添加剂名称。

数据来自 USDA FoodData Central（SR Legacy、FNDDS、品牌库，公有领域）和 Open Food Facts 添加剂名录（ODbL）。嘌呤若不是公开测定值，会标明「类别系数估算」。

## 运行

```bash
npm install
python3 scripts/etl/build_pools.py
npm test
npm run dev:h5
npm run build:mp-weixin
```

H5 开发服务端口是 47231。微信开发者工具打开本目录。`MOCK_MODE` 默认为开，不填云密钥也能走完 14 个页面。

上线步骤见 [DEPLOY_AND_LAUNCH.md](DEPLOY_AND_LAUNCH.md)。
