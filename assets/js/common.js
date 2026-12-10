(function () {
  "use strict";

  var root = document.body.dataset.root || "./";
  var CART_KEY = "biano_cart_v1";
  var WHATSAPP = "5562982106242";
  var menuDataCache = null;

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function money(value) {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL"
    }).format(Number(value) || 0);
  }

  function escapeHTML(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function slugify(value) {
    return String(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function emptyCart() {
    return {
      version: 2,
      items: [],
      fulfillment: "balcao",
      customer: { name: "" },
      pickupTime: "",
      payment: "",
      notes: "",
      updatedAt: null
    };
  }

  function sanitizeCart(raw) {
    var cart = emptyCart();
    if (!raw || typeof raw !== "object") return cart;

    if (Array.isArray(raw.items)) {
      cart.items = raw.items
        .map(function (item) {
          return {
            id: String(item && item.id ? item.id : ""),
            qty: Math.max(1, Math.min(99, parseInt(item && item.qty, 10) || 1)),
            note: String((item && item.note) || "").slice(0, 160)
          };
        })
        .filter(function (item) {
          return item.id;
        });
    }

    if (raw.fulfillment === "encomenda") cart.fulfillment = "encomenda";
    if (raw.customer && typeof raw.customer.name === "string") {
      cart.customer.name = raw.customer.name.slice(0, 120);
    }
    if (typeof raw.pickupTime === "string") {
      cart.pickupTime = raw.pickupTime.slice(0, 100);
    }
    if (["pix", "credito", "debito", "dinheiro"].indexOf(raw.payment) !== -1) {
      cart.payment = raw.payment;
    }
    if (typeof raw.notes === "string") cart.notes = raw.notes.slice(0, 500);
    cart.updatedAt = raw.updatedAt || null;
    return cart;
  }

  function readCart() {
    try {
      var raw = window.localStorage.getItem(CART_KEY);
      if (!raw) return emptyCart();
      return sanitizeCart(JSON.parse(raw));
    } catch (error) {
      return emptyCart();
    }
  }

  function saveCart(cart) {
    var safe = sanitizeCart(cart);
    safe.updatedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(safe));
    } catch (error) {
      void error;
    }
    updateCartBadges(safe);
    document.dispatchEvent(
      new CustomEvent("biano:cart-change", { detail: { cart: safe } })
    );
    return safe;
  }

  function cartCount(cart) {
    return (cart || readCart()).items.reduce(function (total, item) {
      return total + item.qty;
    }, 0);
  }

  function addToCart(id, qty) {
    var cart = readCart();
    var amount = Math.max(1, parseInt(qty, 10) || 1);
    var found = null;

    cart.items.forEach(function (item) {
      if (item.id === String(id)) found = item;
    });

    if (found) {
      found.qty = Math.min(99, found.qty + amount);
    } else {
      cart.items.push({ id: String(id), qty: amount, note: "" });
    }
    return saveCart(cart);
  }

  function updateCartBadges(cart) {
    var count = cartCount(cart);
    $$("[data-cart-count]").forEach(function (badge) {
      badge.textContent = count > 99 ? "99+" : String(count);
      if (count > 0) {
        badge.removeAttribute("hidden");
      } else {
        badge.setAttribute("hidden", "");
      }
    });
  }

  function getMenuData() {
    if (menuDataCache) return Promise.resolve(menuDataCache);
    var url = document.body.dataset.menuUrl;
    if (!url) return Promise.reject(new Error("menu url missing"));

    return fetch(url, { credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        menuDataCache = data;
        return data;
      });
  }

  function localStatus() {
    var parts;
    try {
      parts = new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(new Date());
    } catch (error) {
      parts = null;
    }

    var hour = new Date().getHours();
    var minute = new Date().getMinutes();

    if (parts) {
      parts.forEach(function (part) {
        if (part.type === "hour") hour = parseInt(part.value, 10);
        if (part.type === "minute") minute = parseInt(part.value, 10);
      });
    }

    if (hour === 24) hour = 0;
    var open =
      (hour > 8 && hour < 20) || (hour === 8) || (hour === 20 && minute <= 30);
    return open;
  }

  function paintStatus() {
    var open = localStatus();
    $$("[data-status-text]").forEach(function (element) {
      element.textContent = open ? "Aberto agora" : "Fechado agora";
    });
    $$("[data-status-dot]").forEach(function (dot) {
      dot.classList.toggle("is-open", open);
    });
    $$("[data-status-badge]").forEach(function (element) {
      element.textContent = open ? "Aberto agora" : "Fechado agora";
      element.classList.toggle("is-closed", !open);
    });
  }

  function trapFocus(container, event) {
    if (event.key !== "Tab") return;
    var focusables = $$(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      container
    ).filter(function (element) {
      return element.offsetParent !== null || element === document.activeElement;
    });
    if (!focusables.length) return;

    var first = focusables[0];
    var last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  var lastFocus = null;

  function initMobileMenu() {
    var toggle = $("[data-menu-toggle]");
    var panel = $("#mobile-menu");
    if (!toggle || !panel) return;

    var closeButton = $("[data-menu-close]", panel);

    function open() {
      lastFocus = document.activeElement;
      panel.classList.add("is-open");
      panel.removeAttribute("inert");
      panel.setAttribute("aria-hidden", "false");
      toggle.setAttribute("aria-expanded", "true");
      document.documentElement.classList.add("is-locked");
      if (closeButton) {
        window.setTimeout(function () {
          closeButton.focus();
        }, 60);
      }
    }

    function close(restore) {
      panel.classList.remove("is-open");
      panel.setAttribute("inert", "");
      panel.setAttribute("aria-hidden", "true");
      toggle.setAttribute("aria-expanded", "false");
      document.documentElement.classList.remove("is-locked");
      if (restore !== false && lastFocus) lastFocus.focus();
    }

    toggle.addEventListener("click", function () {
      if (panel.classList.contains("is-open")) {
        close();
      } else {
        open();
      }
    });

    if (closeButton) {
      closeButton.addEventListener("click", function () {
        close();
      });
    }

    $$("a", panel).forEach(function (link) {
      link.addEventListener("click", function () {
        close(false);
      });
    });

    document.addEventListener("keydown", function (event) {
      if (!panel.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        close();
      } else {
        trapFocus(panel, event);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 860 && panel.classList.contains("is-open")) {
        close(false);
      }
    });
  }

  function initScrollHeader() {
    var header = $(".site-header");
    if (!header) return;

    function update() {
      header.classList.toggle("is-scrolled", window.scrollY > 8);
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function initPrivacy() {
    var dialog = $("#privacy-dialog");
    if (!dialog) return;

    $$("[data-privacy-open]").forEach(function (button) {
      button.addEventListener("click", function (event) {
        event.preventDefault();
        if (typeof dialog.showModal === "function") {
          dialog.showModal();
        } else {
          dialog.setAttribute("open", "");
        }
      });
    });

    $$("[data-privacy-close]", dialog).forEach(function (button) {
      button.addEventListener("click", function () {
        dialog.close ? dialog.close() : dialog.removeAttribute("open");
      });
    });

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        var rect = dialog.getBoundingClientRect();
        var inside =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!inside) dialog.close ? dialog.close() : dialog.removeAttribute("open");
      }
    });
  }

  var toastRegion = null;

  function toast(message, options) {
    var settings = options || {};
    if (!toastRegion) {
      toastRegion = document.createElement("div");
      toastRegion.className = "toast-region";
      toastRegion.setAttribute("aria-live", "polite");
      toastRegion.setAttribute("aria-atomic", "false");
      document.body.appendChild(toastRegion);
    }

    var element = document.createElement("div");
    element.className = "toast";
    var text = document.createElement("span");
    text.textContent = message;
    element.appendChild(text);

    if (settings.actionLabel && typeof settings.onAction === "function") {
      var action = document.createElement("button");
      action.type = "button";
      action.className = "toast__action";
      action.textContent = settings.actionLabel;
      action.addEventListener("click", function () {
        settings.onAction();
        remove();
      });
      element.appendChild(action);
    }

    toastRegion.appendChild(element);
    window.requestAnimationFrame(function () {
      element.classList.add("is-visible");
    });

    var timer = window.setTimeout(remove, settings.duration || 4200);

    function remove() {
      window.clearTimeout(timer);
      element.classList.remove("is-visible");
      window.setTimeout(function () {
        if (element.parentNode) element.parentNode.removeChild(element);
      }, 280);
    }

    return remove;
  }

  function initReveal() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;

    var targets = $$("[data-reveal]");
    if (!targets.length) return;

    targets.forEach(function (target) {
      target.classList.add("reveal-ready");
    });

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );

    targets.forEach(function (target) {
      observer.observe(target);
    });
  }

  function initYear() {
    $$("[data-year]").forEach(function (element) {
      element.textContent = String(new Date().getFullYear());
    });
  }

  window.Biano = {
    root: root,
    whatsapp: WHATSAPP,
    cartKey: CART_KEY,
    $: $,
    $$: $$,
    money: money,
    escapeHTML: escapeHTML,
    slugify: slugify,
    emptyCart: emptyCart,
    readCart: readCart,
    saveCart: saveCart,
    cartCount: cartCount,
    addToCart: addToCart,
    updateCartBadges: updateCartBadges,
    getMenuData: getMenuData,
    toast: toast,
    trapFocus: trapFocus,
    localStatus: localStatus
  };

  document.addEventListener("DOMContentLoaded", function () {
    initScrollHeader();
    initMobileMenu();
    initPrivacy();
    initReveal();
    initYear();
    paintStatus();
    updateCartBadges();
    window.setInterval(paintStatus, 60000);
  });
})();
