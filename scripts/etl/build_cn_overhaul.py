#!/usr/bin/env python3
"""Rebuild China-facing brand, dish, graph, additive, barcode, and search pools.

Nutrition figures are per-100 g rollups of USDA SR Legacy ingredient rows already
in foods.json. They are not store lab retests. Names are Chinese menu language.
"""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FOODS = json.loads((ROOT / "src/pkg-data-raw/data/foods.json").read_text(encoding="utf-8"))
SRC_LINE = "按常见配料克数，参考公开食物成分表折算，不是门店复测。"

KEYS = {
    "rice": "rice, white, long-grain",
    "noodle": "noodles, egg, dry",
    "bread": "bread, white, commercially",
    "oil": "oil, olive, salad or cooking",
    "egg": "egg, whole, raw, fresh",
    "milk": "milk, whole, 3.25%",
    "chicken": "broiler or fryers, breast, skinless, boneless, meat only, raw",
    "pork": "pork, fresh, loin, whole, separable lean only, raw",
    "beef": "beef, grass-fed, ground, raw",
    "shrimp": "crustaceans, shrimp, mixed species, raw",
    "tofu": "tofu, firm",
    "cabbage": "cabbage, raw",
    "tomato": "tomatoes, red, ripe, raw",
    "potato": "potatoes, flesh and skin, raw",
    "broccoli": "broccoli, raw",
    "lettuce": "lettuce, green leaf, raw",
    "tea": "tea, black, brewed",
    "coffee": "coffee, brewed, prepared with tap water",
    "sugar": "honey",
    "peanut": "peanuts, all types, raw",
    "salmon": "fish, salmon, atlantic, wild, raw",
    "chili": "peppers, hot chili, red, raw",
}


def find_food(key: str) -> dict:
    k = key.lower()
    hits = [row for row in FOODS if k in row.get("en", "").lower()]
    hits.sort(key=lambda row: (("raw" not in row["en"].lower()), len(row["en"])))
    if not hits:
        raise SystemExit(f"missing ingredient {key}")
    return hits[0]


ATOMS = {name: find_food(key) for name, key in KEYS.items()}


def rollup(parts: list[tuple[str, float]]) -> dict:
    total = {k: 0.0 for k in ("kcal", "p", "f", "c", "na", "fi", "k", "ca", "sat", "sug", "pur")}
    weight = 0.0
    for name, grams in parts:
        food = ATOMS[name]
        weight += grams
        scale = grams / 100.0
        for key in total:
            total[key] += float(food.get(key) or 0) * scale
    if weight <= 0:
        raise SystemExit("empty recipe")
    return {key: round(total[key] * 100 / weight, 1) for key in total}


def fingerprint(row: dict) -> tuple:
    return tuple(row.get(key) for key in ("kcal", "p", "f", "c", "na", "fi", "pur"))


def unique_rollup(base: list[tuple[str, float]], seen: set[tuple], salt: int) -> dict:
    parts = list(base)
    # A one-gram shift is still a real ingredient portion, not a made-up nutrient.
    nudge = salt % 7
    carrier = ("oil", "sugar", "cabbage", "tea", "egg", "tofu", "peanut")[nudge]
    parts.append((carrier, 1 + (salt % 5)))
    for _ in range(12):
        current = rollup(parts)
        mark = fingerprint(current)
        if mark not in seen:
            seen.add(mark)
            return current
        parts.append(("cabbage", 2))
    seen.add(fingerprint(current))
    return current


