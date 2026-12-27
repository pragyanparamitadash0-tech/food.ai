import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { dataSources, ingredients, ingredientSynonyms } from '../db/schema.ts';

interface SeedSource {
  code: string;
  name: string;
  baseUrl: string;
  description: string;
}

interface SeedIngredient {
  canonicalName: string;
  displayName: string;
  insCode?: string;
  eNumber?: string;
  explanation: string;
  category: string;
  allergenTags?: string[];
  isAdditive?: boolean;
  sourceCode: string;
  sourceUrl: string;
  synonyms?: string[];
}

const SEED_SOURCES: SeedSource[] = [
  {
    code: 'OPEN_FOOD_FACTS',
    name: 'Open Food Facts',
    baseUrl: 'https://world.openfoodfacts.org',
    description: 'Collaborative open food products database with crowd-contributed label data.',
  },
  {
    code: 'CODEX_GSFA',
    name: 'Codex Alimentarius GSFA',
    baseUrl: 'https://www.fao.org/gsfaonline/index.html',
    description: 'FAO/WHO General Standard for Food Additives reference index.',
  },
  {
    code: 'FSSAI',
    name: 'FSSAI Food Standards',
    baseUrl: 'https://fssai.gov.in',
    description: 'Food Safety and Standards Authority of India additive and labelling standards.',
  },
  {
    code: 'USER_OCR',
    name: 'User Label Scan (OCR)',
    baseUrl: 'https://world.openfoodfacts.org',
    description: 'Extracted from a user-uploaded back-of-pack image; requires user review.',
  },
  {
    code: 'MANUAL_ENTRY',
    name: 'Manual Entry',
    baseUrl: 'https://world.openfoodfacts.org',
    description: 'Entered manually by a FoodScan contributor.',
  },
];

