(function () {
  "use strict";

  var B = window.Biano;
  if (!B) return;

  var TAG_LABELS = {
    "sem-gluten": "Sem glúten",
    "zero-lactose": "Zero lactose",
    "fit-low-carb": "Low carb",
    "18+": "18+"
  };

  var FULFILLMENT_LABELS = {
    balcao: "Retirada no Balcão",
    encomenda: "Encomenda Antecipada"
  };

  var PAYMENT_LABELS = {
    pix: "Pix",
    credito: "Cartão de Crédito",
    debito: "Cartão de Débito",
    dinheiro: "Dinheiro"
  };

  var state = {
    data: null,
    items: [],
    byId: new Map(),
    query: "",
    filters: new Set(),
    activeCat: null,
    sheetOpen: false,
    lastFocus: null,
    cart: B.readCart()
  };

  var els = {};

  function normalize(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function tagMarkup(tag) {
    var label = TAG_LABELS[tag] || tag;
    var ageClass = tag === "18+" ? " tag--age" : "";
    return '<span class="tag' + ageClass + '">' + B.escapeHTML(label) + "</span>";
  }

  function itemMarkup(item) {
    var image = item.image
      ? '<img src="' +
        B.escapeHTML(B.root + item.image) +
        '" alt="' +
        B.escapeHTML(item.imageAlt || item.name) +
        '" loading="lazy" decoding="async" width="400" height="500">'
      : '<span class="menu-card__noimg">' +
        B.escapeHTML(item.name) +
        "<span>Foto em breve</span></span>";

    var description = item.description
      ? '<p class="menu-card__desc">' + B.escapeHTML(item.description) + "</p>"
      : "";

    var tags = item.tags.length
      ? '<div class="menu-card__tags">' + item.tags.map(tagMarkup).join("") + "</div>"
      : "";

    var from = item.priceFrom
      ? '<small>A partir de</small> '
      : "";

    return (
      '<article class="menu-card" id="item-' +
      B.escapeHTML(item.id) +
      '" data-id="' +
      B.escapeHTML(item.id) +
      '" data-od-id="menu-item-' +
      B.escapeHTML(item.id) +
      '">' +
      '<div class="menu-card__media">' +
      image +
      "</div>" +
      '<div class="menu-card__body">' +
      '<p class="menu-card__kicker">' +
      B.escapeHTML(item.categoryName) +
      "</p>" +
      "<h3>" +
      B.escapeHTML(item.name) +
      "</h3>" +
      description +
      tags +
      '<div class="menu-card__foot">' +
      '<span class="menu-card__price">' +
      from +
      B.money(item.price) +
      "</span>" +
      '<button class="btn btn--outline menu-card__add" type="button" data-add="' +
      B.escapeHTML(item.id) +
      '" aria-label="Adicionar ' +
      B.escapeHTML(item.name) +
      ' ao pedido">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' +
      "Adicionar" +
      "</button>" +
      "</div>" +
      "</div>" +
      "</article>"
    );
  }

  function categoryMarkup(category) {
    var count = category.items.length;
    return (
      '<section class="menu-section" id="cat-' +
      B.escapeHTML(category.id) +
      '" data-category="' +
      B.escapeHTML(category.id) +
      '">' +
      '<div class="container">' +
      '<div class="menu-section__head">' +
      "<h2>" +
      B.escapeHTML(category.name) +
      "</h2>" +
      '<span class="menu-section__count">' +
      count +
      (count === 1 ? " item" : " itens") +
      "</span>" +
      "</div>" +
      '<div class="menu-grid">' +
      category.items.map(itemMarkup).join("") +
      "</div>" +
      "</div>" +
      "</section>"
    );
  }

  function buildMenu(data) {
    els.sections.innerHTML = data.categories.map(categoryMarkup).join("");
    els.catTrack.innerHTML = data.categories
      .map(function (category) {
        return (
          '<button class="cat-jump" type="button" data-cat-target="' +
          B.escapeHTML(category.id) +
          '">' +
          B.escapeHTML(category.name) +
          "</button>"
        );
      })
      .join("");

    state.items = [];
    state.byId = new Map();

    data.categories.forEach(function (category) {
      category.section = document.getElementById("cat-" + category.id);
      category.items.forEach(function (item) {
        item.card = document.getElementById("item-" + item.id);
        item.searchText = normalize(
          item.name + " " + (item.description || "") + " " + item.categoryName
        );
        state.items.push(item);
        state.byId.set(item.id, item);
      });
    });

    if (els.statItems) els.statItems.textContent = String(data.meta.itemCount);
    if (els.statCategories) {
      els.statCategories.textContent = String(data.meta.categoryCount);
    }

    els.loading.hidden = true;
    applyFilters();
  }

  function matches(item) {
    if (state.filters.size) {
      var tags = item.tags || [];
      var ok = true;
      state.filters.forEach(function (filter) {
        if (tags.indexOf(filter) === -1) ok = false;
      });
      if (!ok) return false;
    }

    var query = normalize(state.query).trim();
    if (!query) return true;
    var tokens = query.split(/\s+/).filter(Boolean);
    return tokens.every(function (token) {
      return item.searchText.indexOf(token) !== -1;
    });
  }

  function setActiveCat(id, scrollIntoView) {
    if (!id || state.activeCat === id) return;
    state.activeCat = id;
    B.$$(".cat-jump").forEach(function (button) {
      button.classList.toggle(
        "is-active",
        button.getAttribute("data-cat-target") === id
      );
    });

    if (scrollIntoView) {
      var active = document.querySelector('.cat-jump[data-cat-target="' + id + '"]');
      if (active && els.catTrack) {
        var left = active.offsetLeft - els.catTrack.clientWidth / 2 + active.offsetWidth / 2;
        els.catTrack.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
      }
    }
  }

  function applyFilters() {
    if (!state.data) return;

    var active =
      normalize(state.query).trim().length > 0 || state.filters.size > 0;
    var matched = 0;
    var firstVisible = null;

    state.items.forEach(function (item) {
      var visible = matches(item);
      if (item.card) item.card.hidden = !visible;
      if (visible) {
        matched += 1;
        if (!firstVisible) firstVisible = item.categoryId;
      }
    });

    state.data.categories.forEach(function (category) {
      var visible = category.items.some(matches);
      if (category.section) category.section.hidden = !visible;
      var jump = document.querySelector(
        '.cat-jump[data-cat-target="' + category.id + '"]'
      );
      if (jump) jump.hidden = !visible;
    });

    if (els.results) {
      els.results.innerHTML = active
        ? "Mostrando <strong>" +
          matched +
          "</strong> de " +
          state.data.meta.itemCount +
          " itens"
        : "<strong>" +
          state.data.meta.itemCount +
          "</strong> itens em " +
          state.data.meta.categoryCount +
          " categorias";
    }

    if (els.clearAll) els.clearAll.hidden = !active;
    if (els.empty) els.empty.hidden = matched > 0;
    if (els.emptyQuery) {
      els.emptyQuery.textContent = state.query.trim()
        ? 'para "' + state.query.trim() + '"'
        : "com esses filtros";
    }
    if (els.main) els.main.classList.toggle("is-filtered", active);

    if (matched > 0) {
      setActiveCat(firstVisible, false);
      updateActiveOnScroll();
    }
  }

  function clearAll(focusSearch) {
    state.query = "";
    state.filters.clear();
    if (els.search) els.search.value = "";
    if (els.searchClear) els.searchClear.hidden = true;
    B.$$("[data-filter]").forEach(function (button) {
      button.setAttribute("aria-pressed", "false");
    });
    applyFilters();
    if (focusSearch && els.search) els.search.focus();
  }

  function setupMenuEvents() {
    if (els.search) {
      els.search.addEventListener("input", function () {
        state.query = els.search.value;
        if (els.searchClear) els.searchClear.hidden = !els.search.value;
        applyFilters();
      });
    }

    if (els.searchClear) {
      els.searchClear.addEventListener("click", function () {
        state.query = "";
        els.search.value = "";
        els.searchClear.hidden = true;
        applyFilters();
        els.search.focus();
      });
    }

    B.$$("[data-filter]").forEach(function (button) {
      button.addEventListener("click", function () {
        var filter = button.getAttribute("data-filter");
        var pressed = button.getAttribute("aria-pressed") === "true";
        if (pressed) {
          state.filters.delete(filter);
        } else {
          state.filters.add(filter);
        }
        button.setAttribute("aria-pressed", String(!pressed));
        applyFilters();
      });
    });

    if (els.clearAll) {
      els.clearAll.addEventListener("click", function () {
        clearAll(true);
      });
    }

    if (els.emptyClear) {
      els.emptyClear.addEventListener("click", function () {
        clearAll(true);
      });
    }

    if (els.catTrack) {
      els.catTrack.addEventListener("click", function (event) {
        var button = event.target.closest("[data-cat-target]");
        if (!button) return;
        var id = button.getAttribute("data-cat-target");
        var section = document.getElementById("cat-" + id);
        if (!section) return;
        setActiveCat(id, true);
        section.scrollIntoView({ behavior: "smooth", block: "start" });
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, "", "#cat-" + id);
        }
      });
    }

    if (els.sections) {
      els.sections.addEventListener("click", function (event) {
        var button = event.target.closest("[data-add]");
        if (!button) return;
        var id = button.getAttribute("data-add");
        var item = state.byId.get(id);
        B.addToCart(id, 1);
        B.toast((item ? item.name : "Item") + " adicionado ao pedido.", {
          actionLabel: "Ver pedido",
          onAction: openCart
        });
      });
    }

    if (els.retry) {
      els.retry.addEventListener("click", function () {
        window.location.reload();
      });
    }

    var lastScroll = 0;
    window.addEventListener(
      "scroll",
      function () {
        var now = Date.now();
        if (now - lastScroll < 100) return;
        lastScroll = now;
        updateActiveOnScroll();
      },
      { passive: true }
    );
  }

  function updateActiveOnScroll() {
    if (!state.data) return;
    var header = document.querySelector(".site-header");
    var catbar = document.querySelector(".menu-catbar");
    var offset =
      (header ? header.offsetHeight : 64) + (catbar ? catbar.offsetHeight : 0) + 24;
    var current = null;

    state.data.categories.forEach(function (category) {
      if (!category.section || category.section.hidden) return;
      var rect = category.section.getBoundingClientRect();
      if (rect.top - offset <= 0) current = category.id;
    });

    if (!current) {
      var first = state.data.categories.filter(function (category) {
        return !category.section.hidden;
      })[0];
      current = first ? first.id : null;
    }

    if (current) setActiveCat(current, true);
  }

  function cartItems() {
    return state.cart.items
      .map(function (line) {
        return { line: line, item: state.byId.get(line.id) };
      })
      .filter(function (entry) {
        return entry.item;
      });
  }

  function cartTotal(entries) {
    return entries.reduce(function (total, entry) {
      return total + entry.item.price * entry.line.qty;
    }, 0);
  }

  function cartItemMarkup(entry) {
    var item = entry.item;
    var line = entry.line;
    var image = item.image
      ? '<img src="' +
        B.escapeHTML(B.root + item.image) +
        '" alt="" loading="lazy" decoding="async" width="64" height="80">'
      : '<span class="menu-card__noimg">' +
        B.escapeHTML(item.name) +
        "<span>Foto em breve</span></span>";

    return (
      '<li class="cart-item" data-line="' +
      B.escapeHTML(item.id) +
      '">' +
      '<div class="cart-item__media">' +
      image +
      "</div>" +
      "<div>" +
      '<p class="cart-item__name">' +
      B.escapeHTML(item.name) +
      "</p>" +
      '<p class="cart-item__price">' +
      B.money(item.price) +
      " cada</p>" +
      '<div class="cart-item__qty">' +
      '<button type="button" data-cart-dec="' +
      B.escapeHTML(item.id) +
      '" aria-label="Diminuir quantidade de ' +
      B.escapeHTML(item.name) +
      '">−</button>' +
      '<span aria-hidden="true">' +
      line.qty +
      "</span>" +
      '<button type="button" data-cart-inc="' +
      B.escapeHTML(item.id) +
      '" aria-label="Aumentar quantidade de ' +
      B.escapeHTML(item.name) +
      '">+</button>' +
      "</div>" +
      '<div class="cart-item__note">' +
      '<label class="sr-only" for="cart-item-note-' +
      B.escapeHTML(item.id) +
      '">Observação para ' +
      B.escapeHTML(item.name) +
      "</label>" +
      '<input id="cart-item-note-' +
      B.escapeHTML(item.id) +
      '" type="text" data-cart-item-note="' +
      B.escapeHTML(item.id) +
      '" maxlength="160" placeholder="Observação do item (opcional)" value="' +
      B.escapeHTML(line.note || "") +
      '">' +
      "</div>" +
      "</div>" +
      "<div>" +
      '<p class="cart-item__line">' +
      B.money(item.price * line.qty) +
      "</p>" +
      '<button type="button" class="cart-item__remove" data-cart-remove="' +
      B.escapeHTML(item.id) +
      '">Remover</button>' +
      "</div>" +
      "</li>"
    );
  }

  function renderSummary(entries) {
    var total = cartTotal(entries);
    var count = entries.reduce(function (sum, entry) {
      return sum + entry.line.qty;
    }, 0);

    if (els.subtotal) els.subtotal.textContent = B.money(total);
    if (els.total) els.total.textContent = B.money(total);
    if (els.countLabel) {
      els.countLabel.textContent =
        count === 0
          ? "Seu pedido está vazio"
          : count + (count === 1 ? " item no pedido" : " itens no pedido");
    }
    if (els.live) {
      els.live.textContent =
        count === 0 ? "Pedido vazio" : count + " itens no pedido";
    }
    if (els.mode) {
      els.mode.textContent =
        FULFILLMENT_LABELS[state.cart.fulfillment] || FULFILLMENT_LABELS.balcao;
    }
    if (els.modeValue) {
      els.modeValue.textContent = "Sem taxa";
    }
    if (els.note) {
      els.note.textContent =
        state.cart.fulfillment === "encomenda"
          ? "Encomenda antecipada para retirada. A equipe confirma o horário pelo WhatsApp."
          : "Retirada no balcão do Café Biano. O pagamento é feito no local.";
    }
  }

  function syncCartFields() {
    if (els.name) els.name.value = state.cart.customer.name || "";
    if (els.pickupTime) els.pickupTime.value = state.cart.pickupTime || "";
    if (els.payment) els.payment.value = state.cart.payment || "";
    if (els.notes) els.notes.value = state.cart.notes || "";
    B.$$('[name="fulfillment"]', els.drawer).forEach(function (radio) {
      radio.checked = radio.value === state.cart.fulfillment;
    });
  }

  function renderCart() {
    var entries = cartItems();

    if (entries.length !== state.cart.items.length) {
      state.cart.items = entries.map(function (entry) {
        return entry.line;
      });
      state.cart = B.saveCart(state.cart);
    }

    if (els.list) {
      els.list.innerHTML = entries.map(cartItemMarkup).join("");
      els.list.hidden = entries.length === 0;
    }
    if (els.emptyCart) els.emptyCart.hidden = entries.length > 0;
    if (els.checkout) els.checkout.hidden = entries.length === 0;
    if (els.submit) els.submit.disabled = entries.length === 0;

    syncCartFields();
    renderSummary(entries);
  }

  function persistCart() {
    state.cart = B.saveCart(state.cart);
  }

  function openCart() {
    if (state.sheetOpen || !els.drawer) return;
    state.sheetOpen = true;
    state.lastFocus = document.activeElement;
    state.cart = B.readCart();
    renderCart();

    els.overlay.hidden = false;
    window.requestAnimationFrame(function () {
      if (els.overlay) els.overlay.classList.add("is-open");
    });
    els.drawer.classList.add("is-open");
    els.drawer.removeAttribute("inert");
    els.drawer.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("is-locked");

    window.setTimeout(function () {
      var target = els.close || els.name;
      if (target) target.focus();
    }, 80);

    if (window.history && window.history.replaceState && window.location.hash !== "#carrinho") {
      window.history.replaceState(null, "", "#carrinho");
    }
  }

  function closeCart(skipRestore) {
    if (!state.sheetOpen) return;
    state.sheetOpen = false;
    els.drawer.classList.remove("is-open");
    els.drawer.setAttribute("inert", "");
    els.drawer.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("is-locked");
    if (els.overlay) {
      els.overlay.classList.remove("is-open");
      window.setTimeout(function () {
        if (!state.sheetOpen && els.overlay) els.overlay.hidden = true;
      }, 300);
    }

    if (
      window.history &&
      window.history.replaceState &&
      window.location.hash === "#carrinho"
    ) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }

    if (!skipRestore && state.lastFocus) {
      state.lastFocus.focus();
    }
  }

  function setupCart() {
    if (!els.drawer) return;

    B.$$("[data-cart-open]").forEach(function (button) {
      button.addEventListener("click", function (event) {
        event.preventDefault();
        openCart();
      });
    });

    B.$$("[data-cart-close]").forEach(function (button) {
      button.addEventListener("click", function () {
        closeCart();
      });
    });

    if (els.overlay) {
      els.overlay.addEventListener("click", function () {
        closeCart();
      });
    }

    document.addEventListener("keydown", function (event) {
      if (!state.sheetOpen) return;
      if (event.key === "Escape") {
        closeCart();
      } else {
        B.trapFocus(els.drawer, event);
      }
    });

    els.drawer.addEventListener("click", function (event) {
      var inc = event.target.closest("[data-cart-inc]");
      var dec = event.target.closest("[data-cart-dec]");
      var remove = event.target.closest("[data-cart-remove]");
      var id = inc
        ? inc.getAttribute("data-cart-inc")
        : dec
          ? dec.getAttribute("data-cart-dec")
          : remove
            ? remove.getAttribute("data-cart-remove")
            : null;
      if (!id) return;

      var line = state.cart.items.filter(function (entry) {
        return entry.id === id;
      })[0];
      if (!line) return;

      if (inc) {
        line.qty = Math.min(99, line.qty + 1);
      } else if (dec) {
        line.qty -= 1;
      } else {
        line.qty = 0;
      }

      if (line.qty <= 0) {
        state.cart.items = state.cart.items.filter(function (entry) {
          return entry.id !== id;
        });
      }

      persistCart();
      renderCart();

      var selector = inc
        ? '[data-cart-inc="' + id + '"]'
        : dec
          ? '[data-cart-dec="' + id + '"]'
          : '[data-cart-remove="' + id + '"]';
      window.requestAnimationFrame(function () {
        var control = els.drawer.querySelector(selector);
        if (control) {
          control.focus();
        } else if (els.submit) {
          els.submit.focus();
        }
      });
    });

    els.drawer.addEventListener("input", function (event) {
      var noteInput = event.target.closest("[data-cart-item-note]");
      if (event.target === els.name) {
        state.cart.customer.name = els.name.value;
        persistCart();
      } else if (event.target === els.pickupTime) {
        state.cart.pickupTime = els.pickupTime.value;
        persistCart();
      } else if (event.target === els.notes) {
        state.cart.notes = els.notes.value;
        persistCart();
      } else if (noteInput) {
        var noteId = noteInput.getAttribute("data-cart-item-note");
        state.cart.items.forEach(function (line) {
          if (line.id === noteId) line.note = noteInput.value;
        });
        persistCart();
      }
    });

    els.drawer.addEventListener("change", function (event) {
      if (event.target.name === "fulfillment") {
        state.cart.fulfillment =
          event.target.value === "encomenda" ? "encomenda" : "balcao";
        persistCart();
        renderSummary(cartItems());
      } else if (event.target === els.payment) {
        state.cart.payment = PAYMENT_LABELS[els.payment.value]
          ? els.payment.value
          : "";
        persistCart();
      }
    });

    if (els.form) {
      els.form.addEventListener("submit", submitOrder);
    }
  }

  function setCartStatus(message, isError, link) {
    if (!els.status) return;
    els.status.classList.toggle("is-error", Boolean(isError));
    els.status.textContent = "";
    if (link) {
      var anchor = document.createElement("a");
      anchor.href = link;
      anchor.target = "_blank";
      anchor.rel = "noopener";
      anchor.textContent = message;
      els.status.appendChild(anchor);
    } else {
      els.status.textContent = message;
    }
  }

  function submitOrder(event) {
    event.preventDefault();

    var entries = cartItems();
    if (!entries.length) {
      setCartStatus("Adicione itens ao pedido antes de enviar.", true);
      if (els.search) els.search.focus();
      closeCart();
      return;
    }

    var name = els.name;
    if (!name.value.trim()) {
      name.setAttribute("aria-invalid", "true");
      setCartStatus("Informe seu nome para identificarmos o pedido.", true);
      name.focus();
      return;
    }
    name.removeAttribute("aria-invalid");

    state.cart.customer.name = name.value.trim();
    state.cart.pickupTime = els.pickupTime ? els.pickupTime.value.trim() : "";
    state.cart.payment =
      els.payment && PAYMENT_LABELS[els.payment.value] ? els.payment.value : "";
    state.cart.notes = els.notes ? els.notes.value.trim() : "";
    persistCart();

    var total = cartTotal(entries);
    var modalidade =
      FULFILLMENT_LABELS[state.cart.fulfillment] || FULFILLMENT_LABELS.balcao;
    var horario = state.cart.pickupTime || "O quanto antes";
    var pagamento = PAYMENT_LABELS[state.cart.payment] || "A definir";
    var observacoes = state.cart.notes || "Nenhuma";

    var lines = [
      "Olá, Café Biano! Gostaria de fazer um pedido pelo site:",
      "",
      "*Cliente:* " + state.cart.customer.name,
      "*Modalidade:* " + modalidade,
      "*Horário previsto:* " + horario,
      "",
      "*Itens selecionados:*"
    ];

    entries.forEach(function (entry) {
      lines.push(
        "• " +
          entry.line.qty +
          "x " +
          entry.item.name +
          " — " +
          B.money(entry.item.price * entry.line.qty)
      );
      var note = String(entry.line.note || "").trim();
      if (note) lines.push("  _Obs: " + note + "_");
    });

    lines.push(
      "",
      "*Total estimado:* *" + B.money(total) + "*",
      "*Pagamento no balcão:* " + pagamento,
      "*Observações gerais:* " + observacoes,
      "",
      "Aguardo a confirmação de vocês!"
    );

    var url =
      "https://wa.me/" + B.whatsapp + "?text=" + encodeURIComponent(lines.join("\n"));
    var win = window.open(url, "_blank", "noopener");
    setCartStatus(
      win
        ? "Abrimos o WhatsApp em outra aba. Se não abriu, toque para enviar o pedido."
        : "Toque para enviar o pedido pelo WhatsApp.",
      false,
      url
    );
  }

  function handleHash() {
    var hash = window.location.hash;
    if (!hash) return;

    if (hash === "#carrinho") {
      openCart();
      return;
    }

    if (hash.indexOf("#item-") === 0) {
      var id = hash.slice(6);
      var item = state.byId.get(id);
      if (!item || !item.card) return;
      if (item.card.hidden) clearAll(false);
      item.card.scrollIntoView({ behavior: "smooth", block: "center" });
      item.card.classList.add("is-highlighted");
      window.setTimeout(function () {
        item.card.classList.remove("is-highlighted");
      }, 2800);
      return;
    }

    if (hash.indexOf("#cat-") === 0) {
      var section = document.getElementById(hash.slice(1));
      if (section) {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
        setActiveCat(hash.slice(5), true);
      }
    }
  }

  function loadMenu() {
    B.getMenuData()
      .then(function (data) {
        state.data = data;
        buildMenu(data);
        setupMenuEvents();
        window.setTimeout(handleHash, 120);
      })
      .catch(function () {
        if (els.loading) els.loading.hidden = true;
        if (els.error) els.error.hidden = false;
      });
  }

  function init() {
    els = {
      sections: document.querySelector("[data-menu-sections]"),
      catTrack: document.querySelector("[data-cat-track]"),
      search: document.querySelector("[data-search]"),
      searchClear: document.querySelector("[data-search-clear]"),
      results: document.querySelector("[data-results-count]"),
      clearAll: document.querySelector("[data-clear-all]"),
      empty: document.querySelector("[data-menu-empty]"),
      emptyClear: document.querySelector("[data-menu-empty-clear]"),
      emptyQuery: document.querySelector("[data-menu-empty-query]"),
      loading: document.querySelector("[data-menu-loading]"),
      error: document.querySelector("[data-menu-error]"),
      retry: document.querySelector("[data-menu-retry]"),
      statItems: document.querySelector("[data-stat-items]"),
      statCategories: document.querySelector("[data-stat-categories]"),
      drawer: document.querySelector("[data-cart-drawer]"),
      overlay: document.querySelector("[data-cart-overlay]"),
      list: document.querySelector("[data-cart-list]"),
      emptyCart: document.querySelector("[data-cart-empty]"),
      checkout: document.querySelector("[data-cart-checkout]"),
      form: document.querySelector("[data-cart-form]"),
      name: document.querySelector("[data-cart-name]"),
      pickupTime: document.querySelector("[data-cart-pickup-time]"),
      payment: document.querySelector("[data-cart-payment]"),
      notes: document.querySelector("[data-cart-notes]"),
      subtotal: document.querySelector("[data-cart-subtotal]"),
      total: document.querySelector("[data-cart-total]"),
      mode: document.querySelector("[data-cart-mode]"),
      modeValue: document.querySelector("[data-cart-mode-value]"),
      note: document.querySelector("[data-cart-note]"),
      countLabel: document.querySelector("[data-cart-count-label]"),
      live: document.querySelector("[data-cart-live]"),
      status: document.querySelector("[data-cart-status]"),
      submit: document.querySelector("[data-cart-submit]"),
      close: document.querySelector("[data-cart-close]")
    };

    if (document.body.dataset.page !== "menu") return;

    setupCart();
    loadMenu();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