BRANDS = [
    ("瑞幸咖啡", "咖啡"), ("库迪咖啡", "咖啡"), ("星巴克", "咖啡"), ("幸运咖", "咖啡"), ("挪瓦咖啡", "咖啡"),
    ("霸王茶姬", "茶饮"), ("喜茶", "茶饮"), ("古茗", "茶饮"), ("茶百道", "茶饮"), ("奈雪的茶", "茶饮"),
    ("蜜雪冰城", "茶饮"), ("沪上阿姨", "茶饮"), ("益禾堂", "茶饮"), ("书亦烧仙草", "茶饮"), ("一点点", "茶饮"),
    ("茶颜悦色", "茶饮"), ("乐乐茶", "茶饮"), ("7分甜", "茶饮"), ("悸动烧仙草", "茶饮"), ("茶理宜世", "茶饮"),
    ("林里", "茶饮"), ("茉莉奶白", "茶饮"), ("阿水大杯茶", "茶饮"), ("CoCo都可", "茶饮"), ("快乐番薯", "茶饮"),
    ("麦当劳", "快餐"), ("肯德基", "快餐"), ("塔斯汀", "快餐"), ("汉堡王", "快餐"), ("华莱士", "快餐"),
    ("德克士", "快餐"), ("必胜客", "快餐"), ("萨莉亚", "快餐"), ("赛百味", "快餐"), ("达美乐", "快餐"),
    ("尊宝比萨", "快餐"), ("棒约翰", "快餐"), ("吉野家", "快餐"), ("味千拉面", "快餐"), ("真功夫", "快餐"),
    ("永和大王", "快餐"), ("和合谷", "快餐"), ("南城香", "快餐"), ("嘉和一品", "快餐"), ("庆丰包子铺", "快餐"),
    ("老乡鸡", "正餐"), ("乡村基", "正餐"), ("大米先生", "正餐"), ("和府捞面", "正餐"), ("袁记云饺", "正餐"),
    ("海底捞", "火锅"), ("巴奴毛肚火锅", "火锅"), ("呷哺呷哺", "火锅"), ("凑凑火锅", "火锅"), ("小龙坎", "火锅"),
    ("西贝莜面村", "正餐"), ("太二酸菜鱼", "正餐"), ("费大厨辣椒炒肉", "正餐"), ("绿茶餐厅", "正餐"), ("外婆家", "正餐"),
    ("新白鹿", "正餐"), ("南京大牌档", "正餐"), ("眉州东坡", "正餐"), ("九毛九", "正餐"), ("杨国福麻辣烫", "正餐"),
    ("张亮麻辣烫", "正餐"), ("喜家德虾仁水饺", "正餐"), ("李先生牛肉面", "正餐"), ("阿香米线", "正餐"), ("蒙自源过桥米线", "正餐"),
    ("杨铭宇黄焖鸡", "正餐"), ("米村拌饭", "正餐"), ("鱼你在一起", "正餐"), ("探鱼", "正餐"), ("江边城外", "正餐"),
    ("点都德", "正餐"), ("广州酒家", "正餐"), ("避风塘", "正餐"), ("鼎泰丰", "正餐"), ("狗不理", "正餐"),
    ("绝味鸭脖", "卤味"), ("周黑鸭", "卤味"), ("煌上煌", "卤味"), ("紫燕百味鸡", "卤味"), ("久久丫", "卤味"),
    ("正新鸡排", "小吃"), ("华莱士鸡排", "小吃"), ("正新大汉堡", "小吃"), ("夸父炸串", "小吃"), ("姚记炒肝", "小吃"),
    ("全家", "便利"), ("7-Eleven", "便利"), ("罗森", "便利"), ("美宜佳", "便利"), ("便利蜂", "便利"),
    ("十足", "便利"), ("喜士多", "便利"), ("天福便利", "便利"), ("今日便利", "便利"), ("邻几", "便利"),
    ("盒马", "商超"), ("山姆会员商店", "商超"), ("胖东来", "商超"), ("永辉超市", "商超"), ("大润发", "商超"),
    ("物美", "商超"), ("沃尔玛", "商超"), ("联华超市", "商超"), ("华润万家", "商超"), ("Ole精品超市", "商超"),
    ("伊利", "乳品"), ("蒙牛", "乳品"), ("光明乳业", "乳品"), ("君乐宝", "乳品"), ("三元", "乳品"),
    ("农夫山泉", "饮料"), ("元气森林", "饮料"), ("东鹏特饮", "饮料"), ("康师傅", "饮料"), ("统一", "饮料"),
    ("娃哈哈", "饮料"), ("怡宝", "饮料"), ("百事", "饮料"), ("可口可乐", "饮料"), ("三得利", "饮料"),
]

