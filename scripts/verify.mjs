import fs from "node:fs";
import path from "node:path";
import { loadPlaywright } from "../.od-skills/web-clone-e1a5b81cd9/scripts/lib/playwright-loader.mjs";

const BASE = "http://127.0.0.1:4173";
const OUT = path.resolve("RECON/verify");
const executablePath =
  process.env.OD_BROWSER_EXECUTABLE_PATH ||
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

const { chromium } = loadPlaywright();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(page, fn, timeout = 10000) {
  const started = Date.now();
  let value;
  while (Date.now() - started < timeout) {
    value = await page.evaluate(fn);
    if (value) return value;
    await sleep(120);
  }
  throw new Error("waitFor timeout: " + fn.toString().slice(0, 120));
}

async function setField(page, selector, value) {
  await page.evaluate(
    ({ selector, value }) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error("campo não encontrado: " + selector);
      element.value = value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    },
    { selector, value }
  );
}

async function click(page, selector) {
  await page.evaluate((value) => {
    const element = document.querySelector(value);
    if (!element) throw new Error("elemento não encontrado: " + value);
    element.click();
  }, selector);
}

function attachDiagnostics(page, diagnostics) {
  page.on("console", (message) => {
    const text = typeof message.text === "function" ? message.text() : message.text;
    const type = typeof message.type === "function" ? message.type() : message.type;
    if (type === "error" || type === "warning") diagnostics.console.push({ type, text });
  });
  page.on("pageerror", (error) => {
    diagnostics.pageErrors.push(String(error && error.message ? error.message : error));
  });
  page.on("response", (response) => {
    const status = response.status();
    const url = response.url();
    if (status >= 400 && url.startsWith(BASE)) {
      diagnostics.failed.push({ status, url });
    }
  });
}

