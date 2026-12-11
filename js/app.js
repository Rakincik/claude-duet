/* Arayüz: görünümler, görev listesi, ayrıntı paneli, kısayollar. */
(function (root) {
  "use strict";

  var D = root.Duet;
  var dates = D.dates;
  var store = D.store;
  var lower = D.parse.lower;

  var state = store.load();
  var ui = {
    view: { type: "smart", id: "all" },
    query: "",
    selectedId: null,
    detailId: null,
    lastDeleted: null,
    newIds: {},
    dragId: null,
    saveWarned: false,
    toastTimer: null
  };

  var SMART_VIEWS = [
    { id: "all", name: "Tümü", icon: "layers" },
    { id: "today", name: "Bugün", icon: "sun" },
    { id: "upcoming", name: "Yaklaşan", icon: "calendar" },
    { id: "important", name: "Önemli", icon: "flag" },
    { id: "done", name: "Tamamlanan", icon: "check-circle" }
  ];
  var PRIORITY_NAMES = { 1: "Yüksek", 2: "Orta", 3: "Düşük" };

  /* ---------- Küçük yardımcılar ---------- */

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, cls) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "icon" + (cls ? " " + cls : ""));
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  }

  function button(cls, label, iconName) {
    var b = el("button", cls);
    b.type = "button";
    if (iconName) b.appendChild(icon(iconName));
    if (label) b.appendChild(document.createTextNode(label));
    return b;
  }

  function reducedMotion() {
    return root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function findTask(id) {
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i];
    return null;
  }

  function findList(id) {
    for (var i = 0; i < state.lists.length; i++) if (state.lists[i].id === id) return state.lists[i];
    return null;
  }

  function shorten(text, max) {
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  function announce(text) {
    var region = $("sr-status");
    region.textContent = "";
    setTimeout(function () {
      region.textContent = text;
    }, 30);
  }

  function persist() {
    if (!store.save(state) && !ui.saveWarned) {
      ui.saveWarned = true;
      showToast("Tarayıcı kaydetmeye izin vermedi. Değişiklikler sayfa kapanınca kaybolabilir.");
    }
  }

  function isTyping(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }

  /* ---------- Görünüm mantığı ---------- */

  function viewKey(view) {
    return view.type + ":" + view.id;
  }

  function matchesView(task, view) {
    var today = dates.today();
    if (view.type === "list") return task.listId === view.id;
    if (view.type === "tag") return task.tags.indexOf(view.id) >= 0;
    switch (view.id) {
      case "today":
        return task.done ? dates.isToday(task.completedAt) : !!task.due && task.due <= today;
      case "upcoming":
        if (!task.due || task.due > dates.addDays(today, 7)) return false;
        return task.done ? task.due >= today : true;
      case "important":
        return task.priority === 1;
      case "done":
        return task.done;
      default:
        return true;
    }
  }

  function matchesSearch(task, query) {
    var q = lower(query);
    if (lower(task.title).indexOf(q) >= 0) return true;
    if (lower(task.notes).indexOf(q) >= 0) return true;
    if (task.tags.some(function (t) { return t.indexOf(q.replace(/^#/, "")) >= 0; })) return true;
    return task.subtasks.some(function (s) {
      return lower(s.title).indexOf(q) >= 0;
    });
  }

  function sortTasks(list, mode) {
    var order = {};
    state.tasks.forEach(function (t, i) {
      order[t.id] = i;
    });
    var byManual = function (a, b) {
      return order[a.id] - order[b.id];
    };
    var rank = function (p) {
      return p === 0 ? 4 : p;
    };
    var byDue = function (a, b) {
      if (a.due === b.due) return 0;
      if (!a.due) return 1;
      if (!b.due) return -1;
      return a.due < b.due ? -1 : 1;
    };
    var cmp = {
      manual: byManual,
      due: function (a, b) {
        return byDue(a, b) || rank(a.priority) - rank(b.priority) || byManual(a, b);
      },
      priority: function (a, b) {
        return rank(a.priority) - rank(b.priority) || byDue(a, b) || byManual(a, b);
      },
      created: function (a, b) {
        return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : byManual(a, b);
      },
      alpha: function (a, b) {
        return a.title.localeCompare(b.title, "tr");
      }
    }[mode] || byManual;
    return list.slice().sort(cmp);
  }

  function visibleTasks() {
    var base = state.tasks.filter(function (t) {
      return ui.query ? matchesSearch(t, ui.query) : matchesView(t, ui.view);
    });
    var pf = state.settings.priorityFilter;
    if (pf) {
      base = base.filter(function (t) {
        return t.priority === pf;
      });
    }
    var active = sortTasks(
      base.filter(function (t) {
        return !t.done;
      }),
      state.settings.sort
    );
    var done = base
      .filter(function (t) {
        return t.done;
      })
      .sort(function (a, b) {
        return (b.completedAt || "").localeCompare(a.completedAt || "");
      });
    return { active: active, done: done };
  }

  function canReorder() {
    if (state.settings.sort !== "manual" || ui.query) return false;
    return !(ui.view.type === "smart" && (ui.view.id === "upcoming" || ui.view.id === "done"));
  }

  function counts() {
    var today = dates.today();
    var week = dates.addDays(today, 7);
    var c = { all: 0, today: 0, dueToday: 0, upcoming: 0, important: 0, done: 0, overdue: 0, lists: {}, tags: {}, doneWeek: 0 };
    state.tasks.forEach(function (t) {
      if (t.done) {
        c.done++;
        if (dates.withinLastDays(t.completedAt, 7)) c.doneWeek++;
        return;
      }
      c.all++;
      c.lists[t.listId] = (c.lists[t.listId] || 0) + 1;
      t.tags.forEach(function (tag) {
        c.tags[tag] = (c.tags[tag] || 0) + 1;
      });
      if (t.priority === 1) c.important++;
      if (t.due) {
        if (t.due <= today) c.today++;
        if (t.due < today) c.overdue++;
        if (t.due === today) c.dueToday++;
        if (t.due <= week) c.upcoming++;
      }
    });
    return c;
  }

  function allTags() {
    var seen = {};
    state.tasks.forEach(function (t) {
      t.tags.forEach(function (tag) {
        seen[tag] = true;
      });
    });
    return Object.keys(seen).sort(function (a, b) {
      return a.localeCompare(b, "tr");
    });
  }

  function viewInfo() {
    if (ui.query) return { title: "Arama", icon: "search" };
    if (ui.view.type === "list") {
      var list = findList(ui.view.id);
      return { title: list ? list.name : "Liste", color: list && list.color };
    }
    if (ui.view.type === "tag") return { title: "#" + ui.view.id, icon: "tag" };
    var smart = SMART_VIEWS.filter(function (v) {
      return v.id === ui.view.id;
    })[0];
    return { title: smart.name, icon: smart.icon };
  }

  /* ---------- Çizim ---------- */

  function render() {
    renderSidebar();
    renderHeader();
    renderStats();
    renderBoard();
    if (ui.detailId) syncDetailCheck();
  }

  function renderSidebar() {
    var c = counts();

    var smartNav = $("smart-nav");
    smartNav.innerHTML = "";
    SMART_VIEWS.forEach(function (v) {
      var view = { type: "smart", id: v.id };
      var n = v.id === "done" ? c.done : c[v.id];
      smartNav.appendChild(navItem(view, v.name, icon(v.icon), n, v.id === "today" && c.overdue > 0));
    });

    var listNav = $("list-nav");
    listNav.innerHTML = "";
    state.lists.forEach(function (list) {
      var dot = el("span", "dot");
      dot.style.background = list.color;
      var item = navItem({ type: "list", id: list.id }, list.name, dot, c.lists[list.id] || 0);
      var row = el("div", "nav-row");
      row.appendChild(item);
      if (list.id !== store.INBOX_ID) {
        item.title = "Yeniden adlandırmak için çift tıkla";
        var del = button("nav-remove", "", "trash");
        del.setAttribute("aria-label", "“" + list.name + "” listesini sil");
        del.title = "Listeyi sil";
        del.addEventListener("click", function () {
          removeList(list.id);
        });
        row.appendChild(del);
        item.addEventListener("dblclick", function () {
          startRenameList(item, list);
        });
      }
      listNav.appendChild(row);
    });

    var tagNav = $("tag-nav");
    tagNav.innerHTML = "";
    var tags = allTags();
    $("tag-section").hidden = tags.length === 0;
    tags.forEach(function (tag) {
      var chip = button("tag-pill", "#" + tag);
      var view = { type: "tag", id: tag };
      if (!ui.query && viewKey(view) === viewKey(ui.view)) chip.classList.add("is-active");
      if (c.tags[tag]) chip.appendChild(el("span", "tag-count", String(c.tags[tag])));
      chip.addEventListener("click", function () {
        setView(view);
      });
      makeDropTarget(chip, view);
      tagNav.appendChild(chip);
    });

    renderProgress();
    syncThemeButtons();
  }

  function navItem(view, label, leading, count, alert) {
    var item = el("button", "nav-item");
    item.type = "button";
    if (!ui.query && viewKey(view) === viewKey(ui.view)) {
      item.classList.add("is-active");
      item.setAttribute("aria-current", "page");
    }
    item.appendChild(leading);
    item.appendChild(el("span", "nav-label", label));
    var badge = el("span", "nav-count" + (alert ? " is-alert" : ""), count ? String(count) : "");
    item.appendChild(badge);
    item.addEventListener("click", function () {
      setView(view);
    });
    makeDropTarget(item, view);
    return item;
  }

  function renderProgress() {
    var today = dates.today();
    var doneToday = 0;
    var openToday = 0;
    state.tasks.forEach(function (t) {
      if (t.done && dates.isToday(t.completedAt)) doneToday++;
      else if (!t.done && t.due && t.due <= today) openToday++;
    });
    var total = doneToday + openToday;
    var pct = total ? Math.round((doneToday / total) * 100) : 0;
    var circumference = 2 * Math.PI * 18;
    var ring = $("ring-value");
    ring.style.strokeDasharray = circumference;
    ring.style.strokeDashoffset = circumference * (1 - pct / 100);
    $("ring-label").textContent = pct + "%";
    $("progress-ring").classList.toggle("is-complete", total > 0 && pct === 100);
    $("progress-sub").textContent = total
      ? doneToday + " / " + total + " görev tamamlandı"
      : "Bugün için görev yok";
  }

  function renderHeader() {
    var info = viewInfo();
    var title = $("view-title");
    title.innerHTML = "";
    if (info.color) {
      var dot = el("span", "title-dot");
      dot.style.background = info.color;
      title.appendChild(dot);
    } else if (info.icon) {
      title.appendChild(icon(info.icon, "title-icon"));
    }
    title.appendChild(document.createTextNode(info.title));

    var v = visibleTasks();
    var sub;
    if (ui.query) {
      var n = v.active.length + v.done.length;
      sub = n ? "“" + ui.query + "” için " + n + " sonuç" : "“" + ui.query + "” için sonuç yok";
    } else if (ui.view.type === "smart" && ui.view.id === "today") {
      sub = dates.longToday();
    } else if (ui.view.type === "smart" && ui.view.id === "done") {
      sub = v.done.length + " tamamlanan görev";
    } else {
      sub = v.active.length ? v.active.length + " açık görev" : "Açık görev yok";
    }
    $("view-sub").textContent = sub;
    document.title = info.title + " · Yapılacaklar";

    $("sort-select").value = state.settings.sort;
    $("priority-select").value = String(state.settings.priorityFilter);
    var note = $("toolbar-note");
    if (state.settings.sort === "manual" && !canReorder()) note.textContent = "";
    else if (canReorder()) note.textContent = "Sırayı değiştirmek için sürükle";
    else note.textContent = "";
  }

  function renderStats() {
    var box = $("stats");
    var show = !ui.query && ui.view.type === "smart" && ui.view.id === "all" && state.tasks.length > 0;
    box.hidden = !show;
    if (!show) return;
    var c = counts();
    box.innerHTML = "";
    [
      { label: "Açık", value: c.all, cls: "" },
      { label: "Bugün", value: c.dueToday, cls: "is-accent" },
      { label: "Gecikmiş", value: c.overdue, cls: c.overdue ? "is-danger" : "" },
      { label: "Bu hafta biten", value: c.doneWeek, cls: "is-success" }
    ].forEach(function (s) {
      var card = el("div", "stat " + s.cls);
      card.appendChild(el("span", "stat-value", String(s.value)));
      card.appendChild(el("span", "stat-label", s.label));
      box.appendChild(card);
    });
  }

  function renderBoard() {
    var board = $("board");
    board.innerHTML = "";
    var v = visibleTasks();
    var isDoneView = !ui.query && ui.view.type === "smart" && ui.view.id === "done";
    var reorder = canReorder();

    if (isDoneView) {
      if (!v.done.length) board.appendChild(emptyState());
      else board.appendChild(taskList(v.done, false));
      ui.newIds = {};
      return;
    }

    if (!v.active.length && !v.done.length) {
      board.appendChild(emptyState());
      ui.newIds = {};
      return;
    }

    if (!v.active.length) {
      board.appendChild(allDoneState());
    } else if (!ui.query && ui.view.type === "smart" && ui.view.id === "upcoming") {
      groupByDue(v.active).forEach(function (group) {
        var section = el("section", "group");
        var head = el("h2", "group-title" + (group.overdue ? " is-danger" : ""));
        head.appendChild(el("span", null, group.label));
        head.appendChild(el("span", "group-count", String(group.tasks.length)));
        section.appendChild(head);
        section.appendChild(taskList(group.tasks, false));
        board.appendChild(section);
      });
    } else {
      board.appendChild(taskList(v.active, reorder));
    }

    if (v.done.length) {
      var open = state.settings.completedOpen;
      var wrap = el("section", "completed" + (open ? " is-open" : ""));
      var toggle = button("completed-toggle", "");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.appendChild(icon("chevron", "chev"));
      toggle.appendChild(el("span", null, "Tamamlanan"));
      toggle.appendChild(el("span", "group-count", String(v.done.length)));
      toggle.addEventListener("click", function () {
        state.settings.completedOpen = !state.settings.completedOpen;
        persist();
        renderBoard();
      });
      wrap.appendChild(toggle);
      if (open) wrap.appendChild(taskList(v.done, false));
      board.appendChild(wrap);
    }
    ui.newIds = {};
  }

  function groupByDue(tasks) {
    var today = dates.today();
    var groups = [];
    var byKey = {};
    sortTasks(tasks, "due").forEach(function (t) {
      var key = t.due < today ? "overdue" : t.due;
      if (!byKey[key]) {
        byKey[key] = { label: dates.groupLabel(t.due), overdue: key === "overdue", tasks: [] };
        groups.push(byKey[key]);
      }
      byKey[key].tasks.push(t);
    });
    return groups;
  }

  function taskList(tasks, reorder) {
    var ul = el("ul", "tasks");
    ul.dataset.reorder = reorder ? "1" : "";
    tasks.forEach(function (t) {
      ul.appendChild(taskRow(t, reorder));
    });
    return ul;
  }

  function taskRow(task, reorder) {
    var li = el("li", "task");
    li.dataset.id = task.id;
    li.draggable = true;
    if (task.done) li.classList.add("is-done");
    if (task.priority) li.classList.add("p" + task.priority);
    if (ui.selectedId === task.id) li.classList.add("is-selected");
    if (ui.detailId === task.id) li.classList.add("is-open");
    if (ui.newIds[task.id]) li.classList.add("is-new");

    var grip = el("span", "grip" + (reorder ? "" : " is-hidden"));
    grip.appendChild(icon("grip"));
    li.appendChild(grip);

    var check = button("check", "", "check");
    check.setAttribute("role", "checkbox");
    check.setAttribute("aria-checked", String(task.done));
    check.setAttribute("aria-label", (task.done ? "Tamamlanmadı yap: " : "Tamamla: ") + task.title);
    check.dataset.action = "toggle";
    li.appendChild(check);

    var body = el("div", "task-body");
    var title = el("button", "task-title", task.title);
    title.type = "button";
    title.dataset.action = "open";
    title.setAttribute("aria-label", task.title + ", ayrıntıları aç");
    body.appendChild(title);

    var meta = el("div", "task-meta");
    if (task.due) {
      var dueChip = el("span", "chip due is-" + (task.done ? "later" : dates.dueState(task.due)));
      dueChip.appendChild(icon("calendar"));
      dueChip.appendChild(document.createTextNode(dates.dueLabel(task.due)));
      meta.appendChild(dueChip);
    }
    if (task.priority) {
      var pChip = el("span", "chip prio p" + task.priority);
      pChip.appendChild(icon("flag"));
      pChip.appendChild(document.createTextNode(PRIORITY_NAMES[task.priority]));
      meta.appendChild(pChip);
    }
    if (task.subtasks.length) {
      var doneSubs = task.subtasks.filter(function (s) {
        return s.done;
      }).length;
      var sChip = el("span", "chip" + (doneSubs === task.subtasks.length ? " is-complete" : ""));
      sChip.appendChild(icon("subtasks"));
      sChip.appendChild(document.createTextNode(doneSubs + "/" + task.subtasks.length));
      meta.appendChild(sChip);
    }
    if (task.notes.trim()) {
      var nChip = el("span", "chip icon-only");
      nChip.title = "Not var";
      nChip.appendChild(icon("note"));
      meta.appendChild(nChip);
    }
    if (!(ui.view.type === "list" && ui.view.id === task.listId && !ui.query)) {
      var list = findList(task.listId);
      if (list) {
        var lChip = el("span", "chip list");
        var dot = el("span", "dot");
        dot.style.background = list.color;
        lChip.appendChild(dot);
        lChip.appendChild(document.createTextNode(list.name));
        meta.appendChild(lChip);
      }
    }
    task.tags.forEach(function (tag) {
      var tChip = button("chip tag", "#" + tag);
      tChip.dataset.action = "tag";
      tChip.dataset.tag = tag;
      meta.appendChild(tChip);
    });
    if (meta.childNodes.length) body.appendChild(meta);
    li.appendChild(body);

    var actions = el("div", "task-actions");
    var edit = button("icon-btn small", "", "pencil");
    edit.dataset.action = "open";
    edit.setAttribute("aria-label", "Düzenle: " + task.title);
    edit.title = "Düzenle";
    var del = button("icon-btn small danger", "", "trash");
    del.dataset.action = "delete";
    del.setAttribute("aria-label", "Sil: " + task.title);
    del.title = "Sil";
    actions.appendChild(edit);
    actions.appendChild(del);
    li.appendChild(actions);
    return li;
  }

  function illustration(kind) {
    var wrap = el("div", "empty-art " + kind);
    wrap.appendChild(icon(kind === "done" ? "check-circle" : kind === "search" ? "search" : "sparkle"));
    return wrap;
  }

  function emptyState() {
    var box = el("div", "empty");
    var title;
    var text;
    var kind = "fresh";
    if (ui.query) {
      kind = "search";
      title = "Sonuç bulunamadı";
      text = "Başka bir kelime dene ya da aramayı temizle.";
    } else if (state.tasks.length === 0) {
      title = "Temiz bir sayfa";
      text = "İlk görevini yukarıdan ekle ya da uygulamayı örnek görevlerle dene.";
    } else if (ui.view.type === "smart" && ui.view.id === "done") {
      kind = "done";
      title = "Henüz tamamlanan görev yok";
      text = "Bir görevi bitirdiğinde burada görünecek.";
    } else if (ui.view.type === "smart" && ui.view.id === "today") {
      kind = "done";
      title = "Bugün için plan yok";
      text = "Bir görevi bugüne almak için “bugün” yazarak ekle ya da görevi buraya sürükle.";
    } else if (ui.view.type === "smart" && ui.view.id === "upcoming") {
      title = "Önümüzdeki 7 gün boş";
      text = "Son tarihi olan görevler burada güne göre sıralanır.";
    } else if (ui.view.type === "smart" && ui.view.id === "important") {
      title = "Önemli görev yok";
      text = "Bir göreve yüksek öncelik vermek için sonuna !1 yaz.";
    } else if (state.settings.priorityFilter) {
      kind = "search";
      title = "Bu öncelikte görev yok";
      text = "Öncelik süzgecini “Tüm öncelikler” yapabilirsin.";
    } else {
      title = "Bu alan boş";
      text = "Yukarıdan yeni bir görev ekleyebilirsin.";
    }
    box.appendChild(illustration(kind));
    box.appendChild(el("h2", null, title));
    box.appendChild(el("p", null, text));
    if (ui.query) {
      var clear = button("btn", "Aramayı temizle");
      clear.addEventListener("click", clearSearch);
      box.appendChild(clear);
    } else if (state.tasks.length === 0) {
      var sample = button("btn primary", "Örnek görevlerle başla", "sparkle");
      sample.addEventListener("click", loadSamples);
      box.appendChild(sample);
    }
    return box;
  }

  function allDoneState() {
    var box = el("div", "empty compact");
    box.appendChild(illustration("done"));
    box.appendChild(el("h2", null, "Hepsi tamam"));
    box.appendChild(el("p", null, "Buradaki tüm görevleri bitirdin. Harika iş."));
    return box;
  }

  /* ---------- Eylemler ---------- */

  function setView(view) {
    ui.view = view;
    ui.selectedId = null;
    if (ui.query) {
      ui.query = "";
      $("search-input").value = "";
    }
    closeNav();
    render();
    $("main").scrollTop = 0;
  }

  function clearSearch() {
    ui.query = "";
    $("search-input").value = "";
    render();
  }

  function defaultsForView() {
    var d = {};
    if (ui.query) return d;
    if (ui.view.type === "list") d.listId = ui.view.id;
    if (ui.view.type === "tag") d.tags = [ui.view.id];
    if (ui.view.type === "smart") {
      if (ui.view.id === "today") d.due = dates.today();
      if (ui.view.id === "upcoming") d.due = dates.addDays(dates.today(), 1);
      if (ui.view.id === "important") d.priority = 1;
    }
    return d;
  }

  function addFromComposer() {
    var input = $("composer-input");
    var raw = input.value.trim();
    if (!raw) {
      input.focus();
      return;
    }
    var p = D.parse.quickAdd(raw, state.lists);
    if (!p.title) {
      shake(input);
      showToast("Görev için bir başlık yaz.");
      return;
    }
    var d = defaultsForView();
    var tags = (d.tags || []).concat(p.tags).filter(function (t, i, all) {
      return all.indexOf(t) === i;
    });
    var task = store.createTask({
      title: p.title,
      tags: tags,
      priority: p.priority != null ? p.priority : d.priority || 0,
      due: p.due || d.due || null,
      listId: p.listId || d.listId || store.INBOX_ID
    });
    state.tasks.unshift(task);
    ui.newIds[task.id] = true;
    ui.selectedId = task.id;
    persist();
    input.value = "";
    renderComposerPreview();
    if (ui.query) clearSearch();
    else render();
    if (!matchesView(task, ui.view)) {
      var list = findList(task.listId);
      showToast("Görev “" + (list ? list.name : "Gelen kutusu") + "” listesine eklendi.", "Göster", function () {
        setView({ type: "list", id: task.listId });
      });
    } else {
      announce("Görev eklendi: " + task.title);
    }
  }

  function shake(node) {
    node.classList.remove("shake");
    void node.offsetWidth;
    node.classList.add("shake");
  }

  function toggleTask(id) {
    var task = findTask(id);
    if (!task) return;
    var row = document.querySelector('.task[data-id="' + id + '"]');
    if (row && row.classList.contains("is-completing")) return;
    var completing = !task.done;
    function apply() {
      task.done = completing;
      task.completedAt = completing ? new Date().toISOString() : null;
      persist();
      render();
      announce(completing ? "Tamamlandı: " + task.title : "Yeniden açıldı: " + task.title);
      if (completing) maybeCelebrate();
    }
    if (completing && row && !reducedMotion()) {
      row.classList.add("is-completing");
      setTimeout(apply, 420);
    } else {
      apply();
    }
  }

  function maybeCelebrate() {
    var today = dates.today();
    var open = state.tasks.filter(function (t) {
      return !t.done && t.due && t.due <= today;
    }).length;
    var doneToday = state.tasks.filter(function (t) {
      return t.done && dates.isToday(t.completedAt);
    }).length;
    if (open === 0 && doneToday > 0 && ui.view.type === "smart" && ui.view.id === "today") {
      showToast("Bugünün listesi bitti. Harika iş!");
      var ring = $("progress-ring");
      ring.classList.remove("celebrate");
      void ring.offsetWidth;
      ring.classList.add("celebrate");
    }
  }

  function deleteTask(id) {
    var index = -1;
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) index = i;
    if (index < 0) return;
    var task = state.tasks.splice(index, 1)[0];
    ui.lastDeleted = { task: task, index: index };
    if (ui.detailId === id) closeDetail(false);
    if (ui.selectedId === id) ui.selectedId = null;
    persist();
    render();
    showToast("“" + shorten(task.title, 36) + "” silindi.", "Geri al", undoDelete);
  }

  function undoDelete() {
    var last = ui.lastDeleted;
    if (!last) return;
    state.tasks.splice(Math.min(last.index, state.tasks.length), 0, last.task);
    ui.lastDeleted = null;
    ui.newIds[last.task.id] = true;
    ui.selectedId = last.task.id;
    persist();
    render();
    hideToast();
    announce("Görev geri getirildi");
  }

  function updateTask(id, changes, options) {
    var task = findTask(id);
    if (!task) return;
    Object.keys(changes).forEach(function (k) {
      task[k] = changes[k];
    });
    persist();
    if (!options || !options.quiet) render();
    else {
      renderSidebar();
      renderStats();
      renderBoard();
    }
  }

  function moveTask(dragId, targetId, after) {
    if (dragId === targetId) return;
    var from = -1;
    for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === dragId) from = i;
    if (from < 0) return;
    var task = state.tasks.splice(from, 1)[0];
    var to = -1;
    for (var j = 0; j < state.tasks.length; j++) if (state.tasks[j].id === targetId) to = j;
    if (to < 0) {
      state.tasks.splice(from, 0, task);
      return;
    }
    state.tasks.splice(after ? to + 1 : to, 0, task);
    persist();
    renderBoard();
  }

  function dropOnView(taskId, view) {
    var task = findTask(taskId);
    if (!task) return;
    var message;
    if (view.type === "list") {
      var list = findList(view.id);
      task.listId = view.id;
      message = "“" + list.name + "” listesine taşındı.";
    } else if (view.type === "tag") {
      if (task.tags.indexOf(view.id) < 0) task.tags.push(view.id);
      message = "#" + view.id + " etiketi eklendi.";
    } else if (view.id === "today") {
      task.due = dates.today();
      message = "Bugüne alındı.";
    } else if (view.id === "upcoming") {
      task.due = dates.addDays(dates.today(), 1);
      message = "Yarına alındı.";
    } else if (view.id === "important") {
      task.priority = 1;
      message = "Yüksek öncelik verildi.";
    } else if (view.id === "done") {
      if (!task.done) {
        task.done = true;
        task.completedAt = new Date().toISOString();
      }
      message = "Tamamlandı.";
    } else {
      return;
    }
    persist();
    render();
    showToast(message);
  }

  function loadSamples() {
    state.tasks = store.sampleTasks(state.lists).concat(state.tasks);
    persist();
    setView({ type: "smart", id: "all" });
    showToast("Örnek görevler eklendi.");
  }

  /* ---------- Listeler ---------- */

  function showNewListForm() {
    var form = $("new-list-form");
    form.hidden = false;
    var input = $("new-list-input");
    input.value = "";
    input.focus();
  }

  function createList(name) {
    name = name.trim().slice(0, 40);
    if (!name) return;
    var exists = state.lists.some(function (l) {
      return lower(l.name) === lower(name);
    });
    if (exists) {
      showToast("Bu adla bir liste zaten var.");
      return;
    }
    var list = { id: store.uid(), name: name, color: store.nextColor(state.lists) };
    state.lists.push(list);
    persist();
    setView({ type: "list", id: list.id });
  }

  function startRenameList(item, list) {
    var input = el("input", "rename-input");
    input.value = list.name;
    input.maxLength = 40;
    input.setAttribute("aria-label", "Liste adı");
    item.replaceWith(input);
    input.focus();
    input.select();
    var done = false;
    function finish(save) {
      if (done) return;
      done = true;
      var name = input.value.trim();
      if (save && name) list.name = name;
      persist();
      render();
    }
    input.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", function () {
      finish(true);
    });
  }

  function removeList(id) {
    var list = findList(id);
    if (!list) return;
    var n = state.tasks.filter(function (t) {
      return t.listId === id;
    }).length;
    confirmDialog({
      title: "“" + list.name + "” silinsin mi?",
      message: n
        ? "Listedeki " + n + " görev silinmez, Gelen kutusu'na taşınır."
        : "Liste boş, içinde görev yok.",
      confirmText: "Listeyi sil",
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      state.tasks.forEach(function (t) {
        if (t.listId === id) t.listId = store.INBOX_ID;
      });
      state.lists = state.lists.filter(function (l) {
        return l.id !== id;
      });
      persist();
      if (ui.view.type === "list" && ui.view.id === id) setView({ type: "list", id: store.INBOX_ID });
      else render();
      showToast("Liste silindi.");
    });
  }

  /* ---------- Ayrıntı paneli ---------- */

  function openDetail(id) {
    var task = findTask(id);
    if (!task) return;
    ui.detailId = id;
    ui.selectedId = id;
    ui.returnFocus = document.activeElement;
    fillDetail(task);
    var panel = $("detail");
    panel.classList.add("is-open");
    panel.setAttribute("aria-hidden", "false");
    $("detail-scrim").classList.add("is-visible");
    renderBoard();
    setTimeout(function () {
      var title = $("detail-title");
      title.focus();
      title.setSelectionRange(title.value.length, title.value.length);
    }, 60);
  }

  function closeDetail(restoreFocus) {
    if (!ui.detailId) return;
    var closedId = ui.detailId;
    var title = $("detail-title");
    var task = findTask(closedId);
    if (task && !title.value.trim()) title.value = task.title;
    ui.detailId = null;
    var panel = $("detail");
    panel.classList.remove("is-open");
    panel.setAttribute("aria-hidden", "true");
    $("detail-scrim").classList.remove("is-visible");
    renderBoard();
    if (restoreFocus !== false) {
      var row = document.querySelector('.task[data-id="' + closedId + '"] .task-title');
      if (row) row.focus();
    }
  }

  function fillDetail(task) {
    var list = findList(task.listId);
    $("detail-crumb").textContent = list ? list.name : "";
    var title = $("detail-title");
    title.value = task.title;
    autosize(title);

    var select = $("detail-list");
    select.innerHTML = "";
    state.lists.forEach(function (l) {
      var opt = el("option", null, l.name);
      opt.value = l.id;
      select.appendChild(opt);
    });
    select.value = task.listId;

    $("detail-due").value = task.due || "";
    $("detail-notes").value = task.notes;
    autosize($("detail-notes"));
    syncPriority(task);
    renderDetailTags(task);
    renderSubtasks(task);
    syncDetailCheck();

    var meta = "Oluşturuldu " + dates.stamp(task.createdAt);
    if (task.done && task.completedAt) meta += " · Tamamlandı " + dates.stamp(task.completedAt);
    $("detail-meta").textContent = meta;

    var options = $("tag-options");
    options.innerHTML = "";
    allTags().forEach(function (tag) {
      var opt = el("option");
      opt.value = tag;
      options.appendChild(opt);
    });
  }

  function syncDetailCheck() {
    var task = findTask(ui.detailId);
    if (!task) return;
    var check = $("detail-check");
    check.setAttribute("aria-checked", String(task.done));
    check.classList.toggle("is-checked", task.done);
    check.className = "check" + (task.done ? " is-checked" : "") + (task.priority ? " p" + task.priority : "");
    $("detail").classList.toggle("is-done", task.done);
  }

  function syncPriority(task) {
    var buttons = $("detail-priority").querySelectorAll("button");
    Array.prototype.forEach.call(buttons, function (b) {
      var on = Number(b.dataset.priority) === task.priority;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-checked", String(on));
    });
  }

  function renderDetailTags(task) {
    var box = $("detail-tags");
    box.innerHTML = "";
    task.tags.forEach(function (tag) {
      var chip = el("span", "tag-chip", "#" + tag);
      var x = button("tag-remove", "", "x");
      x.setAttribute("aria-label", tag + " etiketini kaldır");
      x.addEventListener("click", function () {
        task.tags = task.tags.filter(function (t) {
          return t !== tag;
        });
        persist();
        renderDetailTags(task);
        render();
      });
      chip.appendChild(x);
      box.appendChild(chip);
    });
  }

  function addDetailTag(raw) {
    var task = findTask(ui.detailId);
    if (!task) return;
    raw
      .split(/[,\s]+/)
      .map(function (t) {
        return lower(t.replace(/^#/, "")).slice(0, 30);
      })
      .filter(Boolean)
      .forEach(function (tag) {
        if (task.tags.indexOf(tag) < 0) task.tags.push(tag);
      });
    persist();
    renderDetailTags(task);
    render();
  }

  function renderSubtasks(task) {
    var ul = $("subtasks");
    ul.innerHTML = "";
    task.subtasks.forEach(function (s) {
      var li = el("li", "subtask" + (s.done ? " is-done" : ""));
      var check = button("check small", "", "check");
      check.setAttribute("role", "checkbox");
      check.setAttribute("aria-checked", String(s.done));
      check.setAttribute("aria-label", "Alt görevi tamamla: " + s.title);
      check.addEventListener("click", function () {
        s.done = !s.done;
        persist();
        renderSubtasks(task);
        renderBoard();
      });
      var input = el("input", "subtask-title");
      input.value = s.title;
      input.maxLength = 160;
      input.setAttribute("aria-label", "Alt görev");
      input.addEventListener("change", function () {
        var v = input.value.trim();
        if (v) s.title = v;
        else input.value = s.title;
        persist();
        renderBoard();
      });
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") input.blur();
      });
      var del = button("icon-btn small", "", "x");
      del.setAttribute("aria-label", "Alt görevi sil: " + s.title);
      del.addEventListener("click", function () {
        task.subtasks = task.subtasks.filter(function (x) {
          return x !== s;
        });
        persist();
        renderSubtasks(task);
        renderBoard();
      });
      li.appendChild(check);
      li.appendChild(input);
      li.appendChild(del);
      ul.appendChild(li);
    });
    var done = task.subtasks.filter(function (s) {
      return s.done;
    }).length;
    var total = task.subtasks.length;
    $("subtask-count").textContent = total ? done + " / " + total : "";
    $("subtask-bar").style.width = total ? (done / total) * 100 + "%" : "0%";
    $("subtask-bar").parentNode.hidden = total === 0;
  }

  function autosize(textarea) {
    textarea.style.height = "auto";
    textarea.style.height = textarea.scrollHeight + "px";
  }

  /* ---------- Bildirim ve iletişim kutusu ---------- */

  function showToast(text, actionLabel, action) {
    var toast = $("toast");
    $("toast-text").textContent = text;
    var btn = $("toast-action");
    btn.hidden = !actionLabel;
    btn.textContent = actionLabel || "";
    btn.onclick = action
      ? function () {
          action();
          hideToast();
        }
      : null;
    toast.classList.add("is-visible");
    clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(hideToast, actionLabel ? 6000 : 3200);
  }

  function hideToast() {
    $("toast").classList.remove("is-visible");
  }

  function openModal(title, bodyNode, actions) {
    var modal = $("modal");
    $("modal-title").textContent = title;
    var body = $("modal-body");
    body.innerHTML = "";
    body.appendChild(bodyNode);
    var bar = $("modal-actions");
    bar.innerHTML = "";
    actions.forEach(function (a) {
      bar.appendChild(a);
    });
    ui.modalReturn = document.activeElement;
    modal.hidden = false;
    requestAnimationFrame(function () {
      modal.classList.add("is-visible");
    });
    var focusTarget = bar.querySelector(".primary, .danger") || bar.querySelector("button");
    if (focusTarget) focusTarget.focus();
  }

  function closeModal() {
    var modal = $("modal");
    if (modal.hidden) return;
    modal.classList.remove("is-visible");
    modal.hidden = true;
    if (ui.modalCancel) {
      var cancel = ui.modalCancel;
      ui.modalCancel = null;
      cancel();
    }
    if (ui.modalReturn && ui.modalReturn.focus) ui.modalReturn.focus();
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var cancel = button("btn", "Vazgeç");
      var ok = button("btn " + (opts.danger ? "danger" : "primary"), opts.confirmText || "Onayla");
      ui.modalCancel = function () {
        resolve(false);
      };
      cancel.addEventListener("click", closeModal);
      ok.addEventListener("click", function () {
        ui.modalCancel = null;
        closeModal();
        resolve(true);
      });
      openModal(opts.title, el("p", null, opts.message), [cancel, ok]);
    });
  }

  function showShortcuts() {
    var rows = [
      ["N", "Yeni görev"],
      ["/", "Ara"],
      ["J / K ya da ↓ / ↑", "Görevler arasında gez"],
      ["X ya da Boşluk", "Seçili görevi tamamla"],
      ["Enter ya da E", "Ayrıntıları aç"],
      ["1 2 3 0", "Öncelik ver ya da kaldır"],
      ["T", "Bugüne al"],
      ["Delete", "Seçili görevi sil"],
      ["Ctrl + Z", "Silmeyi geri al"],
      ["G sonra B / T / Y / O", "Bugün, Tümü, Yaklaşan, Önemli"],
      ["?", "Bu pencere"],
      ["Esc", "Kapat"]
    ];
    var table = el("div", "shortcuts");
    rows.forEach(function (r) {
      var row = el("div", "shortcut");
      var keys = el("span", "keys");
      r[0].split(" ").forEach(function (part) {
        if (["ya", "da", "sonra", "/", "+"].indexOf(part) >= 0) keys.appendChild(el("span", "sep", part));
        else keys.appendChild(el("kbd", null, part));
      });
      row.appendChild(keys);
      row.appendChild(el("span", "desc", r[1]));
      table.appendChild(row);
    });
    var close = button("btn primary", "Tamam");
    close.addEventListener("click", closeModal);
    openModal("Klavye kısayolları", table, [close]);
  }

  /* ---------- Dışa ve içe aktarma ---------- */

  function exportData() {
    var data = {
      app: "claude-duet",
      version: 2,
      exportedAt: new Date().toISOString(),
      lists: state.lists,
      tasks: state.tasks
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = el("a");
    a.href = url;
    a.download = "yapilacaklar-" + dates.today() + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    showToast(state.tasks.length + " görev dışa aktarıldı.");
  }

  function importFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var data;
      try {
        data = store.sanitize(JSON.parse(reader.result));
      } catch (e) {
        data = null;
      }
      if (!data) {
        showToast("Dosya okunamadı. Bu uygulamadan dışa aktarılmış bir JSON dosyası seç.");
        return;
      }
      data.settings = state.settings;
      confirmDialog({
        title: "İçe aktarılsın mı?",
        message:
          "Dosyada " + data.tasks.length + " görev ve " + data.lists.length + " liste var. " +
          "Şu anki " + state.tasks.length + " görevin yerini alacaklar.",
        confirmText: "İçe aktar"
      }).then(function (ok) {
        if (!ok) return;
        state = data;
        persist();
        closeDetail(false);
        setView({ type: "smart", id: "all" });
        showToast(data.tasks.length + " görev içe aktarıldı.");
      });
    };
    reader.readAsText(file);
  }

  /* ---------- Tema ---------- */

  var darkQuery = root.matchMedia ? root.matchMedia("(prefers-color-scheme: dark)") : null;

  function applyTheme() {
    var choice = state.settings.theme;
    var resolved = choice === "system" ? (darkQuery && darkQuery.matches ? "dark" : "light") : choice;
    document.documentElement.dataset.theme = resolved;
  }

  function syncThemeButtons() {
    var buttons = document.querySelectorAll("[data-theme-choice]");
    Array.prototype.forEach.call(buttons, function (b) {
      var on = b.dataset.themeChoice === state.settings.theme;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  }

  /* ---------- Hızlı ekleme önizlemesi ---------- */

  function renderComposerPreview() {
    var box = $("composer-preview");
    box.innerHTML = "";
    var raw = $("composer-input").value;
    if (!raw.trim()) {
      box.classList.remove("is-visible");
      return;
    }
    var p = D.parse.quickAdd(raw, state.lists);
    var chips = [];
    if (p.due) {
      var c = el("span", "chip due is-" + dates.dueState(p.due));
      c.appendChild(icon("calendar"));
      c.appendChild(document.createTextNode(dates.dueLabel(p.due)));
      chips.push(c);
    }
    if (p.priority) {
      var pc = el("span", "chip prio p" + p.priority);
      pc.appendChild(icon("flag"));
      pc.appendChild(document.createTextNode(PRIORITY_NAMES[p.priority]));
      chips.push(pc);
    }
    if (p.listId) {
      var list = findList(p.listId);
      var lc = el("span", "chip list");
      var dot = el("span", "dot");
      dot.style.background = list.color;
      lc.appendChild(dot);
      lc.appendChild(document.createTextNode(list.name));
      chips.push(lc);
    }
    p.tags.forEach(function (tag) {
      chips.push(el("span", "chip tag", "#" + tag));
    });
    box.classList.toggle("is-visible", chips.length > 0);
    chips.forEach(function (c) {
      box.appendChild(c);
    });
  }

  /* ---------- Gezinme (mobil) ---------- */

  function openNav() {
    document.body.classList.add("nav-open");
  }

  function closeNav() {
    document.body.classList.remove("nav-open");
  }

  /* ---------- Sürükle bırak ---------- */

  function clearDropMarks() {
    Array.prototype.forEach.call(document.querySelectorAll(".drop-before, .drop-after, .is-drop-target"), function (n) {
      n.classList.remove("drop-before", "drop-after", "is-drop-target");
    });
  }

  function makeDropTarget(node, view) {
    if (view.type === "smart" && view.id === "all") return;
    node.addEventListener("dragover", function (e) {
      if (!ui.dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      node.classList.add("is-drop-target");
    });
    node.addEventListener("dragleave", function () {
      node.classList.remove("is-drop-target");
    });
    node.addEventListener("drop", function (e) {
      if (!ui.dragId) return;
      e.preventDefault();
      var id = ui.dragId;
      ui.dragId = null;
      clearDropMarks();
      dropOnView(id, view);
    });
  }

  function bindBoardDrag() {
    var board = $("board");
    board.addEventListener("dragstart", function (e) {
      var row = e.target.closest && e.target.closest(".task");
      if (!row) return;
      ui.dragId = row.dataset.id;
      e.dataTransfer.effectAllowed = "move";
      try {
        e.dataTransfer.setData("text/plain", row.dataset.id);
      } catch (err) {
        /* bazı tarayıcılar izin vermez */
      }
      requestAnimationFrame(function () {
        row.classList.add("is-dragging");
      });
      document.body.classList.add("is-dragging");
    });
    board.addEventListener("dragover", function (e) {
      if (!ui.dragId) return;
      var row = e.target.closest(".task");
      var list = row && row.parentNode;
      if (!row || !list || list.dataset.reorder !== "1" || row.dataset.id === ui.dragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      var rect = row.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      if (!row.classList.contains(after ? "drop-after" : "drop-before")) {
        clearDropMarks();
        row.classList.add(after ? "drop-after" : "drop-before");
      }
    });
    board.addEventListener("drop", function (e) {
      var row = e.target.closest(".task");
      if (!ui.dragId || !row) return;
      e.preventDefault();
      var after = row.classList.contains("drop-after");
      var id = ui.dragId;
      ui.dragId = null;
      clearDropMarks();
      moveTask(id, row.dataset.id, after);
    });
    board.addEventListener("dragend", function () {
      ui.dragId = null;
      clearDropMarks();
      document.body.classList.remove("is-dragging");
      Array.prototype.forEach.call(document.querySelectorAll(".is-dragging"), function (n) {
        n.classList.remove("is-dragging");
      });
    });
  }

  /* ---------- Klavye ---------- */

  function visibleIds() {
    return Array.prototype.map.call(document.querySelectorAll("#board .task"), function (n) {
      return n.dataset.id;
    });
  }

  function select(id) {
    ui.selectedId = id;
    Array.prototype.forEach.call(document.querySelectorAll("#board .task"), function (n) {
      n.classList.toggle("is-selected", n.dataset.id === id);
    });
    var row = document.querySelector('.task[data-id="' + id + '"]');
    if (row) {
      row.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
      var t = row.querySelector(".task-title");
      if (t) t.focus({ preventScroll: true });
    }
  }

  function moveSelection(step) {
    var ids = visibleIds();
    if (!ids.length) return;
    var i = ids.indexOf(ui.selectedId);
    var next = i < 0 ? (step > 0 ? 0 : ids.length - 1) : Math.max(0, Math.min(ids.length - 1, i + step));
    select(ids[next]);
  }

  var pendingG = false;

  function onKeydown(e) {
    var modalOpen = !$("modal").hidden;
    if (e.key === "Escape") {
      if (modalOpen) return closeModal();
      if (ui.detailId) return closeDetail();
      if (document.body.classList.contains("nav-open")) return closeNav();
      if (document.activeElement === $("search-input") && ui.query) return clearSearch();
      if (isTyping(e.target)) return e.target.blur();
      if (ui.selectedId) return select(null);
      return;
    }
    if (modalOpen) {
      if (e.key === "Tab") trapFocus(e, document.querySelector(".modal"));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !isTyping(e.target)) {
      if (ui.lastDeleted) {
        e.preventDefault();
        undoDelete();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("search-input").focus();
      $("search-input").select();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTyping(e.target)) return;
    if (ui.detailId && $("detail").contains(e.target)) return;

    var key = e.key;
    if (pendingG) {
      pendingG = false;
      var map = { b: "today", t: "all", y: "upcoming", o: "important" };
      if (map[key.toLowerCase()]) {
        e.preventDefault();
        setView({ type: "smart", id: map[key.toLowerCase()] });
      }
      return;
    }
    var selected = ui.selectedId && findTask(ui.selectedId);
    switch (key) {
      case "n":
      case "N":
        e.preventDefault();
        $("composer-input").focus();
        break;
      case "/":
        e.preventDefault();
        $("search-input").focus();
        break;
      case "?":
        e.preventDefault();
        showShortcuts();
        break;
      case "g":
      case "G":
        pendingG = true;
        setTimeout(function () {
          pendingG = false;
        }, 900);
        break;
      case "j":
      case "ArrowDown":
        e.preventDefault();
        moveSelection(1);
        break;
      case "k":
      case "ArrowUp":
        e.preventDefault();
        moveSelection(-1);
        break;
      case "x":
      case " ":
        if (selected) {
          e.preventDefault();
          toggleTask(selected.id);
        }
        break;
      case "Enter":
      case "e":
        if (selected) {
          e.preventDefault();
          openDetail(selected.id);
        }
        break;
      case "Delete":
      case "Backspace":
        if (selected) {
          e.preventDefault();
          var ids = visibleIds();
          var i = ids.indexOf(selected.id);
          var neighbor = ids[i + 1] || ids[i - 1] || null;
          deleteTask(selected.id);
          if (neighbor) select(neighbor);
        }
        break;
      case "t":
        if (selected) {
          e.preventDefault();
          updateTask(selected.id, { due: dates.today() });
          select(selected.id);
          showToast("Bugüne alındı.");
        }
        break;
      case "1":
      case "2":
      case "3":
      case "0":
        if (selected) {
          e.preventDefault();
          updateTask(selected.id, { priority: Number(key) });
          select(selected.id);
        }
        break;
    }
  }

  function trapFocus(e, container) {
    var items = container.querySelectorAll("button, input, select, textarea, [tabindex]:not([tabindex='-1'])");
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ---------- Olay bağlama ---------- */

  function bind() {
    $("composer").addEventListener("submit", function (e) {
      e.preventDefault();
      addFromComposer();
    });
    $("composer-input").addEventListener("input", renderComposerPreview);

    var searchTimer;
    $("search-input").addEventListener("input", function (e) {
      clearTimeout(searchTimer);
      var value = e.target.value;
      searchTimer = setTimeout(function () {
        ui.query = value.trim();
        ui.selectedId = null;
        render();
      }, 120);
    });

    $("sort-select").addEventListener("change", function (e) {
      state.settings.sort = e.target.value;
      persist();
      render();
    });
    $("priority-select").addEventListener("change", function (e) {
      state.settings.priorityFilter = Number(e.target.value);
      persist();
      render();
    });

    $("board").addEventListener("click", function (e) {
      var actionNode = e.target.closest("[data-action]");
      var row = e.target.closest(".task");
      if (!row) return;
      var id = row.dataset.id;
      var action = actionNode ? actionNode.dataset.action : "open";
      if (action === "toggle") toggleTask(id);
      else if (action === "delete") deleteTask(id);
      else if (action === "tag") setView({ type: "tag", id: actionNode.dataset.tag });
      else openDetail(id);
    });

    $("board").addEventListener("focusin", function (e) {
      var row = e.target.closest(".task");
      if (row && ui.selectedId !== row.dataset.id) {
        ui.selectedId = row.dataset.id;
        Array.prototype.forEach.call(document.querySelectorAll("#board .task"), function (n) {
          n.classList.toggle("is-selected", n === row);
        });
      }
    });

    $("add-list-btn").addEventListener("click", showNewListForm);
    $("new-list-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("new-list-input").value;
      $("new-list-form").hidden = true;
      createList(name);
    });
    $("new-list-input").addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        $("new-list-form").hidden = true;
      }
    });
    $("new-list-input").addEventListener("blur", function () {
      setTimeout(function () {
        $("new-list-form").hidden = true;
      }, 120);
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-choice]"), function (b) {
      b.addEventListener("click", function () {
        state.settings.theme = b.dataset.themeChoice;
        persist();
        applyTheme();
        syncThemeButtons();
      });
    });
    if (darkQuery) {
      var onScheme = function () {
        if (state.settings.theme === "system") applyTheme();
      };
      if (darkQuery.addEventListener) darkQuery.addEventListener("change", onScheme);
      else if (darkQuery.addListener) darkQuery.addListener(onScheme);
    }

    $("export-btn").addEventListener("click", exportData);
    $("import-btn").addEventListener("click", function () {
      $("import-file").click();
    });
    $("import-file").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0];
      if (file) importFile(file);
      e.target.value = "";
    });
    $("help-btn").addEventListener("click", showShortcuts);

    $("menu-btn").addEventListener("click", openNav);
    $("nav-scrim").addEventListener("click", closeNav);

    // Ayrıntı paneli
    $("detail-close").addEventListener("click", function () {
      closeDetail();
    });
    $("detail-scrim").addEventListener("click", function () {
      closeDetail();
    });
    $("detail-check").addEventListener("click", function () {
      var task = findTask(ui.detailId);
      if (!task) return;
      task.done = !task.done;
      task.completedAt = task.done ? new Date().toISOString() : null;
      persist();
      fillDetail(task);
      render();
      if (task.done) maybeCelebrate();
    });
    $("detail-title").addEventListener("input", function (e) {
      autosize(e.target);
      var value = e.target.value.replace(/\n/g, " ");
      if (value !== e.target.value) e.target.value = value;
      if (value.trim()) updateTask(ui.detailId, { title: value.trim() }, { quiet: true });
    });
    $("detail-title").addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        e.target.blur();
      }
    });
    $("detail-title").addEventListener("blur", function (e) {
      var task = findTask(ui.detailId);
      if (task && !e.target.value.trim()) e.target.value = task.title;
    });
    $("detail-list").addEventListener("change", function (e) {
      updateTask(ui.detailId, { listId: e.target.value });
      var list = findList(e.target.value);
      $("detail-crumb").textContent = list ? list.name : "";
    });
    $("detail-due").addEventListener("change", function (e) {
      updateTask(ui.detailId, { due: dates.isKey(e.target.value) ? e.target.value : null });
    });
    $("quick-dates").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !ui.detailId) return;
      var due = b.dataset.days === "clear" ? null : dates.addDays(dates.today(), Number(b.dataset.days));
      $("detail-due").value = due || "";
      updateTask(ui.detailId, { due: due });
    });
    $("detail-priority").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !ui.detailId) return;
      updateTask(ui.detailId, { priority: Number(b.dataset.priority) });
      var task = findTask(ui.detailId);
      syncPriority(task);
      syncDetailCheck();
    });
    $("detail-tag-input").addEventListener("keydown", function (e) {
      var input = e.target;
      if ((e.key === "Enter" || e.key === ",") && input.value.trim()) {
        e.preventDefault();
        addDetailTag(input.value);
        input.value = "";
      } else if (e.key === "Backspace" && !input.value) {
        var task = findTask(ui.detailId);
        if (task && task.tags.length) {
          task.tags.pop();
          persist();
          renderDetailTags(task);
          render();
        }
      }
    });
    $("detail-tag-input").addEventListener("change", function (e) {
      // Öneri listesinden seçildiğinde
      if (e.target.value.trim()) {
        addDetailTag(e.target.value);
        e.target.value = "";
      }
    });
    $("tag-editor").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) $("detail-tag-input").focus();
    });
    $("subtask-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var input = $("subtask-input");
      var title = input.value.trim();
      var task = findTask(ui.detailId);
      if (!title || !task) return;
      task.subtasks.push({ id: store.uid(), title: title, done: false });
      input.value = "";
      persist();
      renderSubtasks(task);
      renderBoard();
    });
    $("detail-notes").addEventListener("input", function (e) {
      autosize(e.target);
      updateTask(ui.detailId, { notes: e.target.value }, { quiet: true });
    });
    $("detail-delete").addEventListener("click", function () {
      if (ui.detailId) deleteTask(ui.detailId);
    });

    $("modal").addEventListener("click", function (e) {
      if (e.target === e.currentTarget) closeModal();
    });

    document.addEventListener("keydown", onKeydown);
    bindBoardDrag();

    // Başka bir sekmede yapılan değişiklikleri al.
    root.addEventListener("storage", function (e) {
      if (e.key !== "claude-duet.v2") return;
      state = store.load();
      applyTheme();
      if (ui.detailId && !findTask(ui.detailId)) closeDetail(false);
      render();
    });

    // Gece yarısı geçince "Bugün" görünümü güncel kalsın.
    var lastDay = dates.today();
    setInterval(function () {
      if (dates.today() !== lastDay) {
        lastDay = dates.today();
        render();
      }
    }, 60000);
  }

  applyTheme();
  bind();
  render();
  persist();
})(window);