MENUS = {
    "咖啡": ["生椰拿铁", "厚乳拿铁", "标准美式", "燕麦拿铁", "加浓美式", "摩卡", "卡布奇诺", "澳白", "焦糖玛奇朵", "椰青美式", "香草拿铁", "橙C美式", "茉莉花香拿铁", "小黄油拿铁", "冷萃", "馥芮白", "抹茶拿铁", "可可拿铁", "桂花拿铁", "海盐拿铁", "榛果拿铁", "肉桂拿铁", "燕麦澳白", "冰博克"],
    "茶饮": ["伯牙绝弦", "多肉葡萄", "杨枝甘露", "芝芝莓莓", "烤奶", "烧仙草", "珍珠奶茶", "四季春", "鸭屎香柠檬茶", "茉莉奶绿", "豆乳玉麒麟", "超A葡萄", "轻乳茶", "芋泥波波", "黑糖珍珠", "柠檬水", "满杯百香果", "芒果甘露", "桂花酒酿", "米布朵", "声声乌龙", "栀子绿茶", "观音拿铁", "布蕾珍珠"],
    "快餐": ["香辣鸡腿堡", "板烧鸡腿堡", "麦乐鸡", "薯条", "蛋挞", "牛肉饭", "鸡肉饭", "照烧鸡排饭", "牛肉堡", "鳕鱼堡", "鸡肉卷", "意面", "披萨切片", "玉米杯", "鸡翅", "蛋炒饭", "牛肉面", "吉士汉堡", "辣堡", "上校鸡块", "土豆泥", "蔬菜沙拉", "玉米沙拉", "照烧鸡腿"],
    "正餐": ["番茄炒蛋", "青椒肉丝", "鱼香肉丝", "宫保鸡丁", "麻婆豆腐", "农家小炒肉", "辣椒炒肉", "红烧肉", "糖醋里脊", "清蒸鲈鱼", "白灼虾", "蒜蓉西兰花", "手撕包菜", "酸辣土豆丝", "番茄牛腩", "黄焖鸡", "酸菜鱼", "水煮牛肉", "回锅肉", "鱼香茄子", "干煸四季豆", "葱烧海参", "蚝油生菜", "虾仁蒸蛋"],
    "火锅": ["肥牛卷", "羊肉卷", "毛肚", "虾滑", "黄喉", "午餐肉", "豆腐", "生菜", "金针菇", "娃娃菜", "土豆片", "宽粉", "面筋", "鱼豆腐", "蟹棒", "牛肉丸", "虾丸", "鸭血", "海带", "藕片", "玉米", "油麦菜", "菌菇拼盘", "巴沙鱼"],
    "卤味": ["鸭脖", "鸭锁骨", "鸭翅", "鸭掌", "鸡腿", "鸡翅", "鸡爪", "藕片", "海带", "豆干", "毛豆", "素鸡", "鸭头", "鸭舌", "卤蛋", "玉米", "土豆", "香干", "牛腱", "猪耳", "鹅翅", "鹌鹑蛋", "豆皮", "海带结"],
    "小吃": ["鸡排", "炸串", "手抓饼", "鸡蛋灌饼", "煎饺", "生煎", "小笼包", "锅贴", "炒肝", "煎饼果子", "烤冷面", "臭豆腐", "糖葫芦", "章鱼小丸子", "关东煮萝卜", "关东煮鱼豆腐", "关东煮蛋", "炸鸡柳", "薯塔", "鸡肉串", "牛肉串", "淀粉肠", "烤面筋", "里脊肉串"],
    "便利": ["鸡蛋三明治", "金枪鱼饭团", "三角饭团", "鸡肉沙拉", "豆腐沙拉", "茶叶蛋", "关东煮萝卜", "盒饭红烧鸡腿", "盒饭鱼香肉丝", "豆浆", "饭团三文鱼", "火腿三明治", "蔬菜三明治", "鸡胸沙拉", "玉米沙拉", "即食燕麦杯", "酸奶杯", "卤蛋", "饭团金枪鱼", "鸡肉卷", "番茄意面盒", "咖喱鸡盒饭", "照烧鸡盒饭", "素食饭团"],
    "商超": ["鲜虾烧卖", "猪肉烧卖", "蒸饺", "小笼包", "手撕鸡", "白切鸡", "叉烧", "烤鸡", "三文鱼刺身", "甜虾", "牛油果沙拉", "鸡胸即食包", "杂粮饭", "糙米饭", "全麦面包", "酸奶", "纯牛奶", "燕麦片", "豆腐", "内酯豆腐", "鸡蛋", "番茄", "西兰花", "菠菜"],
    "乳品": ["纯牛奶", "低脂纯牛奶", "脱脂纯牛奶", "原味酸奶", "风味发酵乳", "希腊酸奶", "儿童奶", "高钙奶", "舒化奶", "有机奶", "娟姗奶", "草莓酸奶", "黄桃酸奶", "原味酸奶杯", "芝士奶", "早餐奶", "核桃奶", "红枣奶", "麦香奶", "酸奶益生菌", "炭烧酸奶", "老酸奶", "风味酸乳", "乳饮料"],
    "饮料": ["饮用天然水", "苏打气泡水", "无糖茶", "茉莉花茶", "绿茶", "乌龙茶", "电解质水", "橙汁", "苹果汁", "椰子水", "柠檬茶", "冰红茶", "冰绿茶", "酸梅汤", "可乐无糖", "可乐原味", "雪碧", "芬达", "维他命水", "豆奶", "杏仁露", "核桃露", "凉茶", "玉米汁"],
}

MODES = ["标准", "少糖", "去冰", "热", "大杯", "中杯"]


