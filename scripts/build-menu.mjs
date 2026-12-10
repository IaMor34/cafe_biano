import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = path.join(
  ROOT,
  "RECON/goomer/fixtures/webmenu-cafebiano-menu-1795450741140-afb2ececcf.json",
);
const DATA_DIR = path.join(ROOT, "data");
const IMG_SPLIT = 75;
let imageOrdinal = 0;
const imageFolderFor = (ordinal) => (ordinal < IMG_SPLIT ? "menu-1" : "menu-2");

const CATEGORY_ORDER = [
  "CAFETERIA",
  "CAFÉS ESPECIAIS - MÉTODOS e GRÃOS",
  "COMBOS CAFÉ BIANO",
  "PANQUECAS",
  "WAFFLE'S",
  "TOASTS e MISTO QUENTE",
  "TAPIOCAS",
  "CUSCUZ",
  "OMELETES",
  "CREPES",
  "QUICHES",
  "CULINÁRIA SAUDÁVEL  LOW CARB E ZERO LACTOSE",
  "CONFEITARIA SAUDÁVEL ",
  "PRATOS ESPECIAIS",
  "ALMOÇOS-PRATOS EXECUTIVOS ",
  "HAMBURGUER ARTESANAL, BATATA FRITA e COMBOS SANDUBAS",
  "QUITANDAS",
  "SOBREMESAS",
  "SUCOS, CREMES e OUTRAS BEBIDAS",
  "SODA ITALIANA",
  "CHÁS",
  "CERVEJAS, DRINKS, VINHOS E ESPUMANTES",
  "CARTA DE VINHOS E ESPUMANTES",
  "NOVIDADES",
  "ESPAÇO",
];

const DISPLAY_NAMES = {
  cafeteria: "Cafeteria",
  "cafes especiais metodos e graos": "Cafés especiais · métodos e grãos",
  "combos cafe biano": "Combos Café Biano",
  panquecas: "Panquecas",
  waffles: "Waffles",
  "toasts e misto quente": "Toasts e misto quente",
  tapiocas: "Tapiocas",
  cuscuz: "Cuscuz",
  omeletes: "Omeletes",
  crepes: "Crepes",
  quiches: "Quiches",
  "culinaria saudavel low carb e zero lactose":
    "Culinária saudável · low carb e zero lactose",
  "confeitaria saudavel": "Confeitaria saudável",
  "pratos especiais": "Pratos especiais",
  "almocos pratos executivos": "Almoços · pratos executivos",
  "hamburguer artesanal batata frita e combos sandubas":
    "Hambúrguer artesanal, batata frita e sanduíches",
  quitandas: "Quitandas",
  sobremesas: "Sobremesas",
  "sucos cremes e outras bebidas": "Sucos, cremes e outras bebidas",
  "soda italiana": "Soda italiana",
  chas: "Chás",
  "cervejas drinks vinhos e espumantes": "Cervejas, drinks, vinhos e espumantes",
  "carta de vinhos e espumantes": "Carta de vinhos e espumantes",
  novidades: "Novidades",
  espaco: "Espaço e eventos",
};

const META = {
  name: "Café Biano",
  tagline: "Cafeteria especial, bistrô e espaço de eventos",
  address: "Rua T-55, 690 – Setor Bueno, Goiânia – GO",
  neighborhood: "Setor Bueno",
  city: "Goiânia",
  state: "GO",
  phone: "+55 62 3981-1393",
  phoneHref: "tel:+556239811393",
  whatsapp: "+55 62 98210-6242",
  whatsappNumber: "5562982106242",
  whatsappHref: "https://wa.me/5562982106242",
  instagram: "https://instagram.com/cafebiano",
  ifood:
    "https://www.ifood.com.br/delivery/goiania-go/restaurante-e-bistro-cafe-biano-setor-bueno/49dfb7dd-c395-459a-ade4-601ae2bc9f87",
  goomer: "https://cafebiano.goomer.app/",
  luizaWhatsapp: "https://wa.me/5562981382116",
  maps:
    "https://www.google.com/maps/search/?api=1&query=Caf%C3%A9+Biano+Rua+T-55+690+Setor+Bueno+Goi%C3%A2nia",
  hours: [{ days: "Todos os dias", open: "08:00", close: "20:30" }],
  source: "https://www.goomer.app/webmenu/cafebiano/menu/1795450741140",
  currency: "BRL",
};

const FEATURED_IDS = [
  "2544405",
  "2288771",
  "8574373",
  "2345293",
  "2107819",
  "2776741",
];