const SEED_INGREDIENTS: SeedIngredient[] = [
  {
    canonicalName: 'refined wheat flour',
    displayName: 'Refined Wheat Flour (Maida)',
    explanation: 'Milled wheat flour with bran and germ removed, used as the primary base in baked goods.',
    category: 'Grain & Flour',
    allergenTags: ['wheat', 'gluten'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['maida', 'enriched wheat flour', 'all-purpose flour', 'wheat flour', 'refined flour'],
  },
  {
    canonicalName: 'whole wheat flour',
    displayName: 'Whole Wheat Flour (Atta)',
    explanation: 'Wheat flour milled from the entire grain kernel including bran and germ.',
    category: 'Grain & Flour',
    allergenTags: ['wheat', 'gluten'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['atta', 'wholemeal flour', 'whole wheat', 'stoneground wheat flour', 'chakki atta'],
  },
  {
    canonicalName: 'rolled oats',
    displayName: 'Oats',
    explanation: 'Whole-grain oat flakes used for texture and dietary fibre.',
    category: 'Grain & Flour',
    allergenTags: ['oats'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['oats', 'oat flour', 'whole grain oats', 'oat flakes'],
  },
  {
    canonicalName: 'finger millet',
    displayName: 'Ragi (Finger Millet)',
    explanation: 'Whole-grain millet commonly used in Indian biscuits, rotis, and porridges.',
    category: 'Grain & Flour',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['ragi', 'ragi flour', 'nachni', 'finger millet flour'],
  },
  {
    canonicalName: 'rice flour',
    displayName: 'Rice Flour',
    explanation: 'Finely milled rice used as a gluten-free starch or flour base.',
    category: 'Grain & Flour',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['rice', 'brown rice flour'],
  },
  {
    canonicalName: 'sugar',
    displayName: 'Sugar',
    explanation: 'Refined sucrose used for sweetness, browning, and texture.',
    category: 'Sweetener',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['sucrose', 'cane sugar', 'white sugar', 'icing sugar', 'powdered sugar'],
  },
  {
    canonicalName: 'invert sugar syrup',
    displayName: 'Invert Sugar Syrup',
    explanation: 'Liquid blend of glucose and fructose that retains moisture and boosts sweetness.',
    category: 'Sweetener',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['invert syrup', 'inverted sugar', 'golden syrup'],
  },
  {
    canonicalName: 'jaggery',
    displayName: 'Jaggery (Gur)',
    explanation: 'Unrefined concentrated cane or palm sugar used as a traditional sweetener.',
    category: 'Sweetener',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['gur', 'jaggery powder', 'cane jaggery', 'palm jaggery'],
  },
  {
    canonicalName: 'liquid glucose',
    displayName: 'Liquid Glucose',
    explanation: 'Thick starch-derived sugar syrup used to control texture and prevent crystallisation.',
    category: 'Sweetener',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['glucose syrup', 'corn syrup'],
  },
  {
    canonicalName: 'maltodextrin',
    displayName: 'Maltodextrin',
    explanation: 'A carbohydrate used as a thickener, filler, or carrier for flavourings.',
    category: 'Thickener & Filler',
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['malto-dextrin'],
  },
  {
    canonicalName: 'palm oil',
    displayName: 'Palm Oil',
    explanation: 'Edible vegetable oil pressed from oil palm fruit, high in saturated fat.',
    category: 'Fat & Oil',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['palmolein', 'palm olein', 'refined palm oil', 'palm fat', 'refined palmolein oil', 'edible vegetable oil (palm)'],
  },
  {
    canonicalName: 'hydrogenated vegetable oil',
    displayName: 'Hydrogenated Vegetable Oil',
    explanation: 'Liquid oil chemically hardened to stay solid at room temperature for longer shelf life.',
    category: 'Fat & Oil',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['partially hydrogenated vegetable oil', 'vanaspati', 'shortening', 'bakery shortening'],
  },
  {
    canonicalName: 'sunflower oil',
    displayName: 'Sunflower Oil',
    explanation: 'Neutral edible oil pressed from sunflower seeds.',
    category: 'Fat & Oil',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['refined sunflower oil', 'high oleic sunflower oil'],
  },
  {
    canonicalName: 'butter',
    displayName: 'Butter',
    explanation: 'Dairy fat churned from cream, used for rich flavour and flakiness.',
    category: 'Dairy',
    allergenTags: ['milk', 'dairy', 'lactose'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['unsalted butter', 'salted butter', 'milk fat', 'ghee', 'clarified butter'],
  },
  {
    canonicalName: 'milk solids',
    displayName: 'Milk Solids',
    explanation: 'Dried milk components (proteins and lactose) added for taste, browning, and body.',
    category: 'Dairy',
    allergenTags: ['milk', 'dairy', 'lactose'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['skimmed milk powder', 'whole milk powder', 'milk powder', 'whey powder', 'whey solids', 'dairy solids'],
  },
  {
    canonicalName: 'casein',
    displayName: 'Casein / Caseinates',
    explanation: 'Primary milk protein used as a binder, emulsifier, or protein source.',
    category: 'Dairy',
    allergenTags: ['milk', 'dairy'],
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['sodium caseinate', 'calcium caseinate', 'milk protein'],
  },
  {
    canonicalName: 'lactose',
    displayName: 'Lactose',
    explanation: 'Naturally occurring milk sugar used as a mild sweetener or carrier.',
    category: 'Dairy',
    allergenTags: ['milk', 'dairy', 'lactose'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['milk sugar'],
  },
  {
    canonicalName: 'lecithin',
    displayName: 'Lecithin',
    insCode: 'INS 322',
    eNumber: 'E322',
    explanation: 'An emulsifier that helps fats and water-based ingredients blend smoothly.',
    category: 'Emulsifier',
    allergenTags: ['soy'],
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/additives/details.html?id=271',
    synonyms: ['soya lecithin', 'soy lecithin', 'ins 322', 'ins322', 'e322', '322', 'sunflower lecithin', 'lecithins'],
  },
  {
    canonicalName: 'sodium bicarbonate',
    displayName: 'Sodium Bicarbonate',
    insCode: 'INS 500(ii)',
    eNumber: 'E500',
    explanation: 'Baking soda; a raising agent that releases carbon dioxide to help dough rise.',
    category: 'Raising Agent',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['baking soda', 'ins 500', 'ins 500(ii)', 'ins 500ii', 'e500', '500(ii)', 'sodium hydrogen carbonate'],
  },
  {
    canonicalName: 'ammonium bicarbonate',
    displayName: 'Ammonium Bicarbonate',
    insCode: 'INS 503(ii)',
    eNumber: 'E503',
    explanation: 'A raising agent widely used in crisp biscuits and crackers.',
    category: 'Raising Agent',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 503', 'ins 503(ii)', 'ins 503ii', 'e503', '503(ii)', 'ammonium hydrogen carbonate'],
  },
  {
    canonicalName: 'citric acid',
    displayName: 'Citric Acid',
    insCode: 'INS 330',
    eNumber: 'E330',
    explanation: 'An acidity regulator that adds tartness and helps preserve freshness.',
    category: 'Acidity Regulator',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/additives/details.html?id=272',
    synonyms: ['ins 330', 'ins330', 'e330', '330'],
  },
  {
    canonicalName: 'mono and diglycerides',
    displayName: 'Mono- and Diglycerides of Fatty Acids',
    insCode: 'INS 471',
    eNumber: 'E471',
    explanation: 'An emulsifier used to stabilise textures and keep fats evenly dispersed.',
    category: 'Emulsifier',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 471', 'ins471', 'e471', '471', 'emulsifier 471'],
  },
  {
    canonicalName: 'datem',
    displayName: 'DATEM (Diacetyl Tartaric Acid Esters)',
    insCode: 'INS 472e',
    eNumber: 'E472e',
    explanation: 'An emulsifier and dough conditioner used to improve texture in biscuits and breads.',
    category: 'Emulsifier',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 472e', 'ins472e', 'e472e', '472e'],
  },
  {
    canonicalName: 'xanthan gum',
    displayName: 'Xanthan Gum',
    insCode: 'INS 415',
    eNumber: 'E415',
    explanation: 'A fermented thickening and stabilising agent used to prevent separation.',
    category: 'Thickener & Stabiliser',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 415', 'ins415', 'e415', '415'],
  },
  {
    canonicalName: 'guar gum',
    displayName: 'Guar Gum',
    insCode: 'INS 412',
    eNumber: 'E412',
    explanation: 'A plant-based gum extracted from guar beans used to thicken mixtures.',
    category: 'Thickener & Stabiliser',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 412', 'ins412', 'e412', '412'],
  },
  {
    canonicalName: 'sodium benzoate',
    displayName: 'Sodium Benzoate',
    insCode: 'INS 211',
    eNumber: 'E211',
    explanation: 'A preservative used in acidic foods and beverages to slow yeast and mould growth.',
    category: 'Preservative',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 211', 'ins211', 'e211', '211'],
  },
  {
    canonicalName: 'potassium sorbate',
    displayName: 'Potassium Sorbate',
    insCode: 'INS 202',
    eNumber: 'E202',
    explanation: 'A preservative that inhibits mould and yeast growth to extend shelf life.',
    category: 'Preservative',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 202', 'ins202', 'e202', '202'],
  },
  {
    canonicalName: 'tbhq',
    displayName: 'TBHQ (Tertiary Butylhydroquinone)',
    insCode: 'INS 319',
    eNumber: 'E319',
    explanation: 'A synthetic antioxidant added to oils and fats to delay rancidity.',
    category: 'Antioxidant',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 319', 'ins319', 'e319', '319', 'antioxidant 319'],
  },
  {
    canonicalName: 'bha',
    displayName: 'BHA (Butylated Hydroxyanisole)',
    insCode: 'INS 320',
    eNumber: 'E320',
    explanation: 'A synthetic antioxidant used to protect edible fats from oxidation.',
    category: 'Antioxidant',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 320', 'ins320', 'e320', '320'],
  },
  {
    canonicalName: 'caramel colour',
    displayName: 'Caramel Colour (Class IV)',
    insCode: 'INS 150d',
    eNumber: 'E150d',
    explanation: 'A colouring agent made by heating sugars with sulphite and ammonium compounds.',
    category: 'Food Colour',
    allergenTags: ['sulphites'],
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 150d', 'e150d', '150d', 'caramel color', 'ins 150a', 'e150a', 'caramel'],
  },
  {
    canonicalName: 'tartrazine',
    displayName: 'Tartrazine',
    insCode: 'INS 102',
    eNumber: 'E102',
    explanation: 'A synthetic lemon-yellow food colour used in snacks, sweets, and drinks.',
    category: 'Food Colour',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 102', 'ins102', 'e102', '102', 'yellow 5'],
  },
  {
    canonicalName: 'sunset yellow',
    displayName: 'Sunset Yellow FCF',
    insCode: 'INS 110',
    eNumber: 'E110',
    explanation: 'A synthetic orange-yellow food colour used in packaged snacks and confectionery.',
    category: 'Food Colour',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 110', 'ins110', 'e110', '110', 'yellow 6'],
  },
  {
    canonicalName: 'monosodium glutamate',
    displayName: 'Monosodium Glutamate (MSG)',
    insCode: 'INS 621',
    eNumber: 'E621',
    explanation: 'A savoury (umami) flavour enhancer commonly used in instant noodles and snacks.',
    category: 'Flavour Enhancer',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['msg', 'ins 621', 'ins621', 'e621', '621'],
  },
  {
    canonicalName: 'disodium ribonucleotides',
    displayName: "Disodium 5'-Ribonucleotides",
    insCode: 'INS 635',
    eNumber: 'E635',
    explanation: 'A flavour enhancer that intensifies savoury taste alongside salt or MSG.',
    category: 'Flavour Enhancer',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 635', 'ins635', 'e635', '635', 'flavour enhancer 635', 'flavor enhancer 635'],
  },
  {
    canonicalName: 'sucralose',
    displayName: 'Sucralose',
    insCode: 'INS 955',
    eNumber: 'E955',
    explanation: 'A high-intensity zero-calorie sweetener derived from sucrose.',
    category: 'Sweetener (Additive)',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 955', 'ins955', 'e955', '955'],
  },
  {
    canonicalName: 'aspartame',
    displayName: 'Aspartame',
    insCode: 'INS 951',
    eNumber: 'E951',
    explanation: 'An intense low-calorie sweetener; contains a source of phenylalanine.',
    category: 'Sweetener (Additive)',
    isAdditive: true,
    sourceCode: 'CODEX_GSFA',
    sourceUrl: 'https://www.fao.org/gsfaonline/index.html',
    synonyms: ['ins 951', 'ins951', 'e951', '951'],
  },
  {
    canonicalName: 'peanuts',
    displayName: 'Peanuts (Groundnuts)',
    explanation: 'Legume nut used for flavour, crunch, or paste; a major declared allergen.',
    category: 'Nut & Legume',
    allergenTags: ['peanut', 'peanuts', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['peanut', 'groundnut', 'groundnuts', 'peanut paste', 'roasted peanuts'],
  },
  {
    canonicalName: 'cashews',
    displayName: 'Cashews',
    explanation: 'Tree nut used for creaminess and crunch in biscuits and sweets.',
    category: 'Tree Nut',
    allergenTags: ['tree nuts', 'cashew', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['cashew', 'cashew nuts', 'kaju'],
  },
  {
    canonicalName: 'almonds',
    displayName: 'Almonds',
    explanation: 'Tree nut used whole, sliced, or milled in baked goods and snacks.',
    category: 'Tree Nut',
    allergenTags: ['tree nuts', 'almond', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['almond', 'badam', 'almond flour'],
  },
  {
    canonicalName: 'walnuts',
    displayName: 'Walnuts',
    explanation: 'Tree nut used in confectionery and baked items.',
    category: 'Tree Nut',
    allergenTags: ['tree nuts', 'walnut', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['walnut', 'akhrot'],
  },
  {
    canonicalName: 'pistachios',
    displayName: 'Pistachios',
    explanation: 'Tree nut used as garnish or flavouring in Indian sweets and cookies.',
    category: 'Tree Nut',
    allergenTags: ['tree nuts', 'pistachio', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['pistachio', 'pista'],
  },
  {
    canonicalName: 'hazelnuts',
    displayName: 'Hazelnuts',
    explanation: 'Tree nut often used in chocolate spreads and filled biscuits.',
    category: 'Tree Nut',
    allergenTags: ['tree nuts', 'hazelnut', 'nuts'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['hazelnut', 'hazelnut paste'],
  },
  {
    canonicalName: 'soy flour',
    displayName: 'Soy Flour / Soy Protein',
    explanation: 'Legume protein ingredient used to enrich texture or protein content.',
    category: 'Soy & Legume',
    allergenTags: ['soy', 'soya'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['soya', 'soy', 'soy protein', 'soya flour', 'soy protein isolate', 'defatted soya flour'],
  },
  {
    canonicalName: 'sesame seeds',
    displayName: 'Sesame Seeds (Til)',
    explanation: 'Oilseed used for toasted flavour and crunch; recognised allergen.',
    category: 'Seed',
    allergenTags: ['sesame'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['sesame', 'til', 'white sesame', 'tahini'],
  },
  {
    canonicalName: 'mustard',
    displayName: 'Mustard',
    explanation: 'Pungent seed or oil used in savoury seasonings and pickles; recognised allergen.',
    category: 'Spice & Seed',
    allergenTags: ['mustard'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['mustard seeds', 'mustard oil', 'mustard powder', 'rai'],
  },
  {
    canonicalName: 'eggs',
    displayName: 'Egg / Egg Solids',
    explanation: 'Provides structure, binding, and richness in cakes and biscuits.',
    category: 'Animal Protein',
    allergenTags: ['egg', 'eggs'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['egg', 'egg powder', 'whole egg', 'egg white', 'albumen'],
  },
  {
    canonicalName: 'salt',
    displayName: 'Salt (Sodium Chloride)',
    explanation: 'Used for seasoning, balancing sweetness, and dough structure.',
    category: 'Seasoning',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['iodised salt', 'iodized salt', 'common salt', 'sea salt', 'edible common salt', 'sodium chloride'],
  },
  {
    canonicalName: 'cocoa solids',
    displayName: 'Cocoa Solids',
    explanation: 'Ground roasted cacao beans that deliver chocolate flavour and colour.',
    category: 'Flavouring',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['cocoa powder', 'cocoa', 'cocoa mass', 'chocolate'],
  },
  {
    canonicalName: 'corn starch',
    displayName: 'Corn Starch',
    explanation: 'Fine starch from maize used to soften crumb texture or thicken sauces.',
    category: 'Thickener & Filler',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['cornflour', 'corn flour', 'maize starch', 'starch'],
  },
  {
    canonicalName: 'cardamom',
    displayName: 'Cardamom (Elaichi)',
    explanation: 'Aromatic whole or ground spice widely used in Indian baked goods and chai.',
    category: 'Spice & Flavour',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['elaichi', 'green cardamom', 'cardamom powder'],
  },
  {
    canonicalName: 'natural flavouring',
    displayName: 'Flavouring Substances',
    explanation: 'Concentrated aromatic compounds added to enhance or restore taste.',
    category: 'Flavouring',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: [
      'natural flavour',
      'natural flavours',
      'nature identical flavouring substances',
      'artificial flavouring substances',
      'added flavours',
      'vanilla flavour',
      'vanillin',
    ],
  },
  {
    canonicalName: 'water',
    displayName: 'Water',
    explanation: 'Used to hydrate doughs, dissolve dry ingredients, and adjust consistency.',
    category: 'Base',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['potable water', 'purified water'],
  },
  {
    canonicalName: 'honey',
    displayName: 'Honey',
    explanation: 'Natural sweet viscous liquid produced by honeybees.',
    category: 'Sweetener',
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['natural honey', 'wild honey'],
  },
  {
    canonicalName: 'barley malt extract',
    displayName: 'Barley Malt Extract',
    explanation: 'Sweet syrup from sprouted barley that adds colour, aroma, and flavour.',
    category: 'Sweetener & Flavour',
    allergenTags: ['gluten', 'barley'],
    sourceCode: 'FSSAI',
    sourceUrl: 'https://fssai.gov.in',
    synonyms: ['malt extract', 'malt', 'barley malt'],
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureReferenceDataSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const sourceMap = new Map<string, number>();

  for (const s of SEED_SOURCES) {
    const existing = await db
      .select()
      .from(dataSources)
      .where(eq(dataSources.code, s.code))
      .limit(1);

    if (existing.length > 0) {
      sourceMap.set(s.code, existing[0].id);
    } else {
      const inserted = await db.insert(dataSources).values(s).returning();
      sourceMap.set(s.code, inserted[0].id);
    }
  }

  for (const ing of SEED_INGREDIENTS) {
    const sourceId = sourceMap.get(ing.sourceCode) ?? null;
    const existing = await db
      .select()
      .from(ingredients)
      .where(eq(ingredients.canonicalName, ing.canonicalName))
      .limit(1);

    let ingredientId: number;
    if (existing.length > 0) {
      ingredientId = existing[0].id;
    } else {
      const inserted = await db
        .insert(ingredients)
        .values({
          canonicalName: ing.canonicalName,
          displayName: ing.displayName,
          insCode: ing.insCode ?? null,
          eNumber: ing.eNumber ?? null,
          explanation: ing.explanation,
          category: ing.category,
          allergenTags: (ing.allergenTags ?? []).join(','),
          isAdditive: ing.isAdditive ?? false,
          sourceId,
          sourceUrl: ing.sourceUrl,
          verificationStatus: 'SOURCE_LINKED',
        })
        .returning();
      ingredientId = inserted[0].id;
    }

    const synList = Array.from(
      new Set([ing.canonicalName, ing.displayName.toLowerCase(), ...(ing.synonyms ?? [])]),
    );
    for (const syn of synList) {
      const normalized = syn.trim().toLowerCase();
      if (!normalized) continue;
      await db
        .insert(ingredientSynonyms)
        .values({ ingredientId, synonym: normalized })
        .onConflictDoNothing();
    }
  }
}
