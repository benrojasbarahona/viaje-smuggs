(function () {
  "use strict";
  var KEY = "smuggs-v2";
  var S = { checked: {}, status: {}, custom: {}, removed: {} };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var p = JSON.parse(raw);
      S.checked = p.checked || {}; S.status = p.status || {}; S.custom = p.custom || {}; S.removed = p.removed || {};
    } else {
      // migrate the earlier saved marks
      [["smuggs-maleta", "p:"], ["smuggs-kanban", "k:"], ["smuggs-docs", "d:"]].forEach(function (m) {
        try { (JSON.parse(localStorage.getItem(m[0]) || "[]")).forEach(function (i) { S.checked[m[1] + i] = true; }); } catch (e) {}
      });
    }
  } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function customs(list) { return S.custom[list] || (S.custom[list] = []); }
  function isChecked(key, dflt) { return key in S.checked ? !!S.checked[key] : !!dflt; }

  // Inline add form: fields = [{name, placeholder}], first is required
  function openForm(anchor, fields, onAdd, where) {
    if (anchor._form) { anchor._form.querySelector("input").focus(); return; }
    var f = el("form", "x-form");
    var inputs = fields.map(function (fd) {
      var i = el("input"); i.type = "text"; i.placeholder = fd.placeholder; i.setAttribute("aria-label", fd.placeholder); f.appendChild(i); return i;
    });
    var ok = el("button", "x-ok", "Agregar"); ok.type = "submit";
    var no = el("button", "x-cancel", "Cancelar"); no.type = "button";
    f.appendChild(ok); f.appendChild(no);
    function close() { f.remove(); anchor._form = null; anchor.focus(); }
    no.addEventListener("click", close);
    f.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = inputs.map(function (i) { return i.value.trim(); });
      if (!v[0]) { inputs[0].focus(); return; }
      onAdd(v);
      inputs.forEach(function (i) { i.value = ""; });
      inputs[0].focus();
    });
    where(f);
    anchor._form = f;
    inputs[0].focus();
  }
  function addButton(label, round) {
    var b = el("button", "x-add" + (round ? " x-add--round" : ""), round ? "+" : "+ Agregar");
    b.type = "button"; b.setAttribute("aria-label", label); b.title = label;
    return b;
  }
  // Built-in items: remove (hidden, restorable)
  function builtinDel(node, key, label, after) {
    if (S.removed[key]) { node.remove(); return true; }
    node.appendChild(delButton(label, function () {
      if (!confirm("¿Eliminar «" + label + "»?")) return;
      S.removed[key] = true; save(); node.remove(); if (after) after(); restoreBtn();
    }));
    return false;
  }
  function restoreBtn() {
    var b = document.getElementById("x-restore");
    var n = Object.keys(S.removed).filter(function (k) { return S.removed[k]; }).length;
    if (!n) { if (b) b.remove(); return; }
    if (!b) {
      b = el("button", "x-add"); b.id = "x-restore"; b.type = "button";
      b.style.cssText = "display:block;margin:24px auto";
      b.addEventListener("click", function () { if (confirm("¿Restaurar los elementos eliminados?")) { S.removed = {}; save(); location.reload(); } });
      (document.querySelector("main") || document.body).appendChild(b);
    }
    b.textContent = "Restaurar eliminados (" + n + ")";
  }
  function delButton(label, onDel) {
    var b = el("button", "x-del", "×"); b.type = "button"; b.setAttribute("aria-label", "Quitar " + label); b.title = "Quitar";
    b.addEventListener("click", onDel); return b;
  }

  // ---------- Simple checklists (maleta, deseos) ----------
  function checklist(root, prefix, progressEl, opts) {
    opts = opts || {};
    var lists = root.querySelectorAll("ul.x-pack");
    var idx = 0;
    function progress() {
      var all = root.querySelectorAll("ul.x-pack input[type=checkbox]");
      var n = 0; all.forEach(function (b) { if (b.checked) n++; });
      var txt = all.length ? n + " de " + all.length + (opts.doneWord || " listos") : "";
      if (opts.total) {
        var sum = 0;
        root.querySelectorAll("ul.x-pack li").forEach(function (li) { var pr = parseFloat(li.dataset.price); if (pr && !li.querySelector("input").checked) sum += pr; });
        if (sum) txt += " · faltan unos US$" + Math.round(sum);
      }
      progressEl.textContent = txt;
      lists.forEach(function (ul) {
        var empty = ul.querySelector(".x-empty");
        if (!ul.querySelector("li:not(.x-empty)")) { if (!empty) { empty = el("li", "x-empty", opts.emptyText || "Nada aún. Toca + Agregar."); ul.appendChild(empty); } }
        else if (empty) empty.remove();
      });
    }
    function wire(li, key) {
      var box = li.querySelector("input[type=checkbox]");
      box.checked = isChecked(key, box.defaultChecked);
      box.addEventListener("change", function () { S.checked[key] = box.checked; save(); progress(); });
    }
    function makeItem(ul, item, listId) {
      var li = el("li"); var lab = el("label"); var box = el("input"); box.type = "checkbox";
      lab.appendChild(box); lab.appendChild(el("span", null, item.text)); li.appendChild(lab);
      if (item.price) { li.dataset.price = item.price; li.appendChild(el("span", "x-wish__price", "US$" + item.price)); }
      var key = "c:" + item.id;
      li.appendChild(delButton(item.text, function () {
        S.custom[listId] = customs(listId).filter(function (c) { return c.id !== item.id; });
        delete S.checked[key]; save(); li.remove(); progress();
      }));
      var empty = ul.querySelector(".x-empty"); ul.insertBefore(li, empty || null);
      wire(li, key);
    }
    lists.forEach(function (ul, li_i) {
      var listId = ul.dataset.list || (prefix + "list" + li_i);
      ul.querySelectorAll(":scope > li").forEach(function (li) {
        var k = prefix + idx; idx++;
        if (!builtinDel(li, k, (li.textContent || "").trim(), function () { progress(); })) wire(li, k);
      });
      customs(listId).forEach(function (item) { makeItem(ul, item, listId); });
      var btn = addButton("Agregar a " + (ul.parentNode.querySelector("h3") || {}).textContent);
      ul.parentNode.appendChild(btn);
      btn.addEventListener("click", function () {
        var fields = [{ placeholder: opts.placeholder || "Nuevo ítem" }];
        if (opts.total) fields.push({ placeholder: "Precio US$ (opcional)" });
        openForm(btn, fields, function (v) {
          var price = v[1] ? parseFloat(v[1].replace(/[^0-9.,]/g, "").replace(",", ".")) : 0;
          var item = { id: uid(), text: v[0] }; if (price) item.price = price;
          customs(listId).push(item); save(); makeItem(ul, item, listId); progress();
        }, function (f) { btn.parentNode.insertBefore(f, btn); });
      });
    });
    progress();
  }
  checklist(document.getElementById("pack"), "p:", document.getElementById("pack-progress"), { placeholder: "Qué más llevar" });
  checklist(document.getElementById("wish"), "w:", document.getElementById("wish-progress"), {
    placeholder: "Qué quieres", total: true, doneWord: " cumplidos", emptyText: "Nada aún. Toca + Agregar."
  });

  // ---------- Kanban ----------
  (function () {
    var board = document.getElementById("kanban");
    var lists = {};
    board.querySelectorAll(".x-col").forEach(function (col) { lists[col.dataset.col] = col.querySelector(".x-cards"); });
    function counts() {
      board.querySelectorAll(".x-col").forEach(function (col) { col.querySelector(".x-col__count").textContent = col.querySelectorAll(".x-card").length; });
    }
    function place(card, list) {
      var order = +card.dataset.order;
      var next = Array.prototype.find.call(list.children, function (c) { return +c.dataset.order > order; });
      list.insertBefore(card, next || null);
    }
    function wire(card, key, home) {
      var box = card.querySelector("input");
      function apply() {
        card.classList.toggle("is-checked", box.checked);
        if (home !== "done") place(card, box.checked ? lists.done : lists[home]);
      }
      box.checked = isChecked(key, box.defaultChecked);
      apply();
      box.addEventListener("change", function () { apply(); counts(); S.checked[key] = box.checked; save(); box.focus(); });
    }
    var ki = 0;
    board.querySelectorAll(".x-card").forEach(function (card) {
      var t = card.querySelector(".x-card__title");
      var key = card.dataset.key || ("k:" + ki++);
      if (!builtinDel(card, key, (t ? t.textContent : card.textContent).trim(), function () { counts(); })) wire(card, key, card.closest(".x-col").dataset.col);
    });

    function makeCard(item) {
      var card = el("li", "x-card"); card.dataset.order = item.order;
      var lab = el("label"); var box = el("input"); box.type = "checkbox";
      lab.appendChild(box); lab.appendChild(el("span", "x-card__title", item.title)); card.appendChild(lab);
      if (item.when) { var m = el("p", "x-card__meta"); m.appendChild(el("span", "chip", item.when)); card.appendChild(m); }
      if (item.detail) card.appendChild(el("p", "x-card__detail", item.detail));
      var key = "c:" + item.id;
      card.appendChild(delButton(item.title, function () {
        S.custom.kanban = customs("kanban").filter(function (c) { return c.id !== item.id; });
        delete S.checked[key]; save(); card.remove(); counts();
      }));
      lists[item.col].appendChild(card);
      if (item.col === "done") box.defaultChecked = true;
      wire(card, key, item.col);
    }
    customs("kanban").forEach(makeCard);

    board.querySelectorAll(".x-col").forEach(function (col) {
      var head = col.querySelector(".x-col__head");
      var count = head.querySelector(".x-col__count");
      var right = el("span", "x-col__right"); head.appendChild(right); right.appendChild(count);
      var btn = addButton("Agregar tarjeta a " + head.firstChild.textContent.trim(), true);
      right.appendChild(btn);
      btn.addEventListener("click", function () {
        openForm(btn, [{ placeholder: "Tarea" }, { placeholder: "Fecha (opcional)" }, { placeholder: "Detalle (opcional)" }], function (v) {
          var item = { id: uid(), col: col.dataset.col, order: 100 + customs("kanban").length, title: v[0], when: v[1], detail: v[2] };
          customs("kanban").push(item); save(); makeCard(item); counts();
        }, function (f) { col.insertBefore(f, col.querySelector(".x-cards")); });
      });
    });
    counts();
  })();

  // ---------- Documentos ----------
  (function () {
    var root = document.getElementById("docs");
    var out = document.getElementById("docs-progress");
    var OPTIONS = ["Falta", "Falta imprimir", "Impreso", "Tengo", "Aprobado", "No hace falta"];
    var DONE = { "Impreso": 1, "Tengo": 1, "Aprobado": 1, "No hace falta": 1 };
    function progress() {
      var all = root.querySelectorAll("input[type=checkbox]"); var n = 0;
      all.forEach(function (b) { if (b.checked) n++; });
      out.textContent = n + " de " + all.length + " listos";
    }
    function paint(sel) { sel.dataset.done = DONE[sel.value] ? "1" : ""; sel.dataset.tone = DONE[sel.value] ? "" : "todo"; }
    function wire(li, key, group) {
      var box = li.querySelector("input[type=checkbox]");
      var sel = li.querySelector("select");
      OPTIONS.forEach(function (o) { var op = el("option", null, o); op.value = o; sel.appendChild(op); });
      sel.value = S.status[key] || sel.dataset.default || "Falta";
      box.checked = key in S.checked ? !!S.checked[key] : (box.defaultChecked || !!DONE[sel.value]);
      paint(sel);
      sel.addEventListener("change", function () {
        S.status[key] = sel.value; box.checked = !!DONE[sel.value]; S.checked[key] = box.checked; paint(sel); save(); progress();
      });
      box.addEventListener("change", function () {
        S.checked[key] = box.checked;
        if (box.checked && !DONE[sel.value]) sel.value = group === "print" ? "Impreso" : "Tengo";
        if (!box.checked && DONE[sel.value]) sel.value = group === "print" ? "Falta imprimir" : "Falta";
        S.status[key] = sel.value; paint(sel); save(); progress();
      });
    }
    var i = 0;
    root.querySelectorAll("ul.x-docs").forEach(function (ul, gi) {
      var title = ul.previousElementSibling && ul.previousElementSibling.previousElementSibling;
      var group = /Imprimir/.test(title ? title.textContent : "") ? "print" : "other";
      ul.querySelectorAll(":scope > li").forEach(function (li) {
        var k = li.dataset.key || ("d:" + i); i++;
        var nm = li.querySelector(".x-docs__name");
        if (!builtinDel(li, k, (nm ? nm.textContent : li.textContent).trim(), function () { progress(); })) wire(li, k, group);
      });
      var listId = "docs" + gi;
      function makeItem(item) {
        var li = el("li"); var lab = el("label"); var box = el("input"); box.type = "checkbox";
        lab.appendChild(box); lab.appendChild(el("span", "x-docs__name", item.text)); li.appendChild(lab);
        var sel = el("select", "x-select"); sel.setAttribute("aria-label", "Estado"); sel.dataset.default = group === "print" ? "Falta imprimir" : "Falta";
        li.appendChild(sel);
        var key = "c:" + item.id;
        li.appendChild(delButton(item.text, function () {
          S.custom[listId] = customs(listId).filter(function (c) { return c.id !== item.id; });
          delete S.checked[key]; delete S.status[key]; save(); li.remove(); progress();
        }));
        ul.appendChild(li); wire(li, key, group);
      }
      customs(listId).forEach(makeItem);
      var btn = addButton("Agregar documento");
      ul.parentNode.insertBefore(btn, ul.nextSibling);
      btn.addEventListener("click", function () {
        openForm(btn, [{ placeholder: "Documento" }], function (v) {
          var item = { id: uid(), text: v[0] }; customs(listId).push(item); save(); makeItem(item); progress();
        }, function (f) { btn.parentNode.insertBefore(f, btn); });
      });
    });
    progress();
  })();
  restoreBtn();
})();