const FEATURED_CATEGORY_KEYS = [
  "cafeteria",
  "combos cafe biano",
  "waffles",
  "hamburguer artesanal batata frita e combos sandubas",
  "sobremesas",
  "sucos cremes e outras bebidas",
];

const DIET_TAGS = [
  { id: "sem-gluten", label: "Sem glúten", patterns: [/sem gl[uú]ten/i, /gluten free/i, /sem trigo/i] },
  { id: "zero-lactose", label: "Zero lactose", patterns: [/sem lactose/i, /zero lactose/i, /sem leite/i, /lactose free/i] },
  { id: "vegano", label: "Vegano", patterns: [/\bvegan[oa]s?\b/i, /\bvegan\b/i] },
  { id: "fit-low-carb", label: "Low carb / fit", patterns: [/low ?carb/i, /\bfit\b/i, /zero a[cç][uú]car/i, /sem a[cç][uú]car/i] },
];

function norm(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " e ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function slugify(value) {
  return norm(value).replace(/\s+/g, "-");
}

function decodeEntities(value) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    });
}

function cleanText(value) {
  if (!value) return "";
  return decodeEntities(
    String(value)
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">"),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function priceOf(product) {
  const raw = product.price_tag ?? product.min_price ?? 0;
  if (typeof raw === "number") return raw;
  const parsed = Number.parseFloat(String(raw).replace(/[^\d,.-]/g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  })
    .format(value)
    .replace(/\u00a0/g, " ");
}

function tagsFor(categoryKey, name, description) {
  const haystack = `${name} ${description}`;
  const tags = [];
  for (const tag of DIET_TAGS) {
    if (tag.patterns.some((pattern) => pattern.test(haystack))) tags.push(tag.id);
  }
  if (categoryKey.includes("low carb e zero lactose")) {
    if (!tags.includes("zero-lactose")) tags.push("zero-lactose");
    if (!tags.includes("fit-low-carb")) tags.push("fit-low-carb");
  }
  return tags;
}

function imageUrls(product) {
  const images = product.images || {};
  const order = [images.medium, images.large, images.small];
  return order.filter((url) => typeof url === "string" && /^https?:\/\//.test(url));
}

function extensionFor(url, fallback = ".jpg") {
  try {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    if ([".jpg", ".jpeg", ".png", ".webp", ".avif"].includes(ext)) return ext;
  } catch {
    // Use the fallback.
  }
  return fallback;
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function download(url, destination) {
  if (await exists(destination)) return { ok: true, skipped: true };
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      Referer: "https://www.goomer.app/",
    },
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 500) throw new Error(`resposta pequena (${buffer.length} bytes)`);
  await fs.writeFile(destination, buffer);
  return { ok: true, bytes: buffer.length };
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const raw = JSON.parse(await fs.readFile(FIXTURE, "utf8"));
  const products = Array.isArray(raw.products) ? raw.products : [];
  if (!products.length) throw new Error("Fixture sem produtos.");

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(path.join(ROOT, "assets/menu-1"), { recursive: true });
  await fs.mkdir(path.join(ROOT, "assets/menu-2"), { recursive: true });

  const orderKeys = CATEGORY_ORDER.map(norm);
  const orderIndex = new Map(orderKeys.map((key, index) => [key, index]));

  const groups = new Map();
  products.forEach((product, index) => {
    const sourceName = String(product.group_name || "Outros").trim();
    const key = norm(sourceName);
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        sourceName,
        id: slugify(sourceName),
        name: DISPLAY_NAMES[key] || sourceName.replace(/\s+/g, " ").trim(),
        items: [],
        firstIndex: index,
      });
    }
    groups.get(key).items.push({ product, index });
  });

  const categories = [...groups.values()].sort((a, b) => {
    const ai = orderIndex.has(a.key) ? orderIndex.get(a.key) : Number.MAX_SAFE_INTEGER;
    const bi = orderIndex.has(b.key) ? orderIndex.get(b.key) : Number.MAX_SAFE_INTEGER;
    return ai - bi || a.firstIndex - b.firstIndex;
  });

  const downloads = [];
  const itemsByCategory = new Map();

  for (const category of categories) {
    const items = [];
    for (const { product, index } of category.items) {
      const name = cleanText(product.name);
      const description = cleanText(product.description);
      const price = priceOf(product);
      const priceCents = Math.round(price * 100);
      const urls = imageUrls(product);
      const imageUrl = urls[0] || null;
      const ext = imageUrl ? extensionFor(imageUrl) : ".jpg";
      const imageFile = imageUrl ? `${product.id}${ext}` : null;
      const imageFolder = imageFile ? imageFolderFor(imageOrdinal) : null;
      const imagePath = imageFile ? `assets/${imageFolder}/${imageFile}` : null;
      if (imageFile) imageOrdinal += 1;
      const tags = tagsFor(category.key, name, description);
      if (Number(product.limit_age) > 0) tags.push("18+");

      items.push({
        id: String(product.id),
        name,
        description,
        price,
        priceCents,
        priceLabel: money(price),
        priceFrom: Boolean(product.min_price_flag),
        categoryId: category.id,
        categoryName: category.name,
        categorySlug: category.id,
        image: imagePath,
        imageAlt: name ? `${name} — Café Biano` : "Item do Café Biano",
        tags,
        ageRestricted: Number(product.limit_age) > 0,
        sourceOrder: index,
        featured: false,
      });

      if (imageUrl && imageFile) {
        downloads.push({
          url: imageUrl,
          alternatives: urls.slice(1),
          destination: path.join(ROOT, "assets", imageFolder, imageFile),
          itemId: String(product.id),
        });
      }
    }
    category.items = items;
    itemsByCategory.set(category.id, items);
  }

  console.log(`Categorias: ${categories.length}`);
  console.log(`Itens: ${products.length}`);
  console.log(`Imagens para baixar: ${downloads.length}`);

  let completed = 0;
  const failures = [];
  await mapLimit(downloads, 6, async (job) => {
    const candidates = [job.url, ...job.alternatives];
    let lastError = null;
    for (const url of candidates) {
      try {
        await download(url, job.destination);
        completed += 1;
        if (completed % 10 === 0) console.log(`  imagens: ${completed}/${downloads.length}`);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    failures.push({ itemId: job.itemId, url: job.url, error: lastError?.message || "erro" });
    console.warn(`  falhou ${job.itemId}: ${lastError?.message || "erro"}`);
  });

  const failedIds = new Set(failures.map((failure) => failure.itemId));
  for (const category of categories) {
    for (const item of category.items) {
      if (failedIds.has(item.id)) {
        item.image = null;
      }
    }
  }

  const featured = [];
  if (FEATURED_IDS.length) {
    const byId = new Map(
      categories.flatMap((category) => category.items.map((item) => [item.id, item])),
    );
    for (const id of FEATURED_IDS) {
      const pick = byId.get(id);
      if (pick) {
        pick.featured = true;
        featured.push(pick.id);
      }
    }
  }
  if (!featured.length) {
    for (const categoryKey of FEATURED_CATEGORY_KEYS) {
      const category = categories.find((entry) => entry.key === categoryKey);
      if (!category) continue;
      const pick =
        category.items.find((item) => item.image && item.priceCents > 0 && !item.ageRestricted) ||
        category.items.find((item) => item.image && !item.ageRestricted) ||
        category.items.find((item) => item.priceCents > 0);
      if (pick && !featured.includes(pick.id)) {
        pick.featured = true;
        featured.push(pick.id);
      }
    }
  }

  const totalItems = categories.reduce((sum, category) => sum + category.items.length, 0);
  const imageCount = categories.reduce(
    (sum, category) => sum + category.items.filter((item) => item.image).length,
    0,
  );

  const data = {
    meta: {
      ...META,
      capturedAt: new Date().toISOString(),
      sourceItemCount: products.length,
      itemCount: totalItems,
      categoryCount: categories.length,
      imageCount,
      failedImages: failures,
    },
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      count: category.items.length,
      items: category.items,
    })),
    featured,
  };

  await fs.writeFile(path.join(DATA_DIR, "menu.json"), `${JSON.stringify(data, null, 2)}\n`, "utf8");

  const summary = categories
    .map((category) => {
      const lines = category.items.map(
        (item) =>
          `  ${item.id}\t${item.priceLabel}\t${item.featured ? "* " : ""}${item.name}${item.tags.length ? ` [${item.tags.join(", ")}]` : ""}`,
      );
      return `${category.name} (${category.items.length})\n${lines.join("\n")}`;
    })
    .join("\n\n");
  await fs.writeFile(path.join(DATA_DIR, "menu-summary.txt"), `${summary}\n`, "utf8");

  console.log(`OK: ${totalItems} itens em ${categories.length} categorias, ${imageCount} imagens locais.`);
  console.log(`Destaques: ${featured.join(", ") || "nenhum"}`);
  console.log("Resumo: data/menu-summary.txt");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