let browser = null;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  browser = await chromium.launch({ executablePath });
  const report = {};
  const diagnostics = { console: [], pageErrors: [], failed: [] };
  const menuData = JSON.parse(fs.readFileSync(path.resolve("data/menu.json"), "utf8"));
  const menuItems = (menuData.categories || []).flatMap((category) => category.items || []);
  const missingMenuImages = menuItems
    .filter((item) => item.image && !fs.existsSync(path.resolve(item.image)))
    .map((item) => item.image);
  const remoteMenuImages = menuItems.filter((item) => /^https?:/i.test(item.image || ""));
  report.assets = {
    items: menuItems.length,
    localImages: menuItems.filter((item) => item.image).length,
    missingMenuImages,
    remoteMenuImages: remoteMenuImages.length,
    sourceUrlFields: menuItems.filter((item) => item.imageUrl).length
  };
  check(missingMenuImages.length === 0, "imagens locais ausentes: " + missingMenuImages.join(", "));
  check(remoteMenuImages.length === 0, "itens usando imagem remota");
  check(report.assets.sourceUrlFields === 0, "menudata ainda expõe imageUrl remoto");
  check(report.assets.localImages === 150, "esperava 150 imagens locais no cardápio");

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  attachDiagnostics(page, diagnostics);

  await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => window.localStorage.clear());
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });

  const featured = await waitFor(
    page,
    () => document.querySelectorAll(".featured-card").length
  );
  check(featured === 6, "esperava 6 destaques, encontrei " + featured);

  report.home = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll(".featured-card"));
    const brand = document.querySelector(".site-header .brand img");
    const brandRect = brand.getBoundingClientRect();
    return {
      title: document.title,
      h1: document.querySelector("h1")?.textContent.trim(),
      featured: cards.map((card) => card.querySelector("h3")?.textContent.trim()),
      status: document.querySelector("[data-status-text]")?.textContent,
      cartBadgeHidden: document.querySelector("[data-cart-count]")?.hasAttribute("hidden"),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      fonts: getComputedStyle(document.body).fontFamily,
      heroLoaded: document.querySelector(".hero__frame img")?.naturalWidth || 0,
      brandLogo: {
        width: Math.round(brandRect.width),
        height: Math.round(brandRect.height)
      },
      ifoodLabel: Array.from(document.querySelectorAll(".shortcut"))
        .map((link) => link.textContent.replace(/\s+/g, " ").trim())
        .find((label) => label.includes("Pedir Delivery (via iFood)"))
    };
  });

  check(report.home.featured.length === 6, "destaques não renderizados");
  check(report.home.brandLogo.width === 64, "logo desktop fora do tamanho esperado");
  check(Boolean(report.home.ifoodLabel), "atalho de delivery do iFood ausente na home");
  check(report.home.overflow <= 1, "home com overflow horizontal: " + report.home.overflow);
  check(report.home.heroLoaded > 0, "imagem hero não carregou");

  await page.screenshot({ path: path.join(OUT, "home-desktop.png") });

  await click(page, ".featured-card__add");
  await sleep(300);
  const badgeAfterHomeAdd = await page.evaluate(
    () => document.querySelector("[data-cart-count]")?.textContent
  );
  check(badgeAfterHomeAdd === "1", "badge do carrinho não atualizou na home");

  await page.goto(BASE + "/cardapio/", { waitUntil: "load", timeout: 30000 });
  const cardCount = await waitFor(
    page,
    () => {
      const cards = document.querySelectorAll(".menu-card");
      return cards.length > 0 ? cards.length : 0;
    },
    15000
  );
  check(cardCount === 156, "esperava 156 itens, encontrei " + cardCount);
  await sleep(500);

  report.menu = await page.evaluate(() => {
    const visible = Array.from(document.querySelectorAll(".menu-card")).filter(
      (card) => !card.hidden
    );
    return {
      sections: document.querySelectorAll(".menu-section").length,
      cards: document.querySelectorAll(".menu-card").length,
      visible: visible.length,
      jumps: document.querySelectorAll(".cat-jump").length,
      results: document.querySelector("[data-results-count]")?.textContent.trim(),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      images: document.querySelectorAll(".menu-card img").length,
      loadingHidden: document.querySelector("[data-menu-loading]")?.hidden,
      statItems: document.querySelector("[data-stat-items]")?.textContent,
      statCategories: document.querySelector("[data-stat-categories]")?.textContent,
      hasDeliveryInput: Boolean(
        document.querySelector('input[name="fulfillment"][value="entrega"]')
      ),
      hasAddressField: Boolean(
        document.querySelector("[data-cart-address], #cart-address")
      ),
      ownDeliveryCopy: /endereço para entrega|taxa de entrega|receber em casa/i.test(
        document.body.innerText
      ),
      ifoodLabel: Array.from(document.querySelectorAll("a"))
        .map((link) => link.textContent.trim())
        .find((label) => label.includes("Pedir Delivery (via iFood)"))
    };
  });

  check(report.menu.sections === 25, "esperava 25 categorias, encontrei " + report.menu.sections);
  check(report.menu.cards === 156, "esperava 156 cards, encontrei " + report.menu.cards);
  check(report.menu.visible === 156, "esperava 156 itens visíveis, encontrei " + report.menu.visible);
  check(report.menu.jumps === 25, "esperava 25 atalhos de categoria");
  check(report.menu.loadingHidden === true, "loading não foi escondido");
  check(report.menu.overflow <= 1, "cardápio com overflow horizontal: " + report.menu.overflow);
  check(report.menu.statItems === "156", "estatística de itens incorreta");
  check(report.menu.statCategories === "25", "estatística de categorias incorreta");
  check(report.menu.hasDeliveryInput === false, "opção de entrega ainda existe no carrinho");
  check(report.menu.hasAddressField === false, "campo de endereço ainda existe no carrinho");
  check(report.menu.ownDeliveryCopy === false, "copy de entrega própria ainda aparece");
  check(report.menu.ifoodLabel === "Pedir Delivery (via iFood)", "atalho do iFood ausente ou ambíguo");

  await page.screenshot({ path: path.join(OUT, "menu-desktop.png") });

  await setField(page, "[data-search]", "waffle");
  await sleep(250);
  report.search = await page.evaluate(() => {
    const visible = Array.from(document.querySelectorAll(".menu-card")).filter(
      (card) => !card.hidden
    );
    return {
      visible: visible.length,
      names: visible.slice(0, 3).map((card) => card.querySelector("h3").textContent.trim()),
      results: document.querySelector("[data-results-count]")?.textContent.trim(),
      emptyHidden: document.querySelector("[data-menu-empty]")?.hidden
    };
  });
  check(report.search.visible > 0, "busca por waffle não retornou itens");
  check(
    report.search.names.every((name) => /waffle/i.test(name)),
    "busca retornou item fora do termo: " + report.search.names.join(", ")
  );

  await click(page, "[data-search-clear]");
  await sleep(200);

  await click(page, '[data-filter="sem-gluten"]');
  await sleep(200);
  report.filterOne = await page.evaluate(() => {
    const visible = Array.from(document.querySelectorAll(".menu-card")).filter(
      (card) => !card.hidden
    );
    const missing = visible.filter(
      (card) => !card.querySelector(".menu-card__tags")?.textContent.includes("Sem glúten")
    ).length;
    return {
      visible: visible.length,
      missing,
      filterPressed: document.querySelector('[data-filter="sem-gluten"]').getAttribute("aria-pressed"),
      results: document.querySelector("[data-results-count]")?.textContent.trim()
    };
  });
  check(report.filterOne.visible > 0, "filtro sem glúten não retornou itens");
  check(report.filterOne.missing === 0, "filtro sem glúten incluiu item sem o selo");

  await click(page, '[data-filter="zero-lactose"]');
  await sleep(200);
  report.filterTwo = await page.evaluate(() => {
    const visible = Array.from(document.querySelectorAll(".menu-card")).filter(
      (card) => !card.hidden
    );
    return {
      visible: visible.length,
      emptyHidden: document.querySelector("[data-menu-empty]")?.hidden,
      results: document.querySelector("[data-results-count]")?.textContent.trim()
    };
  });
  check(report.filterTwo.visible > 0, "filtros combinados não retornaram itens");

  await click(page, "[data-clear-all]");
  await sleep(200);
  const cleared = await page.evaluate(
    () => Array.from(document.querySelectorAll(".menu-card")).filter((card) => !card.hidden).length
  );
  check(cleared === 156, "limpar filtros não restaurou todos os itens");

  await click(page, ".menu-card__add");
  await sleep(250);
  const badgeBeforeCart = await page.evaluate(
    () => document.querySelector("[data-cart-count]")?.textContent
  );
  check(badgeBeforeCart === "2", "badge esperado 2, encontrei " + badgeBeforeCart);

  await click(page, ".site-header .cart-link");
  await sleep(450);
  report.cartOpen = await page.evaluate(() => ({
    open: document.querySelector("[data-cart-drawer]")?.classList.contains("is-open"),
    aria: document.querySelector("[data-cart-drawer]")?.getAttribute("aria-hidden"),
    locked: document.documentElement.classList.contains("is-locked"),
    lines: document.querySelectorAll(".cart-item").length,
    subtotal: document.querySelector("[data-cart-subtotal]")?.textContent,
    overlayHidden: document.querySelector("[data-cart-overlay]")?.hidden
  }));
  check(report.cartOpen.open === true, "carrinho não abriu");
  check(report.cartOpen.aria === "false", "aria-hidden não foi atualizado");
  check(report.cartOpen.locked === true, "scroll do body não foi travado");
  check(report.cartOpen.lines === 2, "esperava 2 linhas no carrinho, encontrei " + report.cartOpen.lines);
  check(report.cartOpen.overlayHidden === false, "overlay deveria estar visível");

  await click(page, "[data-cart-inc]");
  await sleep(250);
  report.cartQty = await page.evaluate(() => ({
    count: document.querySelector("[data-cart-count]")?.textContent,
    subtotal: document.querySelector("[data-cart-subtotal]")?.textContent,
    label: document.querySelector("[data-cart-count-label]")?.textContent
  }));
  check(report.cartQty.count === "3", "quantidade não incrementou");
  check(report.cartQty.label.includes("3"), "rótulo do carrinho não atualizou");

  await setField(page, "[data-cart-name]", "Ana Souza");
  await page.evaluate(() => {
    const radio = document.querySelector('input[name="fulfillment"][value="encomenda"]');
    radio.checked = true;
    radio.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await sleep(200);
  const deliveryFieldsGone = await page.evaluate(
    () => !document.querySelector("[data-cart-address-wrap]") && !document.querySelector("[data-cart-address]")
  );
  check(deliveryFieldsGone === true, "campos de endereço ainda existem no carrinho");
  await setField(page, "[data-cart-pickup-time]", "Sábado às 10h");
  await setField(page, "[data-cart-payment]", "pix");
  await setField(page, "[data-cart-notes]", "Sem cebola, por favor.");
  await setField(page, "[data-cart-item-note]", "Leite sem lactose");

  await page.evaluate(() => {
    window.__waUrl = null;
    window.open = (url) => {
      window.__waUrl = url;
      return { closed: false };
    };
  });
  await click(page, "[data-cart-submit]");
  await sleep(350);
  report.cartSubmit = await page.evaluate(() => {
    const raw = window.__waUrl || "";
    const text = raw ? decodeURIComponent(raw.split("text=")[1] || "") : "";
    return {
      url: raw,
      text,
      status: document.querySelector("[data-cart-status]")?.textContent.trim(),
      mode: document.querySelector("[data-cart-mode]")?.textContent.trim()
    };
  });
  check(report.cartSubmit.url.startsWith("https://wa.me/5562982106242"), "URL do pedido incorreta");
  check(report.cartSubmit.text.includes("Gostaria de fazer um pedido pelo site"), "saudação do pedido incorreta");
  check(report.cartSubmit.text.includes("*Cliente:* Ana Souza"), "nome não entrou na mensagem");
  check(report.cartSubmit.text.includes("*Modalidade:* Encomenda Antecipada"), "modalidade não entrou na mensagem");
  check(report.cartSubmit.text.includes("*Horário previsto:* Sábado às 10h"), "horário não entrou na mensagem");
  check(report.cartSubmit.text.includes("*Pagamento no balcão:* Pix"), "pagamento não entrou na mensagem");
  check(report.cartSubmit.text.includes("*Observações gerais:* Sem cebola, por favor."), "observação geral não entrou na mensagem");
  check(report.cartSubmit.text.includes("_Obs: Leite sem lactose_"), "observação do item não entrou na mensagem");
  check(report.cartSubmit.text.includes("*Total estimado:*"), "total estimado não entrou na mensagem");
  check(report.cartSubmit.text.includes("Aguardo a confirmação de vocês!"), "fechamento da mensagem não entrou");
  check(!/endereço|entrega|taxa de entrega/i.test(report.cartSubmit.text), "mensagem ainda menciona entrega");
  check(report.cartSubmit.mode === "Encomenda Antecipada", "resumo não atualizou a modalidade");
  check(report.cartSubmit.status.length > 0, "status do pedido vazio");

  await page.screenshot({ path: path.join(OUT, "menu-cart.png") });

  await click(page, "[data-cart-close]");
  await sleep(450);
  const cartClosed = await page.evaluate(() => ({
    open: document.querySelector("[data-cart-drawer]")?.classList.contains("is-open"),
    aria: document.querySelector("[data-cart-drawer]")?.getAttribute("aria-hidden"),
    locked: document.documentElement.classList.contains("is-locked")
  }));
  check(cartClosed.open === false, "carrinho não fechou");
  check(cartClosed.aria === "true", "aria-hidden não voltou para true");
  check(cartClosed.locked === false, "scroll não foi liberado");

  const persisted = await page.evaluate(() => {
    const cart = JSON.parse(localStorage.getItem("biano_cart_v1") || "{}");
    return {
      items: cart.items?.length,
      fulfillment: cart.fulfillment,
      name: cart.customer?.name,
      pickupTime: cart.pickupTime,
      payment: cart.payment,
      note: cart.items?.[0]?.note
    };
  });
  check(persisted.items === 2, "carrinho não persistiu: " + JSON.stringify(persisted));
  check(persisted.fulfillment === "encomenda", "modalidade não persistiu");
  check(persisted.name === "Ana Souza", "nome não persistiu");
  check(persisted.pickupTime === "Sábado às 10h", "horário não persistiu");
  check(persisted.payment === "pix", "pagamento não persistiu");
  check(persisted.note === "Leite sem lactose", "observação do item não persistiu");

  await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await sleep(600);

  const future = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  await setField(page, "#reserva-nome", "Carlos Lima");
  await setField(page, "#reserva-data", future);
  await setField(page, "#reserva-horario", "19:00");
  await setField(page, "#reserva-pessoas", "4");
  await setField(page, "#reserva-ocasiao", "Aniversário");
  await setField(page, "#reserva-observacao", "Mesa mais reservada, se possível.");
  await page.evaluate(() => {
    window.__waUrl = null;
    window.open = (url) => {
      window.__waUrl = url;
      return { closed: false };
    };
  });
  await click(page, '[data-form="reserve"] button[type="submit"]');
  await sleep(350);
  report.reserve = await page.evaluate(() => {
    const raw = window.__waUrl || "";
    const text = raw ? decodeURIComponent(raw.split("text=")[1] || "") : "";
    return {
      url: raw,
      text,
      status: document.querySelector('[data-form="reserve"] [data-form-status]')?.textContent.trim()
    };
  });
  check(report.reserve.url.startsWith("https://wa.me/5562982106242"), "reserva com URL incorreta");
  check(report.reserve.text.includes("Carlos Lima"), "nome da reserva não entrou");
  check(report.reserve.text.includes("19:00"), "horário da reserva não entrou");
  check(report.reserve.text.includes("4"), "pessoas da reserva não entrou");

  await setField(page, "#evento-nome", "Marina Alves");
  await setField(page, "#evento-tipo", "Confraternização");
  await setField(page, "#evento-data", future);
  await setField(page, "#evento-pessoas", "30");
  await setField(page, "#evento-horario", "18:00");
  await setField(page, "#evento-observacao", "Precisamos de espaço para 30 pessoas.");
  await page.evaluate(() => {
    window.__waUrl = null;
    window.open = (url) => {
      window.__waUrl = url;
      return { closed: false };
    };
  });
  await click(page, '[data-form="event"] button[type="submit"]');
  await sleep(350);
  report.event = await page.evaluate(() => {
    const raw = window.__waUrl || "";
    const text = raw ? decodeURIComponent(raw.split("text=")[1] || "") : "";
    return { url: raw, text };
  });
  check(report.event.url.startsWith("https://wa.me/5562982106242"), "evento com URL incorreta");
  check(report.event.text.includes("Marina Alves"), "nome do evento não entrou");
  check(report.event.text.includes("30"), "pessoas do evento não entrou");

  await click(page, ".footer__bottom [data-privacy-open]");
  await sleep(250);
  const dialogOpen = await page.evaluate(() => document.querySelector("#privacy-dialog")?.open);
  check(dialogOpen === true, "política de privacidade não abriu");
  await page.screenshot({ path: path.join(OUT, "home-privacy.png") });
  await click(page, "#privacy-dialog [data-privacy-close]");
  await sleep(200);
  const dialogClosed = await page.evaluate(() => document.querySelector("#privacy-dialog")?.open);
  check(dialogClosed === false, "política de privacidade não fechou");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  attachDiagnostics(mobile, diagnostics);
  await mobile.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await mobile.evaluate(() => window.localStorage.clear());
  await mobile.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await sleep(500);
  report.mobileHome = await mobile.evaluate(() => {
    const brand = document.querySelector(".site-header .brand img");
    const brandRect = brand.getBoundingClientRect();
    const toggleIcon = document.querySelector("[data-menu-toggle] svg");
    const toggleRect = toggleIcon.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      toggleVisible: getComputedStyle(document.querySelector("[data-menu-toggle]")).display !== "none",
      navHidden: getComputedStyle(document.querySelector(".primary-nav")).display === "none",
      brandLogo: {
        width: Math.round(brandRect.width),
        height: Math.round(brandRect.height)
      },
      toggleIcon: {
        width: Math.round(toggleRect.width),
        height: Math.round(toggleRect.height)
      },
      offenders: Array.from(document.querySelectorAll("*"))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName.toLowerCase(),
            className: typeof element.className === "string" ? element.className : "",
            right: Math.round(rect.right),
            left: Math.round(rect.left),
            width: Math.round(rect.width)
          };
        })
        .filter((entry) => entry.right > window.innerWidth + 1 || entry.left < -1)
        .slice(0, 12)
    };
  });
  check(
    report.mobileHome.overflow <= 1,
    "home mobile com overflow: " +
      report.mobileHome.overflow +
      " · " +
      JSON.stringify(report.mobileHome.offenders)
  );
  check(report.mobileHome.toggleVisible === true, "botão do menu mobile não aparece");
  check(report.mobileHome.navHidden === true, "nav desktop não foi escondida no mobile");
  check(report.mobileHome.brandLogo.width === 52, "logo mobile fora do tamanho esperado");
  check(report.mobileHome.toggleIcon.width === 20, "ícone do menu mobile fora do tamanho esperado");

  await mobile.screenshot({ path: path.join(OUT, "home-mobile.png") });
  await click(mobile, "[data-menu-toggle]");
  await sleep(350);
  const mobileMenu = await mobile.evaluate(() => ({
    open: document.querySelector("#mobile-menu")?.classList.contains("is-open"),
    aria: document.querySelector("#mobile-menu")?.getAttribute("aria-hidden"),
    expanded: document.querySelector("[data-menu-toggle]")?.getAttribute("aria-expanded")
  }));
  check(mobileMenu.open === true, "menu mobile não abriu");
  check(mobileMenu.aria === "false", "aria-hidden do menu mobile incorreto");
  check(mobileMenu.expanded === "true", "aria-expanded do menu mobile incorreto");
  await mobile.screenshot({ path: path.join(OUT, "home-mobile-menu.png") });
  await click(mobile, "[data-menu-close]");
  await sleep(300);

  await mobile.goto(BASE + "/cardapio/", { waitUntil: "load", timeout: 30000 });
  await waitFor(mobile, () => document.querySelectorAll(".menu-card").length === 156, 15000);
  await sleep(400);
  report.mobileMenuPage = await mobile.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cardDisplay: getComputedStyle(document.querySelector(".menu-card")).display,
    catbarVisible: getComputedStyle(document.querySelector(".menu-catbar")).position
  }));
  check(report.mobileMenuPage.overflow <= 1, "cardápio mobile com overflow: " + report.mobileMenuPage.overflow);
  check(report.mobileMenuPage.cardDisplay === "grid", "card mobile não entrou no layout horizontal");
  await mobile.screenshot({ path: path.join(OUT, "menu-mobile.png") });

  await click(mobile, ".menu-card__add");
  await sleep(250);
  await click(mobile, ".site-header .cart-link");
  await sleep(450);
  const mobileCart = await mobile.evaluate(() => {
    const drawer = document.querySelector("[data-cart-drawer]");
    const note = document.querySelector("[data-cart-item-note]");
    const submit = document.querySelector("[data-cart-submit]");
    return {
      open: drawer?.classList.contains("is-open"),
      radius: getComputedStyle(drawer).borderTopLeftRadius,
      overflow: drawer.scrollWidth - drawer.clientWidth,
      lines: document.querySelectorAll(".cart-item").length,
      hasNote: Boolean(note),
      noteHeight: note ? Math.round(note.getBoundingClientRect().height) : 0,
      hasPickupTime: Boolean(document.querySelector("[data-cart-pickup-time]")),
      hasPayment: Boolean(document.querySelector("[data-cart-payment]")),
      submitHeight: submit ? Math.round(submit.getBoundingClientRect().height) : 0
    };
  });
  report.mobileCart = mobileCart;
  check(mobileCart.open === true, "carrinho mobile não abriu");
  check(mobileCart.overflow <= 1, "carrinho mobile com overflow: " + mobileCart.overflow);
  check(
    mobileCart.lines === 1,
    "item mobile não entrou no carrinho: " + JSON.stringify(mobileCart)
  );
  check(mobileCart.hasNote === true, "campo de observação do item não apareceu");
  check(mobileCart.noteHeight >= 44, "alvo de toque da observação menor que 44px");
  check(mobileCart.hasPickupTime === true, "campo de horário não apareceu");
  check(mobileCart.hasPayment === true, "campo de pagamento não apareceu");
  check(mobileCart.submitHeight >= 48, "CTA do WhatsApp menor que 48px");
  await mobile.screenshot({ path: path.join(OUT, "menu-mobile-cart.png") });

  report.diagnostics = {
    consoleErrors: diagnostics.console.filter((entry) => entry.type === "error"),
    consoleWarnings: diagnostics.console.filter((entry) => entry.type === "warning"),
    pageErrors: diagnostics.pageErrors,
    failedResponses: diagnostics.failed
  };

  check(diagnostics.pageErrors.length === 0, "erros de página: " + diagnostics.pageErrors.join(" | "));
  check(
    diagnostics.console.filter((entry) => entry.type === "error").length === 0,
    "erros de console: " + JSON.stringify(diagnostics.console)
  );
  check(diagnostics.failed.length === 0, "requisições falharam: " + JSON.stringify(diagnostics.failed));

  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}

main().catch(async (error) => {
  console.error("VERIFY_FAILED");
  console.error(error && error.stack ? error.stack : error);
  if (browser) {
    await Promise.race([
      browser.close().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 5000))
    ]);
  }
  process.exit(1);
});