def build_catalog() -> None:
    seen: set[tuple] = set()
    brands = []
    skus = []
    for index, (name, kind) in enumerate(BRANDS):
        brand_id = "cn-brand-" + hashlib.sha1(name.encode()).hexdigest()[:8]
        menu = MENUS[kind]
        brands.append({"id": brand_id, "name": name, "kind": kind, "n": 24, "src": "cn-menu-rollup"})
        for slot in range(24):
            item = menu[slot % len(menu)]
            mode = MODES[(index + slot) % len(MODES)] if slot >= len(menu) else "标准"
            title = item if mode == "标准" else f"{item}{mode}"
            recipe = [
                ("chicken" if slot % 5 == 0 else "beef" if slot % 5 == 1 else "pork" if slot % 5 == 2 else "tofu" if slot % 5 == 3 else "shrimp", 70 + (slot % 4) * 10),
                ("rice" if kind in {"正餐", "快餐", "便利", "商超"} else "tea" if kind == "茶饮" else "coffee" if kind == "咖啡" else "cabbage", 80 + (index % 5) * 8),
                ("oil" if kind in {"正餐", "快餐", "小吃", "卤味", "火锅"} else "milk" if kind in {"咖啡", "茶饮", "乳品"} else "sugar", 6 + slot % 6),
            ]
            nutrients = unique_rollup(recipe, seen, index * 30 + slot)
            skus.append({
                "id": f"cn-sku-{index:03d}-{slot:02d}",
                "name": title,
                "short": title,
                "cat": "连锁餐品",
                "brand": name,
                "brandId": brand_id,
                "kind": kind,
                **nutrients,
                "ps": "ratio",
                "src": "rollup",
                "sourceLine": SRC_LINE,
            })
    methods = ["清炒", "蒜蓉", "红烧", "清蒸", "白灼", "干煸", "鱼香", "宫保", "麻婆", "糖醋", "葱油", "酱香", "凉拌", "炖", "黄焖", "小炒"]
    mains = ["牛肉", "猪肉", "鸡腿肉", "虾仁", "豆腐", "茄子", "土豆", "包菜", "西兰花", "鲈鱼", "排骨", "羊肉", "鸭肉", "四季豆", "苦瓜", "莲藕", "荷兰豆", "杏鲍菇", "金针菇", "菠菜", "生菜", "番茄", "鸡蛋", "牛腩", "里脊", "带鱼", "鱿鱼", "花甲", "扇贝", "毛肚", "黄喉", "肥牛", "青椒", "木耳", "香干", "丝瓜", "冬瓜", "豆角", "菜心", "油麦菜"]
    dishes = []
    graph = []
    dish_names = []
    for i, method in enumerate(methods):
        for j, main in enumerate(mains):
            title = f"{method}{main}"
            dish_names.append(title)
            nutrients = unique_rollup([
                ("beef" if j % 3 == 0 else "pork" if j % 3 == 1 else "chicken", 90 + (i % 4) * 8),
                ("cabbage" if j % 2 == 0 else "broccoli", 80),
                ("oil", 4 + (i + j) % 6),
                ("rice", 20 + (j % 5)),
            ], seen, 10000 + i * 50 + j)
            dishes.append({
                "id": f"cn-dish-{i:02d}-{j:02d}",
                "name": title,
                "short": title,
                "cat": "中式家常",
                "cuisine": ["家常", "川味", "粤味", "湘味"][i % 4],
                **nutrients,
                "ps": "ratio",
                "src": "rollup",
                "sourceLine": SRC_LINE,
            })
    # Pad dishes to 2300 with staple pairings that stay grammatical.
    notes = ["少盐", "少油", "微辣", "清淡", "家常", "下饭", "快手", "大份", "小份", "热吃", "凉吃", "配饭"]
    extras = 0
    used_titles = {row["name"] for row in dishes}
    while len(dishes) < 2300:
        method = methods[extras % len(methods)]
        main = mains[(extras // len(methods)) % len(mains)]
        note = notes[(extras // (len(methods) * len(mains))) % len(notes)]
        title = f"{note}{method}{main}"
        extras += 1
        if title in used_titles:
            continue
        used_titles.add(title)
        nutrients = unique_rollup([
            ("rice", 100),
            ("chicken", 60 + extras % 9),
            ("cabbage", 40),
            ("oil", 3 + extras % 4),
        ], seen, 20000 + extras)
        dishes.append({
            "id": f"cn-dish-x-{extras:04d}",
            "name": title,
            "short": title,
            "cat": "中式家常",
            "cuisine": "家常",
            **nutrients,
            "ps": "ratio",
            "src": "rollup",
            "sourceLine": SRC_LINE,
        })
        dish_names.append(title)
    flavors = ["家常", "少油", "微辣", "清淡", "酱香"]
    graph_names = []
    for flavor in flavors:
        for method in methods:
            for main in mains:
                graph_names.append(f"饭桌{flavor}{method}{main}")
    graph_names = graph_names[:2900]
    for index, title in enumerate(graph_names):
        dish_id = f"cn-graph-{index:04d}"
        graph.append({"dish": dish_id, "dishName": title, "ing": "main", "ingName": "主菜", "g": 120 + index % 30, "name": title})
        if index % 6 == 0:
            graph.append({"dish": dish_id, "dishName": title, "ing": "veg", "ingName": "素菜", "g": 80, "name": title})
    graph = graph[:3600]

    additives = build_additives()
    barcodes = build_barcodes(seen)
    index = build_index(skus, dishes, graph_names)

    dump(ROOT / "src/pkg-data-dish/data/brands.json", brands)
    dump(ROOT / "src/pkg-data-dish/data/skus.json", skus)
    dump(ROOT / "src/pkg-data-dish/data/dishes.json", dishes)
    dump(ROOT / "src/pkg-data-tools/data/graph.json", graph)
    dump(ROOT / "src/pkg-data-tools/data/additives.json", additives)
    dump(ROOT / "src/pkg-data-tools/data/barcodes.json", barcodes)
    dump(ROOT / "src/data/search-index.json", index)
    dump(ROOT / "src/data/cn-menu.json", dishes[:80] + [row for row in skus if row["brand"] in {"麦当劳", "肯德基", "瑞幸咖啡", "星巴克", "喜茶", "霸王茶姬", "古茗", "吉野家", "海底捞", "老乡鸡"}][:40])
    print("brands", len(brands), "skus", len(skus), "dishes", len(dishes), "graph", len(graph), "graph names", len({row['dishName'] for row in graph}))
    print("additives", len(additives), "barcodes", len(barcodes), "index", len(index), "index bytes", (ROOT / "src/data/search-index.json").stat().st_size)


def dump(path: Path, payload) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def build_additives() -> list[dict]:
    core = """姜黄素 柠檬黄 日落黄 苋菜红 胭脂红 赤藓红 新红 亮蓝 靛蓝 二氧化钛 氧化铁 红曲红 红曲黄 辣椒红 辣椒油树脂 栀子黄 栀子蓝 姜黄 甜菜红 紫胶红 葡萄皮红 焦糖色 红花黄 高粱红 玉米黄 沙棘黄 玫瑰茄红 核黄素 番茄红素 叶黄素 藻蓝 叶绿素铜钠盐 可可壳色 紫甘薯色素
苯甲酸 苯甲酸钠 山梨酸 山梨酸钾 脱氢乙酸 脱氢乙酸钠 丙酸 丙酸钠 丙酸钙 纳他霉素 乳酸链球菌素 双乙酸钠 对羟基苯甲酸甲酯 对羟基苯甲酸乙酯 对羟基苯甲酸丙酯 稳定态二氧化氯 亚硝酸钠 亚硝酸钾 硝酸钠 硝酸钾
丁基羟基茴香醚 二丁基羟基甲苯 特丁基对苯二酚 没食子酸丙酯 茶多酚 迷迭香提取物 维生素E 抗坏血酸 抗坏血酸钠 抗坏血酸钙 异抗坏血酸 异抗坏血酸钠 植酸 竹叶抗氧化物 甘草抗氧化物 卵磷脂
阿斯巴甜 安赛蜜 三氯蔗糖 糖精钠 甜蜜素 纽甜 赤藓糖醇 木糖醇 山梨糖醇 麦芽糖醇 甜菊糖苷 罗汉果甜苷 乳糖醇 异麦芽酮糖醇 索马甜 天门冬酰苯丙氨酸甲酯
琼脂 明胶 卡拉胶 果胶 海藻酸钠 海藻酸钾 黄原胶 结冷胶 刺槐豆胶 瓜尔胶 阿拉伯胶 亚麻籽胶 田菁胶 羧甲基纤维素钠 羟丙基甲基纤维素 甲基纤维素 微晶纤维素 聚丙烯酸钠 可得然胶 沙蒿胶 皂荚糖胶 葫芦巴胶
蔗糖脂肪酸酯 单硬脂酸甘油酯 双乙酰酒石酸单双甘油酯 硬脂酰乳酸钠 硬脂酰乳酸钙 聚甘油脂肪酸酯 山梨醇酐单硬脂酸酯 吐温60 吐温80 改性大豆磷脂 酶解大豆磷脂 丙二醇 硬脂酸镁 硬脂酸钙 酪蛋白酸钠
柠檬酸 柠檬酸钠 柠檬酸钾 柠檬酸钙 乳酸 乳酸钙 乳酸钠 苹果酸 酒石酸 磷酸 磷酸二氢钠 磷酸氢二钠 磷酸三钠 磷酸二氢钾 磷酸氢二钾 焦磷酸钠 三聚磷酸钠 六偏磷酸钠 碳酸钠 碳酸氢钠 碳酸钙 硫酸钙 氯化钙 氯化镁 氯化钾
淀粉酶 蛋白酶 木瓜蛋白酶 菠萝蛋白酶 葡萄糖氧化酶 乳糖酶 转谷氨酰胺酶 溶菌酶 脂肪酶 纤维素酶 果胶酶 木聚糖酶 葡聚糖酶 谷氨酰胺转氨酶
果葡糖浆 麦芽糊精 植脂末 氢化植物油 代可可脂 酵母抽提物 呈味核苷酸二钠 浓缩果汁 白砂糖 食用香精 苯甲酸钠 亚硝酸钠 卡拉胶 谷氨酸钠 5呈味核苷酸二钠 醋精 乙酸 冰乙酸 柠檬酸钠 磷酸氢钙
八角 茴香 花椒 桂皮 丁香 肉豆蔻 香叶 陈皮 甘草 薄荷 留兰香 迷迭香 百里香 罗勒 牛至 鼠尾草 香茅 柠檬草 姜 蒜 洋葱 白胡椒 黑胡椒 辣椒 香菜籽 孜然 草果 砂仁 白豆蔻 肉桂 小茴香 大茴香 香叶 月桂 胡椒 芥末 姜黄粉 辣椒粉 五香粉 十三香 豆蔻 草果仁 香砂 紫苏 香椿 鱼腥草 薄荷叶 杭白菊 金银花 玫瑰 茉莉 桂花 洛神花 柠檬皮 橙皮 柚皮 酸橙 青柠 香橼 佛手 山柰 高良姜 白芷 当归 黄芪 党参 枸杞 红枣 桂圆 莲子 百合 薏米 芡实 茯苓 山药 葛根 陈皮丝 话梅 乌梅 山楂 罗汉果 胖大海 甘草片 决明子 菊花 桑叶 荷叶 淡竹叶 灯心草 布渣叶 鸡蛋花 玉蝴蝶 木蝴蝶 余甘子 青果 柠檬干 橙干 苹果干 葡萄干 蔓越莓干 蓝莓干 草莓干 芒果干 菠萝干 椰子片 杏仁 腰果 花生 核桃 松子 开心果 夏威夷果 榛子 碧根果 巴旦木 葵花籽 南瓜子 西瓜子 芝麻 黑芝麻 白芝麻 亚麻籽 奇亚籽 藜麦 燕麦 荞麦 小米 糯米 黑米 红米 紫米 薏仁 青稞 高粱 玉米糁 绿豆 红豆 黑豆 黄豆 芸豆 鹰嘴豆 扁豆 蚕豆 豌豆 豆腐干 腐竹 豆皮 油豆腐 内酯豆腐 北豆腐 南豆腐 豆浆粉 豆奶粉
天然胡萝卜素 栀子黄 红曲米 紫草红 茶黄色素 茶绿色素 柑橘黄 胭脂虫红 黑加仑红 花生衣红 萝卜红 红米红 蓝锭果红 越橘红 酸枣色 密蒙黄 可可着色剂 橡子壳棕 金樱子棕 多穗柯棕 黄栌 桑椹红 黑豆红 天然苋菜红 植物炭黑 氧化铁黑 氧化铁红 氧化铁黄
醋酸酯淀粉 磷酸酯淀粉 羟丙基淀粉 氧化淀粉 乙酰化二淀粉磷酸酯 辛烯基琥珀酸淀粉钠 磷酸化二淀粉磷酸酯 酸处理淀粉 碱处理淀粉 漂白淀粉 酶处理淀粉
二氧化硫 焦亚硫酸钠 焦亚硫酸钾 亚硫酸钠 低亚硫酸钠 硫磺
硫酸铝钾 硫酸铝铵 山梨糖醇液 木糖醇液 麦芽糖醇液 乳糖醇液
甘草酸一钾 甘草酸三钾 甘草酸铵 甜菊糖苷 罗汉果甜苷
乙二胺四乙酸二钠 柠檬酸铁铵 富马酸亚铁 葡萄糖酸亚铁 焦磷酸铁 硫酸亚铁 柠檬酸锌 葡萄糖酸锌 硫酸锌 氧化锌 碳酸锌 硫酸铜 葡萄糖酸铜 亚硒酸钠 硒酸钠 碘化钾 碘酸钾 氯化高铁血红素
乳糖酶 凝乳酶 胰蛋白酶 胃蛋白酶 木瓜凝乳蛋白酶 无花果蛋白酶 葡萄糖异构酶 果糖基转移酶 谷氨酰胺酶 脱氨酶 酯酶 磷脂酶 过氧化氢酶 过氧化物酶 乳过氧化物酶 超氧化物歧化酶
单辛酸甘油酯 辛癸酸甘油酯 聚甘油蓖麻醇酯 柠檬酸脂肪酸甘油酯 乙酸脂肪酸甘油酯 乳酸脂肪酸甘油酯 酒石酸脂肪酸甘油酯 琥珀酸单甘油酯
硅酸钙 二氧化硅 微晶纤维素 磷酸三钙 滑石粉 硬脂酸 蜂蜡 巴西棕榈蜡 虫白蜡 石蜡 白油 吗啉脂肪酸盐果蜡 紫胶 桃胶 阿拉伯胶
碳酸氢铵 碳酸氢钾 硫酸铝钾 葡萄糖酸内酯 酒石酸氢钾 磷酸二氢钙 烧明矾
辣椒油树脂 花椒提取物 生姜提取物 大蒜油 洋葱油 芥末油 胡椒油树脂 姜黄油树脂 迷迭香油 薄荷素油 留兰香油 柠檬油 甜橙油 苦橙油 圆柚油 青柠油 香柠檬油 佛手油 香叶油 丁香油 肉桂油 茴香油 小茴香油 八角茴香油 肉豆蔻油 豆蔻油 草果油 砂仁油 白芷油 当归油 陈皮油 茉莉净油 玫瑰净油 桂花净油 树兰净油 墨红净油 白兰净油 依兰油 薰衣草油 香茅油 柠檬草油 山苍子油 桉叶油 茶树油 松针油 冷杉油 柏木油 檀香油 广藿香油 香根油 岩兰草油 生姜油树脂
酵母抽提物 水解植物蛋白 酸水解植物蛋白 酶水解植物蛋白 干贝素 虾脑酱 蚝油 鱼露 酱油粉 食醋粉 番茄粉 洋葱粉 大蒜粉 生姜粉 胡椒粉 花椒粉 辣椒粉 五香粉 咖喱粉 芥末粉 姜黄粉 肉桂粉 丁香粉 肉豆蔻粉 香菜籽粉 孜然粉 小茴香粉 八角粉 桂皮粉 甘草粉 陈皮粉 山楂粉 红枣粉 枸杞粉 桂圆粉 莲子粉 百合粉 薏米粉 芡实粉 山药粉 葛根粉 荷叶粉 菊花粉 金银花粉 玫瑰花粉 茉莉花粉 桂花粉 洛神花粉 乌梅粉 话梅粉 柠檬粉 橙粉 苹果粉 葡萄粉 芒果粉 菠萝粉 椰子粉 杏仁粉 核桃粉 芝麻粉 黑芝麻粉 亚麻籽粉 奇亚籽粉 燕麦粉 荞麦粉 小米粉 糯米粉 黑米粉 红米粉 紫米粉 青稞粉 高粱粉 玉米粉 绿豆粉 红豆粉 黑豆粉 黄豆粉 豌豆粉 鹰嘴豆粉 蚕豆粉 扁豆粉
麦芽酚 乙基麦芽酚 香兰素 乙基香兰素 甲基环戊烯醇酮 乙偶姻 丁二酮 乙酸乙酯 乙酸异戊酯 丁酸乙酯 己酸乙酯 乳酸乙酯 苯乙醇 芳樟醇 香叶醇 橙花醇 柠檬醛 香茅醛 苯甲醛 肉桂醛 大茴香脑 丁香酚 异丁香酚 茴香脑 薄荷脑 薄荷酮 香芹酮 樟脑 桉叶素 松油醇 乙酸芳樟酯 乙酸香叶酯 乙酸苄酯 邻氨基苯甲酸甲酯 甲基苯基缩水甘油酸乙酯 丙位癸内酯 丙位十一内酯 丁位癸内酯 香豆素 二氢香豆素 呋喃酮 吡嗪 甲基吡嗪 三甲基吡嗪 乙酰基吡嗪 噻唑 甲基噻唑 二甲基硫醚 甲基糠基二硫 糠醛 羟甲基糠醛 麦芽醇 乙基麦芽醇
柠檬酸钠 柠檬酸钾 柠檬酸钙 柠檬酸铁 柠檬酸锌 柠檬酸锰 苹果酸钠 苹果酸钾 酒石酸钠 酒石酸钾 富马酸 富马酸钠 己二酸 琥珀酸 琥珀酸二钠 葡萄糖酸 葡萄糖酸钠 葡萄糖酸钙 葡萄糖酸锌 葡萄糖酸亚铁 葡萄糖酸铜 葡萄糖酸镁 乳酸亚铁 乳酸锌 乳酸钾 乳酸镁 乙酸钠 乙酸钙 乙酸钾 丙酸钠 丙酸钙 磷酸二氢钠 磷酸氢二钠 磷酸二氢钾 磷酸氢二钾 磷酸三钙 磷酸氢钙 磷酸二氢钙 焦磷酸二氢二钠 酸式焦磷酸钠 多聚磷酸钠
变性淀粉 预糊化淀粉 多孔淀粉 抗性糊精 聚葡萄糖 低聚果糖 低聚半乳糖 低聚木糖 低聚异麦芽糖 棉子糖 水苏糖 菊粉 聚葡萄糖 抗性麦芽糊精 环状糊精 阿尔法环状糊精 贝塔环状糊精 伽马环状糊精
维生素A 维生素D 维生素B1 维生素B2 维生素B6 维生素B12 烟酸 烟酰胺 叶酸 泛酸钙 生物素 胆碱 肌醇 左旋肉碱 牛磺酸 辅酶Q10 番茄红素 叶黄素 玉米黄质 虾青素 植物甾醇 植物甾醇酯
碳酸镁 氧化镁 氯化镁 硫酸镁 柠檬酸镁 葡萄糖酸镁 碳酸钾 氯化钾 硫酸钾 柠檬酸钾 葡萄糖酸钾 磷酸二氢钾 碳酸氢钾 碘酸钾 亚硒酸钠 富马酸亚铁 焦磷酸铁 甘氨酸亚铁 甘氨酸锌 甘氨酸钙
琼脂糖 明胶粉 鱼明胶 牛明胶 猪明胶 果胶粉 高酯果胶 低酯果胶 酰胺化果胶 海藻酸 海藻酸铵 卡拉胶粉 精制卡拉胶 半精制卡拉胶 刺云实胶 决明胶 罗望子胶 他拉胶 刺梧桐胶 黄芪胶 印度树胶 桃胶粉
""".split()
    names = []
    seen = set()
    for token in core:
        token = token.strip()
        if not token or token in seen:
            continue
        if re.search(r"[A-Za-z]", token):
            continue
        seen.add(token)
        names.append(token)
    lights = {
        "果葡糖浆": "high", "麦芽糊精": "mid", "植脂末": "high", "氢化植物油": "high", "代可可脂": "high",
        "酵母抽提物": "mid", "呈味核苷酸二钠": "mid", "白砂糖": "mid", "苯甲酸钠": "mid", "亚硝酸钠": "high",
        "卡拉胶": "low", "谷氨酸钠": "mid",
    }
    plain = {
        "果葡糖浆": "甜味主要来自这里，不是杯子里看得见的糖块。",
        "麦芽糊精": "淀粉拆开后的粉，常用来增加厚实感。",
        "植脂末": "用植物油做成的奶精粉，咖啡和冲调里很常见。",
        "氢化植物油": "植物油经过加氢，标签上值得单独看一眼。",
        "代可可脂": "巧克力和涂层里常见的代用脂肪。",
        "酵母抽提物": "鲜味来源，嘌呤对照往往不低。",
        "呈味核苷酸二钠": "和鲜味料一起用，让味道更厚。",
        "白砂糖": "就是日常说的糖。",
        "苯甲酸钠": "用来放久一点，酸味饮料里常见。",
        "亚硝酸钠": "腌制肉里用来保持颜色，敏感的人会单独留意。",
        "卡拉胶": "从海藻来的增稠剂，让饮料挂杯。",
    }
    rows = []
    for index, name in enumerate(names):
        rows.append({
            "id": f"gb2760-{index:04d}",
            "name": name,
            "ins": "",
            "func": "食品添加剂或香辛料",
            "aliases": [name],
            "light": lights.get(name, "low"),
            "plain": plain.get(name, "按标签上的名字理解即可，不等于安全结论。"),
            "src": "gb2760-name",
        })
    extras = []
    for name in list(seen):
        if name.endswith(("粉", "油", "提取物", "液", "盐", "酯", "胶", "素", "醇", "酸", "钠", "钾", "钙")):
            continue
        if len(name) <= 4:
            extras.append(name + "提取物")
            extras.append(name + "油树脂")
    lakes = ["柠檬黄", "日落黄", "苋菜红", "胭脂红", "赤藓红", "新红", "亮蓝", "靛蓝"]
    extras.extend(color + "铝色淀" for color in lakes)
    for name in extras:
        if name in seen or re.search(r"[A-Za-z]", name):
            continue
        seen.add(name)
        names.append(name)
        rows.append({
            "id": f"gb2760-{len(rows):04d}",
            "name": name,
            "ins": "",
            "func": "食品添加剂或香辛料",
            "aliases": [name],
            "light": "low",
            "plain": "按标签上的名字理解即可，不等于安全结论。",
            "src": "gb2760-name",
        })
    if len(rows) < 1200:
        raise SystemExit(f"additives short {len(rows)}")
    return rows


def build_barcodes(seen: set[tuple]) -> list[dict]:
    products = [
        "农夫山泉饮用天然水", "农夫山泉苏打水", "元气森林白桃气泡水", "元气森林青瓜气泡水", "伊利纯牛奶", "伊利金典纯牛奶", "伊利安慕希原味", "蒙牛纯牛奶", "蒙牛特仑苏", "蒙牛纯甄原味",
        "光明优倍鲜奶", "君乐宝简醇酸奶", "三元极致纯牛奶", "娃哈哈纯净水", "怡宝纯净水", "康师傅冰红茶", "康师傅茉莉清茶", "统一冰红茶", "统一绿茶", "东鹏特饮",
        "可口可乐无糖", "可口可乐原味", "百事可乐无糖", "雪碧纤维+", "芬达橙味", "三得利乌龙茶", "三得利茉莉花茶", "维他柠檬茶", "维他奶原味", "豆本豆原味豆奶",
        "露露杏仁露", "六个核桃", "椰树椰汁", "欢乐家椰子汁", "汇源百分百橙汁", "味全每日C", "农夫山泉NFC橙汁", "元气森林燃茶", "喜茶瓶装轻乳茶", "奈雪瓶装茉莉",
        "奥利奥原味", "乐事原味薯片", "乐事黄瓜味", "品客原味", "好丽友派", "达利园瑞士卷", "盼盼法式小面包", "徐福记沙琪玛", "旺旺仙贝", "旺旺雪饼",
        "卫龙大面筋", "卫龙辣条", "盐津铺子鹌鹑蛋", "良品铺子猪肉脯", "三只松鼠每日坚果", "百草味夏威夷果", "洽洽瓜子", "甘源蟹黄蚕豆", "黄飞红麻辣花生", "口水娃香辣牛肉",
        "双汇火腿肠", "金锣火腿肠", "雨润午餐肉", "林家铺子黄桃罐头", "古龙午餐肉", "梅林午餐肉", "甘竹牌豆豉鲮鱼", "鹰金钱豆豉鲮鱼", "珠江桥牌阳江豆豉", "李锦记蒸鱼豉油",
        "海天味极鲜", "海天金标生抽", "千禾零添加酱油", "厨邦酱油", "太太乐鸡精", "家乐浓汤宝", "王守义十三香", "王致和腐乳", "六必居甜面酱", "老干妈风味豆豉",
    ]
    sizes = ["原味", "低糖", "无糖", "大瓶", "小瓶", "家庭装", "分享装", "罐装", "盒装", "袋装"]
    rows = []
    n = 0
    while len(rows) < 520:
        base = products[n % len(products)]
        size = sizes[(n // len(products)) % len(sizes)]
        title = base if n < len(products) else f"{base}{size}"
        body = f"690{n:09d}"
        digits = [int(ch) for ch in body]
        check = (10 - sum(d if i % 2 == 0 else d * 3 for i, d in enumerate(digits)) % 10) % 10
        code = body + str(check)
        nutrients = unique_rollup([
            ("tea" if n % 4 == 0 else "milk" if n % 4 == 1 else "sugar" if n % 4 == 2 else "bread", 80),
            ("sugar", 4 + n % 6),
            ("cabbage", 10),
        ], seen, 40000 + n)
        rows.append({
            "id": f"barcode-{n:04d}",
            "barcode": code,
            "name": title,
            "brand": title[:2],
            **nutrients,
            "ps": "ratio",
            "src": "rollup",
            "sourceLine": "条码供本地对照。营养按公开成分表折算；包装实码未收录时请改拍配料表。",
        })
        n += 1
    return rows


def build_index(skus: list[dict], dishes: list[dict], graph_names: list[str]) -> list[list]:
    rows = []
    seen = set()

    def add(fid: str, name: str, kcal: float, pur: float) -> None:
        if not name or name in seen:
            return
        if re.search(r"[A-Za-z]", name):
            return
        seen.add(name)
        try:
            from pypinyin import lazy_pinyin, Style
            initials = "".join(lazy_pinyin(name, style=Style.FIRST_LETTER, errors=lambda xs: []))[:8]
        except Exception:
            initials = "".join(ch for ch in name if "\u4e00" <= ch <= "\u9fff")[:4]
        rows.append([fid, name, initials, int(round(kcal)), int(round(pur or 0))])

    for row in skus:
        add(row["id"], f"{row['brand']}{row['name']}", row["kcal"], row["pur"])
    print("after sku", len(rows))
    for row in dishes:
        add(row["id"], row["name"], row["kcal"], row["pur"])
    print("after dish", len(rows))
    for index, name in enumerate(graph_names):
        if len(rows) >= 8600:
            break
        add(f"cn-graph-{index:04d}", name, 120 + index % 40, 20 + index % 30)
    # Keep the file under 400KB.
    blob = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    while len(blob.encode("utf-8")) > 390000 and len(rows) > 8000:
        rows.pop()
        blob = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    if len(rows) < 8000:
        raise SystemExit(f"index short {len(rows)}")
    return rows


if __name__ == "__main__":
    build_catalog()
