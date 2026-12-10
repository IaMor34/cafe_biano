(function () {
  "use strict";

  var B = window.Biano;
  if (!B) return;

  var track = document.querySelector("[data-featured-track]");
  var prev = document.querySelector("[data-featured-prev]");
  var next = document.querySelector("[data-featured-next]");

  function cardMarkup(item) {
    var href = B.root + "cardapio/#item-" + item.id;
    var image = item.image
      ? '<img src="' +
        B.escapeHTML(B.root + item.image) +
        '" alt="' +
        B.escapeHTML(item.imageAlt || item.name) +
        '" loading="lazy" decoding="async" width="300" height="375">'
      : "";

    var desc = item.description
      ? '<p class="featured-card__desc">' + B.escapeHTML(item.description) + "</p>"
      : "";

    return (
      '<article class="featured-card" data-od-id="featured-' +
      B.escapeHTML(item.id) +
      '">' +
      '<a class="featured-card__media" href="' +
      href +
      '" aria-label="Ver ' +
      B.escapeHTML(item.name) +
      ' no cardápio">' +
      image +
      '<span class="featured-card__badge">Destaque</span>' +
      "</a>" +
      '<p class="featured-card__kicker">' +
      B.escapeHTML(item.categoryName) +
      "</p>" +
      "<h3><a href=\"" +
      href +
      '">' +
      B.escapeHTML(item.name) +
      "</a></h3>" +
      desc +
      '<div class="featured-card__foot">' +
      '<span class="featured-card__price">' +
      B.money(item.price) +
      "</span>" +
      '<button class="featured-card__add" type="button" data-add="' +
      B.escapeHTML(item.id) +
      '" aria-label="Adicionar ' +
      B.escapeHTML(item.name) +
      ' ao pedido">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' +
      "</button>" +
      "</div>" +
      "</article>"
    );
  }

  function renderFeatured(items) {
    if (!track) return;
    if (!items.length) {
      track.innerHTML =
        '<p class="featured__note">Confira os destaques direto no cardápio completo.</p>';
      return;
    }
    track.innerHTML = items.map(cardMarkup).join("");
  }

  function initFeatured() {
    if (!track) return;

    B.getMenuData()
      .then(function (data) {
        var featured = [];
        data.categories.forEach(function (category) {
          category.items.forEach(function (item) {
            if (item.featured) featured.push(item);
          });
        });
        renderFeatured(featured);
      })
      .catch(function () {
        track.innerHTML =
          '<p class="featured__note">Não foi possível carregar os destaques agora. ' +
          '<a class="text-link" href="' +
          B.root +
          'cardapio/">Ver o cardápio completo</a></p>';
      });

    if (prev) {
      prev.addEventListener("click", function () {
        track.scrollBy({ left: -track.clientWidth * 0.8, behavior: "smooth" });
      });
    }

    if (next) {
      next.addEventListener("click", function () {
        track.scrollBy({ left: track.clientWidth * 0.8, behavior: "smooth" });
      });
    }

    track.addEventListener("click", function (event) {
      var button = event.target.closest("[data-add]");
      if (!button) return;

      var id = button.getAttribute("data-add");
      B.addToCart(id, 1);

      var card = button.closest(".featured-card");
      var name = card ? card.querySelector("h3") : null;
      B.toast((name ? name.textContent : "Item") + " adicionado ao pedido.", {
        actionLabel: "Ver pedido",
        onAction: function () {
          window.location.href = B.root + "cardapio/#carrinho";
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", initFeatured);
})();
