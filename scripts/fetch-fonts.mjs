import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONT_DIR = path.join(ROOT, "assets/fonts");
const CSS_URL =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;1,9..144,500&family=DM+Sans:wght@400;500;700&display=swap";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function parseBlocks(css) {
  return [...css.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((match) => {
    const body = match[1];
    const get = (name) => {
      const found = body.match(new RegExp(`${name}:\\s*([^;]+);`));
      return found ? found[1].trim().replace(/^['"]|['"]$/g, "") : "";
    };
    const src = body.match(/url\(([^)]+)\)/);
    return {
      family: get("font-family"),
      style: get("font-style"),
      weight: get("font-weight"),
      unicodeRange: get("unicode-range"),
      url: src ? src[1].replace(/^['"]|['"]$/g, "") : "",
    };
  });
}

function isLatin(block) {
  return block.unicodeRange.includes("U+0000-00FF");
}

async function download(url, destination) {
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "font/woff2,*/*" },
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} para ${url}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 5000) throw new Error(`arquivo pequeno (${buffer.length} bytes)`);
  await fs.writeFile(destination, buffer);
  return buffer.length;
}

async function main() {
  await fs.mkdir(FONT_DIR, { recursive: true });
  const response = await fetch(CSS_URL, { headers: { "User-Agent": UA } });
  if (!response.ok) throw new Error(`Google Fonts retornou HTTP ${response.status}`);
  const css = await response.text();
  const blocks = parseBlocks(css);
  console.log(`Blocos @font-face: ${blocks.length}`);

  const latin = blocks.filter(isLatin);
  const dm = latin.filter((block) => block.family === "DM Sans" && block.style === "normal");
  const frauncesNormal = latin.find(
    (block) => block.family === "Fraunces" && block.style === "normal" && block.weight === "600",
  );
  const frauncesItalic = latin.find(
    (block) => block.family === "Fraunces" && block.style === "italic" && block.weight === "500",
  );
  if (!dm.length) throw new Error("DM Sans latin não encontrado.");
  if (!frauncesNormal) throw new Error("Fraunces 600 normal latin não encontrado.");
  if (!frauncesItalic) throw new Error("Fraunces 500 italic latin não encontrado.");

  const dmUrls = [...new Set(dm.map((block) => block.url))];
  console.log(`DM Sans URLs latin: ${dmUrls.length}`);
  if (dmUrls.length !== 1) {
    console.warn("DM Sans tem arquivos separados por peso; usando 400/500/700 individuais.");
  }

  const outputs = [];
  if (dmUrls.length === 1) {
    outputs.push({
      family: "DM Sans",
      style: "normal",
      weight: "400 700",
      url: dmUrls[0],
      file: "dm-sans-400-700-latin.woff2",
    });
  } else {
    for (const block of dm) {
      outputs.push({
        family: "DM Sans",
        style: "normal",
        weight: block.weight,
        url: block.url,
        file: `dm-sans-${block.weight}-latin.woff2`,
      });
    }
  }
  outputs.push({
    family: "Fraunces",
    style: "normal",
    weight: "600",
    url: frauncesNormal.url,
    file: "fraunces-600-normal-latin.woff2",
  });
  outputs.push({
    family: "Fraunces",
    style: "italic",
    weight: "500",
    url: frauncesItalic.url,
    file: "fraunces-500-italic-latin.woff2",
  });

  const faces = [];
  for (const output of outputs) {
    const destination = path.join(FONT_DIR, output.file);
    const bytes = await download(output.url, destination);
    console.log(`  ${output.file}  ${Math.round(bytes / 1024)} KB`);
    faces.push(
      [
        "@font-face {",
        `  font-family: "${output.family}";`,
        `  font-style: ${output.style};`,
        `  font-weight: ${output.weight};`,
        "  font-display: swap;",
        `  src: url("${output.file}") format("woff2");`,
        '  unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;',
        "}",
      ].join("\n"),
    );
  }

  const header = [
    "/* Fraunces + DM Sans, self-hosted. Subset latin. */",
    "/* Gerado por scripts/fetch-fonts.mjs. */",
    "",
  ].join("\n");
  await fs.writeFile(path.join(FONT_DIR, "fonts.css"), `${header}${faces.join("\n\n")}\n`, "utf8");
  console.log("OK: assets/fonts/fonts.css");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
