(function () {
  "use strict";

  var B = window.Biano;
  if (!B) return;

  function todayISO() {
    var now = new Date();
    var local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  function formatDate(value) {
    if (!value) return "";
    var parts = value.split("-");
    if (parts.length !== 3) return value;
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function setStatus(form, message, isError, link) {
    var status = form.querySelector("[data-form-status]");
    if (!status) return;
    status.classList.toggle("is-error", Boolean(isError));
    status.textContent = "";

    if (link) {
      var anchor = document.createElement("a");
      anchor.href = link;
      anchor.target = "_blank";
      anchor.rel = "noopener";
      anchor.textContent = message;
      status.appendChild(anchor);
    } else {
      status.textContent = message;
    }
  }

  function setInvalid(field, invalid) {
    if (!field) return;
    if (invalid) {
      field.setAttribute("aria-invalid", "true");
    } else {
      field.removeAttribute("aria-invalid");
    }
  }

  function openWhatsApp(message) {
    var url = "https://wa.me/" + B.whatsapp + "?text=" + encodeURIComponent(message);
    var win = window.open(url, "_blank", "noopener");
    return { url: url, blocked: !win };
  }

  function clearInvalidOnInput(form) {
    form.addEventListener("input", function (event) {
      if (event.target.matches("input, select, textarea")) {
        setInvalid(event.target, false);
      }
    });
    form.addEventListener("change", function (event) {
      if (event.target.matches("input, select, textarea")) {
        setInvalid(event.target, false);
      }
    });
  }

  function initReserve(form) {
    var dateInput = form.querySelector('[name="data"]');
    if (dateInput) dateInput.min = todayISO();

    clearInvalidOnInput(form);

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var name = form.elements.nome;
      var date = form.elements.data;
      var time = form.elements.horario;
      var people = form.elements.pessoas;
      var occasion = form.elements.ocasiao;
      var notes = form.elements.observacao;
      var firstInvalid = null;

      [
        [name, !name.value.trim()],
        [date, !date.value || date.value < todayISO()],
        [time, !time.value],
        [people, !people.value]
      ].forEach(function (entry) {
        var field = entry[0];
        var invalid = entry[1];
        setInvalid(field, invalid);
        if (invalid && !firstInvalid) firstInvalid = field;
      });

      if (firstInvalid) {
        setStatus(
          form,
          firstInvalid === date && date.value
            ? "Escolha uma data a partir de hoje."
            : "Preencha os campos obrigatórios para continuar.",
          true
        );
        firstInvalid.focus();
        return;
      }

      var message = [
        "Olá, Café Biano! Gostaria de reservar uma mesa.",
        "",
        "Nome: " + name.value.trim(),
        "Data: " + formatDate(date.value),
        "Horário: " + time.value,
        "Pessoas: " + people.value,
        occasion && occasion.value ? "Ocasião: " + occasion.value : null,
        notes && notes.value.trim() ? "Observação: " + notes.value.trim() : null
      ]
        .filter(function (line) {
          return line !== null;
        })
        .join("\n");

      var result = openWhatsApp(message);
      setStatus(
        form,
        "Abrimos o WhatsApp em outra aba. Se não abriu, toque aqui para enviar a reserva.",
        false,
        result.url
      );
    });
  }

  function initEvent(form) {
    var dateInput = form.querySelector('[name="data"]');
    if (dateInput) dateInput.min = todayISO();

    clearInvalidOnInput(form);

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var name = form.elements.nome;
      var type = form.elements.tipo;
      var date = form.elements.data;
      var people = form.elements.pessoas;
      var notes = form.elements.observacao;
      var firstInvalid = null;

      [
        [name, !name.value.trim()],
        [type, !type.value],
        [date, !date.value || date.value < todayISO()],
        [people, !people.value]
      ].forEach(function (entry) {
        var field = entry[0];
        var invalid = entry[1];
        setInvalid(field, invalid);
        if (invalid && !firstInvalid) firstInvalid = field;
      });

      if (firstInvalid) {
        setStatus(
          form,
          firstInvalid === date && date.value
            ? "Escolha uma data a partir de hoje."
            : "Preencha os campos obrigatórios para solicitar o orçamento.",
          true
        );
        firstInvalid.focus();
        return;
      }

      var message = [
        "Olá, Café Biano! Quero solicitar um orçamento para evento.",
        "",
        "Nome: " + name.value.trim(),
        "Tipo de evento: " + type.value,
        "Data: " + formatDate(date.value),
        "Pessoas: " + people.value,
        notes && notes.value.trim() ? "Observação: " + notes.value.trim() : null
      ]
        .filter(function (line) {
          return line !== null;
        })
        .join("\n");

      var result = openWhatsApp(message);
      setStatus(
        form,
        "Abrimos o WhatsApp em outra aba. Se não abriu, toque aqui para enviar a solicitação.",
        false,
        result.url
      );
    });
  }

  function initNewsletter(form) {
    clearInvalidOnInput(form);

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var email = form.elements.email;
      var consent = form.elements.consentimento;
      var validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
      var firstInvalid = null;

      setInvalid(email, !validEmail);
      if (!validEmail) firstInvalid = email;

      if (!consent.checked) {
        consent.setAttribute("aria-invalid", "true");
        if (!firstInvalid) firstInvalid = consent;
      } else {
        consent.removeAttribute("aria-invalid");
      }

      if (firstInvalid) {
        setStatus(
          form,
          !validEmail
            ? "Informe um e-mail válido para receber as novidades."
            : "Marque o consentimento para receber nossas comunicações.",
          true
        );
        firstInvalid.focus();
        return;
      }

      var message = [
        "Olá, Café Biano! Quero receber novidades e a agenda de eventos.",
        "",
        "E-mail: " + email.value.trim(),
        "Consinto em receber comunicações do Café Biano."
      ].join("\n");

      var result = openWhatsApp(message);
      setStatus(
        form,
        "Abrimos o WhatsApp em outra aba. Se não abriu, toque aqui para confirmar a inscrição.",
        false,
        result.url
      );
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var reserve = document.querySelector('[data-form="reserve"]');
    var eventForm = document.querySelector('[data-form="event"]');
    var newsletter = document.querySelector('[data-form="newsletter"]');

    if (reserve) initReserve(reserve);
    if (eventForm) initEvent(eventForm);
    if (newsletter) initNewsletter(newsletter);
  });
})();
