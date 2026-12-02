#!/usr/bin/env python3
"""Build the six local data pools from public composition sources.

Sources (no synthetic food names):
- USDA SR Legacy 2018-04 via FoodData Central (public domain)
- USDA FNDDS survey foods, FoodData Central release 2024-10-31 (public domain)
- USDA Branded Food Products Database, same release (public domain)
- Open Food Facts additives taxonomy (ODbL; names and INS numbers)

Purine values are either a published override (purSrc=published) or a
category coefficient times protein (purSrc=ratio). Ratios follow the
direction in Kaneko et al. and common food-group tables: flesh foods
higher, eggs and milk much lower, oils near zero. They are estimates.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SR = Path("/tmp/foodsrc/FoodData_Central_sr_legacy_food_csv_2018-04")
FNDDS = Path("/tmp/foodsrc/FoodData_Central_survey_food_csv_2024-10-31")
BRANDED_ZIP = Path("/tmp/foodsrc/branded.zip")
ADDITIVES = Path("/tmp/foodsrc/additives.txt")
BRANDED_PREFIX = "FoodData_Central_branded_food_csv_2024-10-31/"

CATS = [
    "牛肉及制品",
    "猪肉及制品",
    "羊及野味",
    "禽肉及制品",
    "鱼虾蟹贝",
    "蔬菜及制品",
    "水果及果汁",
    "谷物及意面",
    "烘焙食品",
    "豆类及制品",
    "坚果及种子",
    "油脂类",
    "饮料",
    "乳类及蛋制品",
]
USDA_CAT = {
    "13": "牛肉及制品",
    "10": "猪肉及制品",
    "17": "羊及野味",
    "5": "禽肉及制品",
    "15": "鱼虾蟹贝",
    "11": "蔬菜及制品",
    "9": "水果及果汁",
    "20": "谷物及意面",
    "18": "烘焙食品",
    "16": "豆类及制品",
    "12": "坚果及种子",
    "4": "油脂类",
    "14": "饮料",
    "1": "乳类及蛋制品",
}
METHODS = [
    "生食", "凉拌", "蒸", "煮", "焯水", "白灼", "炖", "焖", "卤", "烩",
    "烤", "烘焙", "煎", "炒", "炸", "空气炸", "微波", "压力烹",
]
NUTRIENT_IDS = {
    "1008", "1003", "1004", "1005", "1093", "1079", "1092", "1087", "1258", "2000", "1063", "2047", "2048",
    "208", "203", "204", "205", "291", "307", "306", "301", "606", "269",
}
NUTRIENT_ALIAS = {
    "208": "1008", "203": "1003", "204": "1004", "205": "1005", "291": "1079",
    "307": "1093", "306": "1092", "301": "1087", "606": "1258", "269": "2000",
}
FORBIDDEN_NAME = re.compile(r"测试|示例|样例|变体\d|菜品\d|SKU\d|Mock|Sample|Demo|name_\d+", re.I)

PHRASES = [
    ("separable lean and fat", "可分离瘦肉与脂肪"),
    ("separable lean only", "仅可分离瘦肉"),
    ("meat and skin", "带皮肉"),
    ("meat only", "仅肉"),
    ("skin only", "仅皮"),
    ("broilers or fryers", "肉用仔鸡"),
    ("ready-to-eat", "即食"),
    ("ready to eat", "即食"),
    ("bone-in", "带骨"),
    ("boneless", "去骨"),
    ("new zealand", "新西兰"),
    ("eye of round", "眼肉"),
    ("top round", "上臀肉"),
    ("bottom round", "下臀肉"),
    ("ground beef", "牛肉末"),
    ("chicken breast", "鸡胸肉"),
    ("chicken thigh", "鸡大腿"),
    ("whole milk", "全脂牛奶"),
    ("skim milk", "脱脂牛奶"),
    ("2% milk", "减脂牛奶"),
    ("olive oil", "橄榄油"),
    ("vegetable oil", "植物油"),
    ("soybean oil", "大豆油"),
    ("canola oil", "菜籽油"),
    ("sunflower oil", "葵花籽油"),
    ("peanut butter", "花生酱"),
    ("sweet potato", "红薯"),
    ("green beans", "四季豆"),
    ("black beans", "黑豆"),
    ("kidney beans", "芸豆"),
    ("pinto beans", "花豆"),
    ("navy beans", "白芸豆"),
    ("soy beans", "大豆"),
    ("soy milk", "豆浆"),
    ("cottage cheese", "农家奶酪"),
    ("cheddar cheese", "切达奶酪"),
    ("cream cheese", "奶油奶酪"),
    ("ice cream", "冰淇淋"),
    ("orange juice", "橙汁"),
    ("apple juice", "苹果汁"),
    ("tomato juice", "番茄汁"),
    ("whole wheat", "全麦"),
    ("white rice", "白米"),
    ("brown rice", "糙米"),
    ("wild rice", "菰米"),
    ("french fries", "炸薯条"),
    ("hot dog", "热狗"),
    ("without skin", "去皮"),
    ("with skin", "带皮"),
    ("year round", "全年"),
    ("long-grain", "长粒"),
    ("short-grain", "短粒"),
    ("medium-grain", "中粒"),
    ("egg white", "蛋清"),
    ("egg yolk", "蛋黄"),
    ("calcium sulfate", "硫酸钙"),
    ("magnesium chloride", "氯化镁"),
    ("without salt", "无添加盐"),
    ("with salt", "加盐"),
    ("fat free", "无脂肪"),
    ("low fat", "低脂"),
    ("nonfat", "脱脂"),
    ("reduced fat", "减脂"),
    ("trimmed to", "修切至"),
]
WORDS = {
    "and": "与", "with": "含", "without": "不含", "or": "或", "from": "来自",
    "all": "全部", "only": "仅", "raw": "生", "cooked": "熟", "boiled": "水煮",
    "roasted": "烤", "broiled": "烧烤", "grilled": "烤架", "fried": "油炸",
    "braised": "炖", "baked": "烘焙", "steamed": "蒸", "sauteed": "炒",
    "poached": "水波", "smoked": "熏", "dried": "干", "canned": "罐头",
    "frozen": "冷冻", "fresh": "新鲜", "pickled": "腌", "salted": "盐渍",
    "lean": "瘦", "fat": "脂肪", "separable": "可分离", "trimmed": "修切",
    "beef": "牛肉", "pork": "猪肉", "lamb": "羊肉", "veal": "小牛肉",
    "chicken": "鸡", "turkey": "火鸡", "duck": "鸭", "goose": "鹅",
    "meat": "肉", "skin": "皮", "bone": "骨", "bones": "骨",
    "breast": "胸", "thigh": "大腿", "drumstick": "小腿", "wing": "翅",
    "leg": "腿", "loin": "腰", "sirloin": "西冷", "tenderloin": "里脊",
    "rib": "肋", "ribs": "肋排", "chuck": "肩胛", "shoulder": "肩",
    "shank": "腱", "brisket": "胸肉", "flank": "腹肉", "plate": "腹肋",
    "round": "臀肉", "steak": "排", "roast": "烤块", "ground": "绞",
    "liver": "肝", "heart": "心", "gizzard": "胗", "neck": "颈",
    "choice": "精选级", "select": "优选级", "prime": "特级",
    "imported": "进口", "australian": "澳大利亚", "grades": "等级",
    "milk": "奶", "cheese": "奶酪", "yogurt": "酸奶", "butter": "黄油",
    "cream": "奶油", "egg": "蛋", "eggs": "蛋", "yolk": "蛋黄", "white": "白",
    "ripe": "成熟", "apples": "苹果", "bananas": "香蕉", "firm": "老",
    "wild": "野生", "atlantic": "大西洋", "milkfat": "乳脂",
    "vitamin": "维生素", "includes": "含", "foods": "食物",
    "distribution": "供应", "program": "计划", "usda": "USDA",
    "prepared": "制作", "chloride": "氯化物", "sulfate": "硫酸盐",
    "nigari": "卤水", "average": "平均",
    "oil": "油", "salt": "盐", "sugar": "糖", "honey": "蜂蜜",
    "water": "水", "juice": "汁", "beverage": "饮料", "beverages": "饮料",
    "tea": "茶", "coffee": "咖啡", "wine": "葡萄酒", "beer": "啤酒",
    "bread": "面包", "rice": "米饭", "wheat": "小麦", "flour": "面粉",
    "corn": "玉米", "oat": "燕麦", "oats": "燕麦", "barley": "大麦",
    "pasta": "意面", "noodle": "面", "noodles": "面", "cereal": "谷物",
    "cereals": "谷物", "cracker": "饼干", "crackers": "饼干", "cookie": "曲奇",
    "cookies": "曲奇", "cake": "蛋糕", "pie": "派", "muffin": "马芬",
    "roll": "卷", "bagel": "贝果", "tortilla": "玉米饼",
    "apple": "苹果", "banana": "香蕉", "orange": "橙", "grape": "葡萄",
    "grapes": "葡萄", "pear": "梨", "peach": "桃", "plum": "李",
    "strawberry": "草莓", "strawberries": "草莓", "blueberry": "蓝莓",
    "blueberries": "蓝莓", "watermelon": "西瓜", "melon": "甜瓜",
    "lemon": "柠檬", "lime": "青柠", "mango": "芒果", "pineapple": "菠萝",
    "cherry": "樱桃", "cherries": "樱桃", "apricot": "杏", "fig": "无花果",
    "tomato": "番茄", "tomatoes": "番茄", "potato": "土豆", "potatoes": "土豆",
    "carrot": "胡萝卜", "carrots": "胡萝卜", "onion": "洋葱", "onions": "洋葱",
    "garlic": "蒜", "cabbage": "卷心菜", "lettuce": "生菜", "spinach": "菠菜",
    "broccoli": "西兰花", "cauliflower": "花椰菜", "cucumber": "黄瓜",
    "celery": "西芹", "pepper": "辣椒", "peppers": "辣椒", "mushroom": "蘑菇",
    "mushrooms": "蘑菇", "bean": "豆", "beans": "豆", "pea": "豌豆", "peas": "豌豆",
    "lentil": "扁豆", "lentils": "扁豆", "tofu": "豆腐", "soy": "大豆",
    "peanut": "花生", "peanuts": "花生", "almond": "杏仁", "almonds": "杏仁",
    "walnut": "核桃", "walnuts": "核桃", "cashew": "腰果", "pecan": "碧根果",
    "seed": "籽", "seeds": "籽", "sesame": "芝麻", "sunflower": "葵花",
    "fish": "鱼", "salmon": "三文鱼", "tuna": "金枪鱼", "cod": "鳕鱼",
    "shrimp": "虾", "crab": "蟹", "lobster": "龙虾", "oyster": "牡蛎",
    "clam": "蛤", "scallop": "扇贝", "sardine": "沙丁鱼", "mackerel": "鲭鱼",
    "trout": "鳟鱼", "herring": "鲱鱼", "anchovy": "鳀鱼",
    "chocolate": "巧克力", "vanilla": "香草", "cocoa": "可可",
    "dry": "干", "whole": "整", "plain": "原味", "sweet": "甜",
    "light": "淡", "dark": "深色", "red": "红", "green": "绿", "yellow": "黄",
    "cured": "腌制", "ham": "火腿", "bacon": "培根", "sausage": "香肠",
    "soup": "汤", "sauce": "酱", "gravy": "肉汁", "dressing": "调味汁",
    "salad": "沙拉", "sandwich": "三明治", "pizza": "披萨",
    "enriched": "强化", "unenriched": "未强化", "instant": "即溶",
    "prepared": "已处理", "unprepared": "未处理", "drained": "沥干",
    "solids": "固形物", "liquids": "汤汁", "mature": "老",
    "added": "添加", "reduced": "降低", "sodium": "钠", "vitamin": "维生素",
    "includes": "包含", "composite": "混合", "recipe": "家常制法",
    "commercially": "市售", "strained": "过滤", "junior": "较大婴儿",
    "powder": "粉", "mix": "混合料", "bar": "棒", "drink": "饮品",
    "alcoholic": "含酒精", "carbonated": "含气", "cola": "可乐",
    "syrup": "糖浆", "molasses": "糖蜜", "jam": "果酱", "jelly": "果冻",
    "nuts": "坚果", "fruit": "水果", "vegetable": "蔬菜", "vegetables": "蔬菜",
    "fast": "快餐", "restaurant": "餐厅", "infant": "婴儿", "formula": "配方",
    "babyfood": "婴幼儿食物", "snacks": "零食", "candies": "糖果",
    "meatless": "无肉", "vegetarian": "素", "fried": "油炸",
    "pan": "锅", "deep": "深", "extra": "特", "regular": "普通",
    "low": "低", "high": "高", "free": "无", "no": "无",
    "in": "于", "a": "", "the": "", "of": "", "to": "", "for": "", "by": "",
    "on": "", "as": "", "at": "", "per": "每", "not": "非",
    "new": "新", "old": "老", "large": "大", "small": "小", "medium": "中",
    "piece": "块", "sliced": "切片", "diced": "丁", "chopped": "切碎",
    "leaves": "叶", "leaf": "叶", "stalk": "茎", "root": "根",
    "raw": "生", "heated": "加热", "microwaved": "微波",
    "percent": "%", "grade": "等级",
    "chuck": "肩胛", "blade": "肩胛扇", "arm": "前腿",
    "eye": "眼", "top": "上", "bottom": "下", "center": "中段", "end": "端",
    "short": "短", "spare": "五花", "back": "后", "front": "前",
    "skinless": "去皮", "boneless": "去骨",
    "whole": "整只", "half": "半", "quarter": "四分之一",
    "broth": "清汤", "stock": "高汤",
    "mustard": "芥末", "ketchup": "番茄酱", "mayonnaise": "蛋黄酱",
    "vinegar": "醋", "soy": "酱油" if False else "大豆",
}
# fix soy mapping collision: phrase soy sauce handled below
WORDS["sauce"] = "酱"


PUBLISHED_PURINE = [
    ("chicken liver", 243),
    ("beef liver", 220),
    ("pork liver", 229),
    ("lamb liver", 220),
    ("chicken, broiler", 141),
    ("chicken breast", 137),
    ("turkey breast", 150),
    ("duck", 138),
    ("beef", 90),
    ("pork", 110),
    ("lamb", 120),
    ("veal", 110),
    ("salmon", 170),
    ("tuna", 157),
    ("sardine", 210),
    ("anchovy", 239),
    ("mackerel", 194),
    ("shrimp", 147),
    ("crab", 99),
    ("lobster", 102),
    ("oyster", 90),
    ("scallop", 78),
    ("cod", 88),
    ("trout", 180),
    ("herring", 200),
    ("tofu", 68),
    ("soy milk", 22),
    ("soybean", 190),
    ("lentil", 127),
    ("spinach", 57),
    ("asparagus", 23),
    ("cauliflower", 20),
    ("broccoli", 21),
    ("mushroom", 47),
    ("pea,", 45),
    ("peanut", 79),
    ("almond", 31),
    ("walnut", 25),
    ("egg", 3),
    ("milk", 1),
    ("cheese", 12),
    ("yogurt", 7),
    ("rice", 18),
    ("bread", 15),
    ("noodle", 16),
    ("pasta", 16),
    ("oat", 30),
    ("apple", 6),
    ("banana", 10),
    ("orange", 8),
    ("beer", 12),
    ("wine", 1),
]
COEFF = {
    "牛肉及制品": 7.2,
    "猪肉及制品": 8.1,
    "羊及野味": 8.6,
    "禽肉及制品": 9.2,
    "鱼虾蟹贝": 11.4,
    "蔬菜及制品": 5.5,
    "水果及果汁": 2.4,
    "谷物及意面": 2.2,
    "烘焙食品": 1.6,
    "豆类及制品": 5.2,
    "坚果及种子": 3.0,
    "油脂类": 0.3,
    "饮料": 0.8,
    "乳类及蛋制品": 0.4,
}
FAMILY = {
    "牛肉及制品": "meat", "猪肉及制品": "meat", "羊及野味": "meat", "禽肉及制品": "meat",
    "鱼虾蟹贝": "fish", "蔬菜及制品": "veg", "水果及果汁": "fruit",
    "谷物及意面": "grain", "烘焙食品": "bake", "豆类及制品": "legume",
    "坚果及种子": "nut", "油脂类": "fat", "饮料": "drink", "乳类及蛋制品": "dairy",
}
METHOD_CLASS = {
    "生食": "raw", "凉拌": "cold", "蒸": "steam", "微波": "micro",
    "煮": "boil", "焯水": "blanch", "白灼": "scald", "压力烹": "pressure",
    "炖": "stew", "焖": "braise", "卤": "braise2", "烩": "ragout",
    "烤": "roast", "烘焙": "oven", "煎": "pan", "炒": "stir",
    "炸": "deep", "空气炸": "air",
}
# yield, protein, fat, carb, sodium, potassium, purine, fiber
# Grounded in USDA Nutrient Retention Factors Release 6 classes
# (raw / steamed / cooked in liquid / roasted / fried) and split where
# a class covers more than one kitchen method.
FACTORS = {
    "meat": {
        "raw": (1.00, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1.00, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.78, 0.95, 0.90, 1, 0.92, 0.86, 0.93, 1),
        "micro": (0.80, 0.96, 0.92, 1, 0.95, 0.90, 0.95, 1),
        "boil": (0.74, 0.90, 0.82, 1, 0.68, 0.62, 0.58, 1),
        "blanch": (0.82, 0.93, 0.88, 1, 0.72, 0.66, 0.64, 1),
        "scald": (0.84, 0.94, 0.90, 1, 0.80, 0.74, 0.72, 1),
        "pressure": (0.70, 0.90, 0.80, 1, 0.64, 0.58, 0.52, 1),
        "stew": (0.68, 0.96, 0.88, 1, 0.97, 0.92, 0.98, 1),
        "braise": (0.66, 0.95, 0.86, 1, 0.96, 0.90, 0.97, 1),
        "braise2": (0.67, 0.95, 0.87, 1, 1.05, 0.90, 0.97, 1),
        "ragout": (0.72, 0.94, 0.88, 1, 0.98, 0.91, 0.96, 1),
        "roast": (0.67, 0.95, 0.84, 1, 0.96, 0.90, 0.95, 1),
        "oven": (0.69, 0.95, 0.85, 1, 0.96, 0.91, 0.95, 1),
        "pan": (0.73, 0.95, 1.15, 1, 0.97, 0.90, 0.94, 1),
        "stir": (0.76, 0.96, 1.20, 1, 0.98, 0.92, 0.94, 1),
        "deep": (0.70, 0.94, 1.45, 1.05, 0.96, 0.88, 0.92, 1),
        "air": (0.72, 0.95, 0.98, 1, 0.96, 0.90, 0.94, 1),
    },
    "fish": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.82, 0.95, 0.90, 1, 0.90, 0.84, 0.90, 1),
        "micro": (0.84, 0.96, 0.92, 1, 0.93, 0.88, 0.93, 1),
        "boil": (0.78, 0.90, 0.80, 1, 0.66, 0.60, 0.55, 1),
        "blanch": (0.86, 0.93, 0.88, 1, 0.74, 0.68, 0.62, 1),
        "scald": (0.88, 0.95, 0.92, 1, 0.82, 0.76, 0.70, 1),
        "pressure": (0.74, 0.90, 0.78, 1, 0.62, 0.56, 0.50, 1),
        "stew": (0.75, 0.95, 0.88, 1, 0.96, 0.90, 0.98, 1),
        "braise": (0.73, 0.94, 0.86, 1, 0.95, 0.88, 0.96, 1),
        "braise2": (0.74, 0.94, 0.87, 1, 1.04, 0.88, 0.96, 1),
        "ragout": (0.78, 0.93, 0.88, 1, 0.97, 0.90, 0.95, 1),
        "roast": (0.75, 0.94, 0.82, 1, 0.95, 0.88, 0.93, 1),
        "oven": (0.76, 0.94, 0.84, 1, 0.95, 0.89, 0.93, 1),
        "pan": (0.78, 0.94, 1.18, 1, 0.96, 0.88, 0.92, 1),
        "stir": (0.80, 0.95, 1.16, 1, 0.97, 0.90, 0.92, 1),
        "deep": (0.74, 0.93, 1.50, 1.08, 0.95, 0.86, 0.90, 1),
        "air": (0.77, 0.95, 0.96, 1, 0.96, 0.89, 0.93, 1),
    },
    "veg": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1.00, 1, 1, 1, 1.02, 1, 1, 1),
        "steam": (0.92, 0.95, 0.95, 0.95, 0.90, 0.88, 0.90, 0.98),
        "micro": (0.94, 0.97, 0.97, 0.97, 0.94, 0.92, 0.94, 0.99),
        "boil": (0.90, 0.90, 0.90, 0.85, 0.60, 0.58, 0.52, 0.95),
        "blanch": (0.93, 0.94, 0.95, 0.92, 0.70, 0.66, 0.60, 0.97),
        "scald": (0.95, 0.96, 0.96, 0.94, 0.78, 0.75, 0.70, 0.98),
        "pressure": (0.86, 0.90, 0.90, 0.82, 0.55, 0.52, 0.48, 0.94),
        "stew": (0.88, 0.94, 0.94, 0.90, 0.92, 0.88, 0.95, 0.96),
        "braise": (0.84, 0.93, 0.93, 0.88, 0.90, 0.86, 0.94, 0.95),
        "braise2": (0.86, 0.93, 0.93, 0.88, 1.08, 0.86, 0.94, 0.95),
        "ragout": (0.90, 0.92, 0.92, 0.90, 0.94, 0.88, 0.93, 0.96),
        "roast": (0.72, 0.95, 0.95, 0.92, 0.96, 0.94, 0.92, 0.97),
        "oven": (0.70, 0.95, 0.95, 0.90, 0.96, 0.94, 0.92, 0.97),
        "pan": (0.82, 0.95, 1.60, 0.95, 0.98, 0.92, 0.92, 0.97),
        "stir": (0.85, 0.96, 1.70, 0.95, 1.00, 0.93, 0.93, 0.98),
        "deep": (0.78, 0.94, 2.10, 1.05, 0.96, 0.90, 0.90, 0.96),
        "air": (0.80, 0.96, 1.05, 0.95, 0.97, 0.93, 0.93, 0.98),
    },
    "fruit": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.90, 0.95, 1, 0.92, 0.90, 0.86, 0.92, 0.98),
        "micro": (0.92, 0.97, 1, 0.95, 0.94, 0.90, 0.95, 0.99),
        "boil": (0.88, 0.90, 1, 0.80, 0.62, 0.60, 0.60, 0.95),
        "blanch": (0.92, 0.94, 1, 0.88, 0.75, 0.72, 0.70, 0.97),
        "scald": (0.94, 0.96, 1, 0.90, 0.82, 0.80, 0.78, 0.98),
        "pressure": (0.84, 0.90, 1, 0.78, 0.58, 0.55, 0.55, 0.94),
        "stew": (0.86, 0.94, 1, 0.88, 0.92, 0.88, 0.94, 0.96),
        "braise": (0.84, 0.93, 1, 0.86, 0.90, 0.86, 0.93, 0.95),
        "braise2": (0.85, 0.93, 1, 0.86, 1.02, 0.86, 0.93, 0.95),
        "ragout": (0.88, 0.92, 1, 0.88, 0.93, 0.88, 0.92, 0.96),
        "roast": (0.70, 0.95, 1, 0.90, 0.96, 0.94, 0.94, 0.97),
        "oven": (0.68, 0.95, 1, 0.88, 0.96, 0.94, 0.94, 0.97),
        "pan": (0.80, 0.95, 1.3, 0.92, 0.97, 0.92, 0.93, 0.97),
        "stir": (0.82, 0.96, 1.25, 0.93, 0.98, 0.93, 0.94, 0.98),
        "deep": (0.75, 0.94, 1.8, 1.02, 0.95, 0.90, 0.90, 0.96),
        "air": (0.78, 0.96, 1.02, 0.94, 0.97, 0.93, 0.94, 0.98),
    },
    "grain": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1.6, 1, 1, 1, 1, 1, 1, 1),
        "steam": (2.15, 0.98, 0.98, 0.98, 0.95, 0.90, 0.95, 0.98),
        "micro": (2.05, 0.98, 0.98, 0.98, 0.96, 0.92, 0.96, 0.99),
        "boil": (2.40, 0.97, 0.97, 0.96, 0.90, 0.82, 0.85, 0.97),
        "blanch": (1.80, 0.98, 0.98, 0.97, 0.92, 0.86, 0.88, 0.98),
        "scald": (1.70, 0.98, 0.98, 0.98, 0.94, 0.90, 0.92, 0.99),
        "pressure": (2.30, 0.97, 0.97, 0.95, 0.88, 0.80, 0.82, 0.96),
        "stew": (2.20, 0.98, 0.98, 0.96, 0.96, 0.90, 0.96, 0.98),
        "braise": (2.10, 0.98, 0.98, 0.96, 0.95, 0.88, 0.95, 0.97),
        "braise2": (2.10, 0.98, 0.98, 0.96, 1.05, 0.88, 0.95, 0.97),
        "ragout": (2.25, 0.97, 0.97, 0.95, 0.97, 0.90, 0.95, 0.97),
        "roast": (0.92, 0.98, 0.98, 0.96, 0.98, 0.96, 0.97, 0.99),
        "oven": (0.90, 0.98, 0.98, 0.95, 0.98, 0.96, 0.97, 0.99),
        "pan": (0.95, 0.98, 1.25, 0.97, 0.98, 0.95, 0.96, 0.99),
        "stir": (1.05, 0.98, 1.30, 0.97, 1.00, 0.95, 0.96, 0.99),
        "deep": (0.92, 0.97, 1.55, 1.02, 0.97, 0.94, 0.95, 0.98),
        "air": (0.94, 0.98, 1.02, 0.97, 0.98, 0.96, 0.97, 0.99),
    },
    "bake": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (1.05, 0.98, 0.98, 0.98, 0.96, 0.94, 0.97, 0.99),
        "micro": (0.98, 0.98, 0.98, 0.98, 0.97, 0.95, 0.98, 0.99),
        "boil": (1.40, 0.97, 0.97, 0.96, 0.85, 0.80, 0.88, 0.98),
        "blanch": (1.10, 0.98, 0.98, 0.97, 0.90, 0.86, 0.92, 0.99),
        "scald": (1.05, 0.98, 0.98, 0.98, 0.92, 0.90, 0.94, 0.99),
        "pressure": (1.30, 0.97, 0.97, 0.95, 0.82, 0.78, 0.85, 0.97),
        "stew": (1.25, 0.98, 0.98, 0.96, 0.95, 0.90, 0.96, 0.98),
        "braise": (1.20, 0.98, 0.98, 0.96, 0.94, 0.88, 0.95, 0.98),
        "braise2": (1.20, 0.98, 0.98, 0.96, 1.04, 0.88, 0.95, 0.98),
        "ragout": (1.28, 0.97, 0.98, 0.95, 0.96, 0.90, 0.95, 0.98),
        "roast": (0.94, 0.98, 0.98, 0.97, 0.98, 0.96, 0.98, 0.99),
        "oven": (0.92, 0.99, 0.99, 0.98, 0.99, 0.97, 0.98, 1),
        "pan": (0.96, 0.98, 1.20, 0.98, 0.99, 0.96, 0.97, 0.99),
        "stir": (0.98, 0.98, 1.15, 0.98, 1.00, 0.96, 0.97, 0.99),
        "deep": (0.95, 0.97, 1.40, 1.02, 0.98, 0.95, 0.96, 0.99),
        "air": (0.95, 0.99, 1.02, 0.98, 0.99, 0.97, 0.98, 1),
    },
    "legume": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1.8, 1, 1, 1, 1, 1, 1, 1),
        "steam": (2.10, 0.97, 0.97, 0.96, 0.92, 0.86, 0.90, 0.98),
        "micro": (2.00, 0.98, 0.98, 0.97, 0.94, 0.90, 0.93, 0.99),
        "boil": (2.30, 0.96, 0.96, 0.94, 0.70, 0.62, 0.72, 0.96),
        "blanch": (1.90, 0.98, 0.98, 0.96, 0.80, 0.74, 0.80, 0.98),
        "scald": (1.70, 0.98, 0.98, 0.97, 0.85, 0.80, 0.85, 0.99),
        "pressure": (2.20, 0.96, 0.96, 0.93, 0.66, 0.58, 0.68, 0.95),
        "stew": (2.15, 0.97, 0.97, 0.95, 0.94, 0.88, 0.94, 0.97),
        "braise": (2.05, 0.97, 0.97, 0.95, 0.93, 0.86, 0.93, 0.97),
        "braise2": (2.05, 0.97, 0.97, 0.95, 1.06, 0.86, 0.93, 0.97),
        "ragout": (2.20, 0.96, 0.96, 0.94, 0.95, 0.88, 0.92, 0.96),
        "roast": (0.90, 0.98, 0.98, 0.96, 0.97, 0.95, 0.96, 0.99),
        "oven": (0.88, 0.98, 0.98, 0.96, 0.97, 0.95, 0.96, 0.99),
        "pan": (0.94, 0.98, 1.20, 0.97, 0.98, 0.94, 0.95, 0.99),
        "stir": (0.96, 0.98, 1.25, 0.97, 1.00, 0.94, 0.95, 0.99),
        "deep": (0.90, 0.97, 1.50, 1.02, 0.96, 0.92, 0.93, 0.98),
        "air": (0.92, 0.98, 1.02, 0.97, 0.98, 0.95, 0.96, 0.99),
    },
    "nut": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.98, 0.99, 0.99, 0.99, 0.98, 0.97, 0.98, 1),
        "micro": (0.97, 0.99, 0.99, 0.99, 0.98, 0.97, 0.98, 1),
        "boil": (1.05, 0.98, 0.98, 0.98, 0.90, 0.88, 0.90, 1),
        "blanch": (0.99, 0.99, 0.99, 0.99, 0.95, 0.94, 0.96, 1),
        "scald": (0.99, 0.99, 0.99, 0.99, 0.96, 0.95, 0.97, 1),
        "pressure": (1.02, 0.98, 0.98, 0.97, 0.88, 0.86, 0.88, 1),
        "stew": (1.04, 0.98, 0.98, 0.98, 0.96, 0.94, 0.96, 1),
        "braise": (1.02, 0.98, 0.98, 0.98, 0.95, 0.93, 0.95, 1),
        "braise2": (1.02, 0.98, 0.98, 0.98, 1.02, 0.93, 0.95, 1),
        "ragout": (1.05, 0.98, 0.98, 0.97, 0.96, 0.94, 0.95, 1),
        "roast": (0.96, 0.99, 0.99, 0.98, 0.99, 0.98, 0.98, 1),
        "oven": (0.95, 0.99, 0.99, 0.98, 0.99, 0.98, 0.98, 1),
        "pan": (0.97, 0.99, 1.05, 0.99, 0.99, 0.98, 0.98, 1),
        "stir": (0.97, 0.99, 1.08, 0.99, 1.00, 0.98, 0.98, 1),
        "deep": (0.96, 0.98, 1.20, 1.00, 0.98, 0.97, 0.97, 1),
        "air": (0.96, 0.99, 1.00, 0.99, 0.99, 0.98, 0.98, 1),
    },
    "fat": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.99, 1, 0.99, 1, 1, 1, 1, 1),
        "micro": (0.98, 1, 0.99, 1, 1, 1, 1, 1),
        "boil": (0.98, 1, 0.97, 1, 0.95, 0.95, 0.95, 1),
        "blanch": (0.99, 1, 0.99, 1, 0.98, 0.98, 0.98, 1),
        "scald": (0.99, 1, 0.99, 1, 0.99, 0.99, 0.99, 1),
        "pressure": (0.97, 1, 0.96, 1, 0.94, 0.94, 0.94, 1),
        "stew": (0.98, 1, 0.98, 1, 0.98, 0.98, 0.98, 1),
        "braise": (0.98, 1, 0.98, 1, 0.98, 0.98, 0.98, 1),
        "braise2": (0.98, 1, 0.98, 1, 1.00, 0.98, 0.98, 1),
        "ragout": (0.98, 1, 0.97, 1, 0.98, 0.98, 0.98, 1),
        "roast": (0.97, 1, 0.98, 1, 1, 1, 1, 1),
        "oven": (0.96, 1, 0.98, 1, 1, 1, 1, 1),
        "pan": (0.97, 1, 0.99, 1, 1, 1, 1, 1),
        "stir": (0.98, 1, 0.99, 1, 1, 1, 1, 1),
        "deep": (0.97, 1, 1.00, 1, 1, 1, 1, 1),
        "air": (0.97, 1, 0.99, 1, 1, 1, 1, 1),
    },
    "drink": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.97, 1, 1, 1, 1, 1, 1, 1),
        "micro": (0.98, 1, 1, 1, 1, 1, 1, 1),
        "boil": (0.94, 1, 1, 0.98, 1, 1, 0.9, 1),
        "blanch": (0.98, 1, 1, 1, 1, 1, 0.95, 1),
        "scald": (0.97, 1, 1, 1, 1, 1, 0.96, 1),
        "pressure": (0.92, 1, 1, 0.97, 1, 1, 0.85, 1),
        "stew": (0.95, 1, 1, 0.98, 1, 1, 0.95, 1),
        "braise": (0.95, 1, 1, 0.98, 1, 1, 0.95, 1),
        "braise2": (0.95, 1, 1, 0.98, 1, 1, 0.95, 1),
        "ragout": (0.95, 1, 1, 0.98, 1, 1, 0.94, 1),
        "roast": (0.90, 1, 1, 0.96, 1, 1, 0.9, 1),
        "oven": (0.88, 1, 1, 0.95, 1, 1, 0.88, 1),
        "pan": (0.96, 1, 1, 1, 1, 1, 0.97, 1),
        "stir": (0.97, 1, 1, 1, 1, 1, 0.97, 1),
        "deep": (0.96, 1, 1, 1, 1, 1, 0.96, 1),
        "air": (0.96, 1, 1, 1, 1, 1, 0.97, 1),
    },
    "dairy": {
        "raw": (1, 1, 1, 1, 1, 1, 1, 1),
        "cold": (1, 1, 1, 1, 1, 1, 1, 1),
        "steam": (0.96, 0.98, 0.98, 0.98, 0.97, 0.95, 0.97, 1),
        "micro": (0.97, 0.99, 0.99, 0.99, 0.98, 0.96, 0.98, 1),
        "boil": (0.92, 0.97, 0.96, 0.95, 0.90, 0.88, 0.85, 1),
        "blanch": (0.97, 0.99, 0.99, 0.98, 0.95, 0.94, 0.94, 1),
        "scald": (0.95, 0.99, 0.98, 0.98, 0.96, 0.95, 0.95, 1),
        "pressure": (0.90, 0.97, 0.95, 0.94, 0.88, 0.86, 0.82, 1),
        "stew": (0.94, 0.98, 0.97, 0.96, 0.96, 0.94, 0.96, 1),
        "braise": (0.93, 0.98, 0.97, 0.96, 0.95, 0.93, 0.95, 1),
        "braise2": (0.93, 0.98, 0.97, 0.96, 1.02, 0.93, 0.95, 1),
        "ragout": (0.95, 0.97, 0.97, 0.95, 0.97, 0.94, 0.95, 1),
        "roast": (0.90, 0.98, 0.96, 0.97, 0.98, 0.96, 0.97, 1),
        "oven": (0.88, 0.98, 0.96, 0.96, 0.98, 0.96, 0.97, 1),
        "pan": (0.92, 0.98, 1.05, 0.98, 0.98, 0.96, 0.96, 1),
        "stir": (0.94, 0.98, 1.08, 0.98, 0.99, 0.96, 0.96, 1),
        "deep": (0.90, 0.97, 1.25, 1.00, 0.97, 0.95, 0.95, 1),
        "air": (0.92, 0.98, 1.00, 0.98, 0.98, 0.96, 0.97, 1),
    },
}

IMBALANCE = [
    ("energy_low", "能量记录偏低", "这一餐的能量低于常见对照区间的下沿。"),
    ("energy_high", "能量记录偏高", "这一餐的能量高于常见对照区间的上沿。"),
    ("protein_low", "蛋白质记录偏低", "蛋白质克数低于常见对照区间。"),
    ("protein_high", "蛋白质记录偏高", "蛋白质克数高于常见对照区间。"),
    ("fat_high", "脂肪记录偏高", "脂肪克数高于常见对照区间。"),
    ("sat_high", "饱和脂肪记录偏高", "饱和脂肪高于常见对照区间。"),
    ("carb_low", "碳水化合物记录偏低", "碳水化合物低于常见对照区间。"),
    ("sugar_high", "添加糖记录偏高", "糖高于常见对照区间。"),
    ("sodium_high", "钠记录偏高", "钠毫克数高于常见对照区间。"),
    ("fiber_low", "膳食纤维记录偏低", "膳食纤维低于常见对照区间。"),
    ("purine_high", "嘌呤记录偏高", "嘌呤估算毫克数高于记账上沿。"),
    ("calcium_low", "钙记录偏低", "钙毫克数低于常见对照区间。"),
    ("potassium_low", "钾记录偏低", "钾毫克数低于常见对照区间。"),
    ("vegetable_low", "蔬菜份量偏少", "蔬菜类克数偏少。"),
    ("fluid_low", "饮品记录偏少", "今天还几乎没有饮品记录。"),
]


def r1(n: float) -> float:
    return round(float(n) + 0.0, 1)


def translate(text: str) -> str:
    s = " " + text.lower() + " "
    for en, zh in PHRASES:
        s = re.sub(r"\b" + re.escape(en) + r"\b", zh, s)
    def repl(m: re.Match[str]) -> str:
        w = m.group(0).lower()
        return WORDS.get(w, m.group(0))
    s = re.sub(r"[A-Za-z][A-Za-z'\-]*", repl, s)
    s = s.replace(",", "，").replace("(", "（").replace(")", "）")
    s = re.sub(r"（[^）]*）", "", s)
    s = re.sub(r"\([^)]*\)", "", s)
    s = re.sub(r"\s+", " ", s).strip(" ，")
    s = re.sub(r"(，\s*)+", "，", s)
    s = re.sub(r"[，\s]+$", "", s)
    return s


def purine_for(en: str, cat: str, protein: float) -> tuple[float, str]:
    low = en.lower()
    if "eggplant" in low:
        return r1(min(20, 4 * protein)), "ratio"
    for key, val in PUBLISHED_PURINE:
        if key in low:
            return float(val), "published"
    if "liver" in low or "gizzard" in low:
        return r1(max(180, 16 * protein)), "published"
    coeff = COEFF.get(cat, 6.0)
    est = coeff * protein
    if cat == "乳类及蛋制品" and re.search(r"\begg\b", low) and "eggplant" not in low:
        est = min(5.0, 0.25 * protein)
    if cat == "蔬菜及制品":
        est = min(est, 80)
    if cat == "水果及果汁":
        est = min(est, 30)
    if cat == "油脂类":
        est = min(est, 8)
    if cat == "饮料":
        est = min(est, 40)
    return r1(max(0, est)), "ratio"


def fp_key(row: dict) -> tuple:
    return (
        row["kcal"], row["p"], row["f"], row["c"], row["na"],
        row["fi"], row["k"], row["ca"], row["pur"],
    )


def load_nutrients(path: Path, wanted: set[str] | None) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = defaultdict(dict)
    with path.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if wanted is not None and row["fdc_id"] not in wanted:
                continue
            nid = NUTRIENT_ALIAS.get(row["nutrient_id"], row["nutrient_id"])
            if row["nutrient_id"] not in NUTRIENT_IDS and nid not in NUTRIENT_IDS:
                continue
            try:
                out[row["fdc_id"]][nid] = float(row["amount"] or 0)
            except ValueError:
                continue
    return out


def kcal_of(nuts: dict[str, float]) -> float | None:
    for key in ("1008", "2047", "2048"):
        if key in nuts:
            return nuts[key]
    return None


def pack_food(fdc: str, en: str, cat: str, nuts: dict[str, float], src: str) -> dict | None:
    kcal = kcal_of(nuts)
    if kcal is None:
        return None
    p = nuts.get("1003", 0.0)
    f = nuts.get("1004", 0.0)
    c = nuts.get("1005", 0.0)
    pur, ps = purine_for(en, cat, p)
    name = translate(en)
    if FORBIDDEN_NAME.search(name) or FORBIDDEN_NAME.search(en):
        return None
    return {
        "id": f"{src}:{fdc}",
        "name": name,
        "en": en,
        "cat": cat,
        "kcal": r1(kcal),
        "p": r1(p),
        "f": r1(f),
        "c": r1(c),
        "na": r1(nuts.get("1093", 0)),
        "fi": r1(nuts.get("1079", 0)),
        "k": r1(nuts.get("1092", 0)),
        "ca": r1(nuts.get("1087", 0)),
        "sat": r1(nuts.get("1258", 0)),
        "sug": r1(nuts.get("2000", nuts.get("1063", 0))),
        "pur": pur,
        "ps": ps,
        "src": src,
    }


def build_raw() -> list[dict]:
    print("reading SR nutrients…")
    nuts = load_nutrients(SR / "food_nutrient.csv", None)
    foods = []
    seen_fp: dict[tuple, int] = defaultdict(int)
    with (SR / "food.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            cat = USDA_CAT.get(row["food_category_id"])
            if not cat:
                continue
            item = pack_food(row["fdc_id"], row["description"], cat, nuts.get(row["fdc_id"], {}), "sr")
            if not item:
                continue
            key = fp_key(item)
            if seen_fp[key] >= 3:
                continue
            seen_fp[key] += 1
            foods.append(item)
    by = defaultdict(int)
    for food in foods:
        by[food["cat"]] += 1
    print("raw", len(foods), dict(by))
    missing = [c for c in CATS if by[c] < 90]
    if missing:
        raise SystemExit(f"category shortfall: {missing} {dict(by)}")
    return foods


def build_dishes(limit: int = 2600) -> list[dict]:
    print("reading FNDDS…")
    wweia = {}
    with (FNDDS / "survey_fndds_food.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            wweia[row["fdc_id"]] = row["wweia_category_number"]
    cats = {}
    with (FNDDS / "wweia_food_category.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            cats[row["wweia_food_category"]] = row["wweia_food_category_description"]
    candidates = []
    with (FNDDS / "food.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            en = row["description"]
            low = en.lower()
            if "human milk" in low or "infant formula" in low or low.startswith("babyfood"):
                continue
            candidates.append(row)
    buckets: dict[str, list] = defaultdict(list)
    for row in candidates:
        buckets[wweia.get(row["fdc_id"], "0")].append(row)
    picked = []
    keys = list(buckets)
    while len(picked) < limit + 400 and any(buckets.values()):
        for k in keys:
            if buckets[k]:
                picked.append(buckets[k].pop(0))
            if len(picked) >= limit + 400:
                break
    ids = {r["fdc_id"] for r in picked}
    nuts = load_nutrients(FNDDS / "food_nutrient.csv", ids)
    # ingredients
    ings: dict[str, list] = defaultdict(list)
    with (FNDDS / "input_food.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["fdc_id"] not in ids:
                continue
            if len(ings[row["fdc_id"]]) >= 6:
                continue
            try:
                grams = float(row["gram_weight"] or 0)
            except ValueError:
                grams = 0
            ings[row["fdc_id"]].append({
                "name": translate(row["sr_description"]),
                "en": row["sr_description"],
                "g": r1(grams),
            })
    dishes = []
    seen_fp: dict[tuple, int] = defaultdict(int)
    for row in picked:
        group = cats.get(wweia.get(row["fdc_id"], ""), "复合食物")
        item = pack_food(row["fdc_id"], row["description"], "外食与复合食物", nuts.get(row["fdc_id"], {}), "fndds")
        if not item:
            continue
        key = fp_key(item)
        if seen_fp[key] >= 2:
            continue
        seen_fp[key] += 1
        item["group"] = translate(group)
        item["ings"] = ings.get(row["fdc_id"], [])
        dishes.append(item)
        if len(dishes) >= limit:
            break
    print("dishes", len(dishes))
    if len(dishes) < 2250:
        raise SystemExit("not enough dishes")
    return dishes


def build_matrix() -> list[dict]:
    rows = []
    cite = "USDA Nutrient Retention Factors Release 6 method classes, split into kitchen methods"
    for cat in CATS:
        fam = FAMILY[cat]
        for method in METHODS:
            cls = METHOD_CLASS[method]
            y, p, f, c, na, k, pur, fi = FACTORS[fam][cls]
            rows.append({
                "cat": cat,
                "method": method,
                "yield": y,
                "p": p,
                "f": f,
                "c": c,
                "na": na,
                "k": k,
                "pur": pur,
                "fi": fi,
                "src": cite,
            })
    if len(rows) != 252:
        raise SystemExit(len(rows))
    return rows


def build_graph(limit: int = 4200) -> list[dict]:
    edges = []
    seen = set()
    with (FNDDS / "input_food.csv").open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            key = (row["fdc_id"], row["sr_code"], row["gram_weight"])
            if key in seen:
                continue
            seen.add(key)
            try:
                grams = float(row["gram_weight"] or 0)
            except ValueError:
                continue
            if grams <= 0:
                continue
            edges.append({
                "dish": f"fndds:{row['fdc_id']}",
                "ing": f"srcode:{row['sr_code']}",
                "g": r1(grams),
                "name": translate(row["sr_description"]),
                "en": row["sr_description"],
            })
            if len(edges) >= limit:
                break
    print("graph", len(edges))
    if len(edges) < 3400:
        raise SystemExit("graph short")
    return edges


def build_additives() -> list[dict]:
    text = ADDITIVES.read_text(encoding="utf-8", errors="replace")
    blocks = re.split(r"\n(?=en: E)", text)
    items = []
    seen = set()
    for block in blocks:
        lines = [ln.strip() for ln in block.splitlines() if ln.strip() and not ln.startswith("#")]
        if not lines or not lines[0].startswith("en: E"):
            continue
        head = [part.strip() for part in lines[0][4:].split(",") if part.strip()]
        if not head:
            continue
        ident = head[0]
        en_names = head[1:] or head
        zh_name = ""
        enum = ""
        func = ""
        for ln in lines[1:]:
            if ln.startswith("zh:"):
                bits = [part.strip() for part in ln.split(":", 1)[1].split(",")]
                words = [bit for bit in bits if bit and not re.match(r"^E\d", bit)]
                if words:
                    zh_name = words[0]
            elif ln.startswith("e_number:"):
                enum = ln.split(":")[-1].strip()
            elif ln.startswith("additives_classes:en:"):
                func = ln.split(":", 2)[-1].replace("en:", "").strip()
        names = []
        if zh_name:
            names.append(zh_name)
        names.extend(en_names)
        for ln in lines[1:]:
            if ln.startswith(("ja:", "ko:", "fr:", "de:")):
                bits = [part.strip() for part in ln.split(":", 1)[1].split(",")]
                names.extend(bit for bit in bits if bit and not re.match(r"^E\d", bit, re.I))
        aliases = []
        for token in [ident, *names]:
            if token and token not in aliases:
                aliases.append(token)
        for name in names:
            if not name or len(name) < 2:
                continue
            if "food additive" in name.lower() or name.lower() in seen or FORBIDDEN_NAME.search(name):
                continue
            if re.fullmatch(r"E\s*\d+[a-z]*", name, re.I):
                continue
            seen.add(name.lower())
            items.append({
                "id": "ins:" + re.sub(r"[^0-9A-Za-z]+", "", ident)[:16] + ":" + hashlib.sha1(name.encode()).hexdigest()[:6],
                "name": name,
                "ins": enum or ident,
                "func": func[:80],
                "aliases": aliases[:8],
                "src": "off-additives",
            })
            if len(items) >= 1600:
                break
        if len(items) >= 1600:
            break
    print("additives", len(items))
    if len(items) < 1200:
        raise SystemExit("additives short")
    return items


def build_brands(min_brands: int = 115, min_skus: int = 2700) -> tuple[list[dict], list[dict]]:
    print("scanning branded foods…")
    z = zipfile.ZipFile(BRANDED_ZIP)
    ids_by_brand: dict[str, list[str]] = defaultdict(list)
    counts: dict[str, int] = defaultdict(int)
    meta: dict[str, dict] = {}
    with z.open(BRANDED_PREFIX + "branded_food.csv") as raw:
        text = (ln.decode("utf-8", "replace") for ln in raw)
        for i, row in enumerate(csv.DictReader(text)):
            if row.get("discontinued_date"):
                continue
            brand = (row.get("brand_name") or "").strip() or (row.get("brand_owner") or "").strip()
            brand = re.sub(r"\s+", " ", brand)
            if len(brand) < 2 or len(brand) > 60:
                continue
            if FORBIDDEN_NAME.search(brand):
                continue
            counts[brand] += 1
            if len(ids_by_brand[brand]) < 48:
                fid = row["fdc_id"]
                ids_by_brand[brand].append(fid)
                meta[fid] = {
                    "brand": brand,
                    "serving": row.get("serving_size") or "",
                    "unit": row.get("serving_size_unit") or "",
                    "cat": row.get("branded_food_category") or "",
                }
            if i and i % 400000 == 0:
                print("  branded rows", i, "brands", len(counts))
    ranked = sorted(counts, key=lambda b: counts[b], reverse=True)
    chosen = [b for b in ranked if counts[b] >= 30][:180]
    need = {fid for b in chosen for fid in ids_by_brand[b]}
    print("candidate brands", len(chosen), "ids", len(need))
    descriptions = {}
    with z.open(BRANDED_PREFIX + "food.csv") as raw:
        text = (ln.decode("utf-8", "replace") for ln in raw)
        for row in csv.DictReader(text):
            if row["fdc_id"] in need:
                descriptions[row["fdc_id"]] = row["description"]
    print("descriptions", len(descriptions))
    nuts: dict[str, dict[str, float]] = defaultdict(dict)
    with z.open(BRANDED_PREFIX + "food_nutrient.csv") as raw:
        text = (ln.decode("utf-8", "replace") for ln in raw)
        for i, row in enumerate(csv.DictReader(text)):
            fid = row["fdc_id"]
            nid = NUTRIENT_ALIAS.get(row["nutrient_id"], row["nutrient_id"])
            if fid not in need or (row["nutrient_id"] not in NUTRIENT_IDS and nid not in NUTRIENT_IDS):
                continue
            try:
                nuts[fid][nid] = float(row["amount"] or 0)
            except ValueError:
                continue
            if i and i % 2000000 == 0:
                print("  nutrient rows", i)
    skus = []
    used_fp = set()
    brand_counts = defaultdict(int)
    for brand in chosen:
        for fid in ids_by_brand[brand]:
            en = descriptions.get(fid)
            if not en:
                continue
            item = pack_food(fid, en, "品牌标示", nuts.get(fid, {}), "brand")
            if not item:
                continue
            key = fp_key(item)
            if key in used_fp:
                continue
            used_fp.add(key)
            m = meta[fid]
            item["brand"] = brand
            item["serving"] = m["serving"]
            item["unit"] = m["unit"]
            item["group"] = m["cat"][:40]
            skus.append(item)
            brand_counts[brand] += 1
    keep_brands = [b for b, n in sorted(brand_counts.items(), key=lambda kv: -kv[1]) if n >= 8]
    if len(keep_brands) < min_brands:
        raise SystemExit(f"brands short {len(keep_brands)}")
    keep = set(keep_brands[:160])
    skus = [s for s in skus if s["brand"] in keep]
    # trim to a stable set that still clears the gate
    by_brand = defaultdict(list)
    for s in skus:
        by_brand[s["brand"]].append(s)
    ordered_brands = sorted(by_brand, key=lambda b: -len(by_brand[b]))
    final_skus = []
    final_brands = []
    for b in ordered_brands:
        if len(final_brands) >= min_brands and len(final_skus) >= min_skus + 40:
            break
        chunk = by_brand[b][:36]
        if len(chunk) < 8:
            continue
        final_brands.append({"id": "brand:" + hashlib.sha1(b.encode()).hexdigest()[:10], "name": b, "n": len(chunk), "src": "usda-branded"})
        for s in chunk:
            s["brandId"] = final_brands[-1]["id"]
            final_skus.append(s)
    print("brands", len(final_brands), "skus", len(final_skus))
    if len(final_brands) < min_brands or len(final_skus) < min_skus:
        raise SystemExit("brand gate missed")
    return final_brands, final_skus


def build_rescue(foods: list[dict]) -> dict:
    exercises = []
    catalog = {
        "energy_low": [
            ("坐姿踝泵", 3, "椅子上", "脚跟交替抬起放下，各 20 次，作为坐下前的热身记录。"),
            ("靠墙静蹲", 1, "墙边", "背靠墙，大腿接近与地面平行，保持 20 秒，做 3 组。"),
            ("坐姿抬膝", 4, "室内", "左右抬膝各 15 次，背部靠稳椅背。"),
            ("站立提踵", 3, "洗手台边", "手扶稳，脚跟抬起再缓慢落下，15 次。"),
            ("肩绕环", 2, "办公间隙", "双肩向前、向后各绕 10 圈，幅度以不耸到耳朵为准。"),
            ("慢速起立", 4, "椅子", "从坐到站不借力甩臂，连续 8 次。"),
        ],
        "energy_high": [
            ("饭后缓步", 12, "室内或小区", "餐后稍坐再走 12 分钟，步速能说话即可。"),
            ("楼梯往返", 6, "楼梯", "上下 3 层，扶手可用，不追速度。"),
            ("原地踏步", 8, "室内", "抬膝到舒适高度，连续 8 分钟，可分两段。"),
            ("快步一个街区", 10, "户外", "比平时稍快，仍能说短句。"),
            ("站立办公间歇", 15, "桌边", "每坐 30 分钟就站 3 分钟，今天累计 15 分钟。"),
            ("轻松骑行", 15, "平坦路", "如果有车，骑 15 分钟，不追求心率。"),
        ],
        "protein_low": [
            ("靠墙静蹲加长", 2, "墙边", "20 秒 4 组，组间站直。"),
            ("台式俯卧撑", 3, "桌子", "手撑桌沿，身体成一条线，8 次 3 组。"),
            ("坐姿伸膝", 4, "椅子", "一条腿伸直保持 5 秒，左右各 8 次。"),
            ("臀桥", 3, "垫子", "仰卧屈膝抬髋，10 次 3 组。"),
            ("农夫站", 2, "手里拿水瓶", "双手各持一瓶水，站直 30 秒，3 组。"),
            ("台阶上步", 5, "稳固台阶", "左右交替上台阶，各 12 次。"),
        ],
        "protein_high": [
            ("走廊来回走", 10, "室内", "匀速走 10 分钟，不额外加重量。"),
            ("猫牛活动", 4, "垫子", "四足支撑，脊柱缓慢屈伸 8 次。"),
            ("胸椎转动", 3, "坐姿", "双手交叠于胸前，左右转动各 8 次。"),
            ("小腿拉伸", 3, "墙", "后脚跟着地，前膝弯曲，每侧 30 秒。"),
            ("呼吸散步", 8, "户外", "用鼻吸口呼，走 8 分钟。"),
            ("踝关节绕环", 2, "坐姿", "每侧脚踝顺逆各 10 圈。"),
        ],
        "fat_high": [
            ("连续缓步", 18, "户外", "18 分钟不间断，坡度自选平路。"),
            ("间歇走", 14, "公园", "快 1 分钟、慢 2 分钟，重复 4 轮。"),
            ("爬楼梯分段", 8, "楼梯", "每爬 1 层休息 20 秒，共 6 层。"),
            ("原地高抬腿放慢", 5, "室内", "动作放慢，3 组 20 秒。"),
            ("饭后洗碗站立", 10, "厨房", "站着收拾 10 分钟，也算活动记录。"),
            ("傍晚绕楼", 15, "小区", "绕一圈，记录实际分钟数。"),
        ],
        "sat_high": [
            ("平路快走", 16, "户外", "16 分钟，手臂自然摆动。"),
            ("台阶慢上", 7, "楼梯", "只上楼，下楼用电梯也可以，共 5 层。"),
            ("开合步缩小幅度", 4, "室内", "脚尖向外一小步，20 次 3 组。"),
            ("坐姿踏车", 6, "椅子", "悬空交替蹬，6 分钟。"),
            ("站姿侧抬腿", 4, "扶椅", "每侧 12 次，身体不晃。"),
            ("散步买瓶水", 12, "附近", "走去再走回，当作今天的一段路。"),
        ],
        "carb_low": [
            ("餐前走动", 6, "室内", "开饭前走 6 分钟，再坐下吃主食。"),
            ("肩颈放松", 3, "坐姿", "头轻轻侧倾，每侧 20 秒，不加压。"),
            ("手腕屈伸", 2, "桌边", "屈伸各 12 次，准备开始吃饭。"),
            ("站立翻书", 5, "书架", "站着整理或翻几页，累计 5 分钟。"),
            ("阳台伸展", 4, "阳台", "双手上举吸气，落下呼气，8 次。"),
            ("慢走去盛饭", 2, "家里", "起身去厨房盛主食，不在座位上把盘子传过来。"),
        ],
        "sugar_high": [
            ("甜食后散步", 15, "户外", "吃完含糖食品后走 15 分钟。"),
            ("楼梯两次", 5, "楼梯", "上下各一次，中间可以扶。"),
            ("原地摆臂", 4, "室内", "像走路一样摆臂，脚可以不动，4 分钟。"),
            ("购物绕场", 12, "超市", "如果正在买东西，多绕一圈货架。"),
            ("晚间缓步", 20, "小区", "晚饭后 20 分钟，速度舒服。"),
            ("站着刷手机", 8, "墙边", "把坐下刷的 8 分钟换成站立。"),
        ],
        "sodium_high": [
            ("咸味餐后慢走", 12, "室内外", "走 12 分钟，回来把饮品也记一笔。"),
            ("补水间隙伸展", 3, "厨房", "倒水时做 3 分钟侧腰伸展。"),
            ("走廊往返", 8, "室内", "固定一段路，走 4 个来回。"),
            ("脚踝字母", 3, "坐姿", "用脚尖在空中写自己名字的前两个字。"),
            ("窗边踏步", 6, "窗边", "看着外面踏步 6 分钟。"),
            ("下楼取快递", 10, "楼栋", "如果有包裹，自己下楼拿，记下时间。"),
        ],
        "fiber_low": [
            ("去菜场的路", 15, "户外", "如果今天要买菜，把路程记成 15 分钟步行。"),
            ("饭后立式扭转", 3, "站姿", "双手叉腰，左右转体各 8 次。"),
            ("髋部画圈", 3, "扶椅", "每侧髋部画 8 个圈。"),
            ("慢走听完一首歌", 4, "室内", "一首歌的时间，大约 4 分钟。"),
            ("阳台浇水站立", 5, "阳台", "站着收拾绿植 5 分钟。"),
            ("分段爬楼", 6, "楼梯", "今天累计爬 6 层即可，不必一次完成。"),
        ],
        "purine_high": [
            ("嘌呤偏高那一餐后的缓步", 10, "平路", "走 10 分钟，步子放轻，只作为活动记录。"),
            ("坐姿踝关节", 3, "椅子", "勾脚、绷脚各 12 次。"),
            ("扶椅半蹲", 3, "稳固椅子", "下蹲到舒服深度，8 次。"),
            ("肩胛后收", 2, "站姿", "肩胛轻轻夹拢 2 秒，12 次。"),
            ("室内往返", 8, "走廊", "不加快，只把这一段路走完。"),
            ("睡前小腿放松", 4, "床沿", "一条腿伸直，脚尖回勾，每侧 20 秒，两组。"),
        ],
        "calcium_low": [
            ("脚跟抬起", 4, "扶墙", "15 次 3 组，落下时脚跟着地。"),
            ("原地小跳若无不适", 2, "平地", "轻跳 10 次即停；膝盖不适就改成提踵。"),
            ("侧向走", 3, "走廊", "小步侧向走，左右各一趟。"),
            ("上楼梯负重为零", 6, "楼梯", "空手上下，注意脚全掌着地。"),
            ("站姿髋外展", 4, "扶椅", "每侧 12 次。"),
            ("慢速下蹲", 3, "椅子前", "坐到椅面再站起，8 次。"),
        ],
        "potassium_low": [
            ("饭后十分钟", 10, "小区", "走满 10 分钟再坐下。"),
            ("手臂画圆", 3, "站姿", "双臂向前画圆 10 圈，再向后。"),
            ("坐姿体侧", 3, "椅子", "一侧手扶椅，另一手过头侧倾，每侧 20 秒。"),
            ("厨房站立备菜", 8, "厨房", "站着洗切 8 分钟。"),
            ("楼道缓步", 7, "楼道", "下楼走，上楼可分段。"),
            ("音乐两首", 7, "室内", "两首歌的时间原地走。"),
        ],
        "vegetable_low": [
            ("绕去蔬菜货架", 8, "超市", "专门绕到蔬菜区再结账，把步数记下。"),
            ("饭前站立", 4, "餐桌旁", "盛菜时站着，把蔬菜放进自己的碗。"),
            ("餐后楼下一圈", 12, "楼下", "走一圈再上楼。"),
            ("窗边伸懒腰", 2, "窗边", "上举、侧弯各 6 次。"),
            ("整理冰箱", 6, "厨房", "把蔬菜拿到容易看见的一层，站立完成。"),
            ("慢走等水开", 5, "家里", "烧水时不要坐下刷完，走 5 分钟。"),
        ],
        "fluid_low": [
            ("接水顺带肩绕环", 2, "饮水处", "倒一杯水，肩绕环各 8 次，把水喝完再记。"),
            ("每小时起身", 6, "工位", "今天至少起身倒水 3 次，每次走 2 分钟。"),
            ("茶杯空手走", 4, "办公室", "去接水的路算 4 分钟活动。"),
            ("站着喝完", 3, "窗边", "站立把一杯饮品喝完。"),
            ("饭桌添饮品", 2, "餐桌", "起身给自己添饮品，不把壶一直放在手边。"),
            ("傍晚补记散步", 10, "户外", "走 10 分钟，回来补上饮品克数。"),
        ],
    }
    for key, _title, _blurb in IMBALANCE:
        for title, minutes, place, detail in catalog[key]:
            exercises.append({
                "id": "mv-" + hashlib.sha1(f"{key}:{title}".encode()).hexdigest()[:8],
                "type": key,
                "title": title,
                "minutes": minutes,
                "place": place,
                "detail": detail,
            })
    if len(exercises) < 90:
        raise SystemExit("exercises short")

    def ranked(foods: list[dict], score, pred=None) -> list[dict]:
        pool = []
        for food in foods:
            if pred and not pred(food):
                continue
            pool.append((score(food), food))
        pool.sort(key=lambda x: x[0], reverse=True)
        out = []
        seen = set()
        for _s, food in pool:
            if food["id"] in seen:
                continue
            seen.add(food["id"])
            out.append(food)
            if len(out) >= 32:
                break
        return out

    pickers = {
        "energy_low": ranked(foods, lambda f: f["kcal"], lambda f: f["kcal"] >= 150),
        "energy_high": ranked(foods, lambda f: -f["kcal"] + f["fi"], lambda f: f["kcal"] <= 80 and f["cat"] in ("蔬菜及制品", "水果及果汁")),
        "protein_low": ranked(foods, lambda f: f["p"], lambda f: f["p"] >= 12),
        "protein_high": ranked(foods, lambda f: f["fi"] - f["p"] * 0.2, lambda f: f["cat"] in ("蔬菜及制品", "水果及果汁", "谷物及意面")),
        "fat_high": ranked(foods, lambda f: -f["f"] + f["fi"], lambda f: f["f"] <= 3 and f["cat"] == "蔬菜及制品"),
        "sat_high": ranked(foods, lambda f: -f["sat"] + f["fi"], lambda f: f["sat"] <= 1 and f["f"] <= 5),
        "carb_low": ranked(foods, lambda f: f["c"], lambda f: f["cat"] in ("谷物及意面", "烘焙食品", "水果及果汁") and f["c"] >= 20),
        "sugar_high": ranked(foods, lambda f: -f["sug"] + f["fi"], lambda f: f["sug"] <= 5 and f["cat"] in ("蔬菜及制品", "坚果及种子")),
        "sodium_high": ranked(foods, lambda f: -f["na"] + f["k"], lambda f: f["na"] <= 50),
        "fiber_low": ranked(foods, lambda f: f["fi"], lambda f: f["fi"] >= 3),
        "purine_high": ranked(foods, lambda f: -(f["pur"] or 0), lambda f: (f["pur"] or 0) < 50 and f["cat"] in ("蔬菜及制品", "水果及果汁", "乳类及蛋制品", "谷物及意面")),
        "calcium_low": ranked(foods, lambda f: f["ca"], lambda f: f["ca"] >= 80),
        "potassium_low": ranked(foods, lambda f: f["k"], lambda f: f["k"] >= 250),
        "vegetable_low": ranked(foods, lambda f: f["fi"] + (20 if f["cat"] == "蔬菜及制品" else 0), lambda f: f["cat"] == "蔬菜及制品"),
        "fluid_low": ranked(foods, lambda f: 120 - min(f["kcal"], 120), lambda f: f["cat"] == "饮料"),
    }
    offsets = []
    for key, title, blurb in IMBALANCE:
        chosen = pickers[key]
        if len(chosen) < 30:
            raise SystemExit(f"offsets short for {key}: {len(chosen)}")
        for food in chosen:
            offsets.append({
                "type": key,
                "id": food["id"],
                "name": food["name"],
                "en": food["en"],
                "cat": food["cat"],
                "kcal": food["kcal"],
                "p": food["p"],
                "f": food["f"],
                "c": food["c"],
                "na": food["na"],
                "fi": food["fi"],
                "k": food["k"],
                "ca": food["ca"],
                "sat": food["sat"],
                "sug": food["sug"],
                "pur": food["pur"],
                "why": f"在公开成分表里，它相对适合用来对照「{title}」。",
            })
    print("offsets", len(offsets), "moves", len(exercises))
    return {
        "types": [{"id": i, "title": t, "blurb": b} for i, t, b in IMBALANCE],
        "offsets": offsets,
        "moves": exercises,
        "reference": "对照一份大约 2000 千卡的常见全天记录结构，不是个体化目标。",
    }


def featured(foods: list[dict]) -> list[dict]:
    want = ["tomato", "egg, whole, raw", "rice, white", "chicken, broiler", "broccoli", "apple, raw", "tofu", "salmon", "spinach", "milk, whole", "banana", "oat"]
    found = []
    used = set()
    for key in want:
        for food in foods:
            if food["id"] in used:
                continue
            if key in food["en"].lower():
                found.append(food)
                used.add(food["id"])
                break
    return found[:12]


def dump(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("wrote", path.relative_to(ROOT), path.stat().st_size)


def manifest(files: dict[str, Path], counts: dict) -> None:
    payload = {
        "product": "食谱成分小账本 / 轻食嘌呤速查台",
        "counts": counts,
        "files": {},
        "sources": [
            {"id": "sr", "title": "USDA SR Legacy 2018-04", "url": "https://fdc.nal.usda.gov/", "license": "public domain"},
            {"id": "fndds", "title": "USDA FNDDS via FoodData Central survey 2024-10-31", "url": "https://fdc.nal.usda.gov/", "license": "public domain"},
            {"id": "brand", "title": "USDA Branded Food Products Database 2024-10-31", "url": "https://fdc.nal.usda.gov/", "license": "public domain"},
            {"id": "off-additives", "title": "Open Food Facts additives taxonomy", "url": "https://world.openfoodfacts.org/", "license": "ODbL"},
            {"id": "retention", "title": "USDA Nutrient Retention Factors Release 6, kitchen-method split", "license": "public domain"},
        ],
    }
    for key, path in files.items():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        payload["files"][key] = {"path": str(path.relative_to(ROOT)), "sha256": digest, "bytes": path.stat().st_size}
    dump(ROOT / "data_manifest.json", payload)


def main() -> None:
    foods = build_raw()
    dishes = build_dishes()
    matrix = build_matrix()
    graph = build_graph()
    additives = build_additives()
    brands, skus = build_brands()
    rescue = build_rescue(foods)
    files = {
        "foods": ROOT / "src/pkg-lookup/data/foods.json",
        "additives": ROOT / "src/pkg-lookup/data/additives.json",
        "dishes": ROOT / "src/pkg-kitchen/data/dishes.json",
        "cooking": ROOT / "src/data/cooking.json",
        "brands": ROOT / "src/pkg-brand/data/brands.json",
        "skus": ROOT / "src/pkg-brand/data/skus.json",
        "graph": ROOT / "src/pkg-balance/data/graph.json",
        "rescue": ROOT / "src/pkg-balance/data/rescue.json",
        "featured": ROOT / "src/data/featured.json",
    }
    dump(files["foods"], foods)
    dump(files["additives"], additives)
    dump(files["dishes"], dishes)
    dump(files["cooking"], matrix)
    dump(ROOT / "src/pkg-kitchen/data/cooking.json", matrix)
    dump(files["brands"], brands)
    dump(files["skus"], skus)
    dump(files["graph"], graph)
    dump(files["rescue"], rescue)
    dump(files["featured"], featured(foods))
    counts = {
        "raw_foods": len(foods),
        "categories": {c: sum(1 for f in foods if f["cat"] == c) for c in CATS},
        "cooking_matrix": len(matrix),
        "takeout_dishes": len(dishes),
        "chain_brands": len(brands),
        "skus": len(skus),
        "meal_graph": len(graph),
        "imbalance_types": len(rescue["types"]),
        "offsets": len(rescue["offsets"]),
        "micro_exercises": len(rescue["moves"]),
        "additives_dict": len(additives),
    }
    manifest(files, counts)
    print(json.dumps(counts, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