// ---------- Contactos ----------
(function () {
  var KEY = "smuggs-contacts";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function store(fn) { var S = load(); S.custom = S.custom || {}; fn(S); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var root = document.getElementById("contacts");
  if (!root) return;
  root.querySelectorAll(":scope > div").forEach(function (box, gi) {
    var ul = box.querySelector("ul"); var listId = "contacts" + gi;
    ul.querySelectorAll(":scope > li").forEach(function (li, ci) {
      var k = "ct:" + gi + ":" + ci; var st = load();
      if ((st.removed || {})[k]) { li.remove(); return; }
      var nm = li.querySelector("strong"); var label = (nm ? nm.textContent : li.textContent).trim();
      var del = el("button", "x-del", "×"); del.type = "button"; del.title = "Quitar"; del.setAttribute("aria-label", "Quitar " + label);
      del.addEventListener("click", function () {
        if (!confirm("¿Eliminar «" + label + "»?")) return;
        store(function (S) { S.removed = S.removed || {}; S.removed[k] = true; }); li.remove();
      });
      li.appendChild(del);
    });
    function makeItem(c) {
      var li = el("li"); var main = el("span");
      main.appendChild(el("strong", null, c.name));
      if (c.desc) main.appendChild(document.createTextNode(" · " + c.desc));
      if (c.tel || c.mail) {
        var sm = el("small");
        if (c.tel) { var a = el("a", "link", c.tel); a.href = "tel:" + c.tel.replace(/[^0-9+]/g, ""); sm.appendChild(a); }
        if (c.tel && c.mail) sm.appendChild(document.createTextNode(" · "));
        if (c.mail) { var m = el("a", "link", c.mail); m.href = "mailto:" + c.mail; sm.appendChild(m); }
        main.appendChild(sm);
      }
      li.appendChild(main);
      var del = el("button", "x-del", "×"); del.type = "button"; del.title = "Quitar"; del.setAttribute("aria-label", "Quitar " + c.name);
      del.addEventListener("click", function () {
        store(function (S) { S.custom[listId] = (S.custom[listId] || []).filter(function (x) { return x.id !== c.id; }); });
        li.remove();
      });
      li.appendChild(del); ul.appendChild(li);
    }
    ((load().custom || {})[listId] || []).forEach(makeItem);
    var btn = el("button", "x-add", "+ Agregar"); btn.type = "button"; btn.setAttribute("aria-label", "Agregar contacto");
    box.appendChild(btn);
    var form = null;
    btn.addEventListener("click", function () {
      if (form) { form.querySelector("input").focus(); return; }
      form = el("form", "x-form");
      var fields = [["Nombre", "text"], ["Descripción (opcional)", "text"], ["Teléfono (opcional)", "tel"], ["Correo (opcional)", "email"]].map(function (f) {
        var i = el("input"); i.type = f[1]; i.placeholder = f[0]; i.setAttribute("aria-label", f[0]); form.appendChild(i); return i;
      });
      var ok = el("button", "x-ok", "Agregar"); ok.type = "submit";
      var no = el("button", "x-cancel", "Cancelar"); no.type = "button";
      form.appendChild(ok); form.appendChild(no);
      function close() { form.remove(); form = null; btn.focus(); }
      no.addEventListener("click", close);
      form.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = fields.map(function (i) { return i.value.trim(); });
        if (!v[0]) { fields[0].focus(); return; }
        var c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: v[0], desc: v[1], tel: v[2], mail: v[3] };
        store(function (S) { (S.custom[listId] = S.custom[listId] || []).push(c); });
        makeItem(c); fields.forEach(function (i) { i.value = ""; }); fields[0].focus();
      });
      box.insertBefore(form, btn); fields[0].focus();
    });
  });
})();
