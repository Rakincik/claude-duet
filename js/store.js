/* Veri modeli ve tarayıcıda (localStorage) saklama. */
(function (root) {
  "use strict";

  var D = (root.Duet = root.Duet || {});

  var KEY = "claude-duet.v2";
  var OLD_KEY = "claude-duet.todos"; // ilk sürümün anahtarı
  var INBOX_ID = "inbox";
  var LIST_COLORS = ["#d97745", "#3f8cf0", "#2f9e6b", "#a86ae0", "#e5484d", "#e8a23a", "#14a3b8", "#e05c9c"];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function str(value, max) {
    return typeof value === "string" ? value.slice(0, max) : "";
  }

  function defaultSettings() {
    return { theme: "system", sort: "manual", priorityFilter: 0, completedOpen: true };
  }

  function defaultLists() {
    return [
      { id: INBOX_ID, name: "Gelen kutusu", color: "#8f8e88" },
      { id: uid(), name: "Kişisel", color: LIST_COLORS[1] },
      { id: uid(), name: "İş", color: LIST_COLORS[0] }
    ];
  }

  function createTask(fields) {
    fields = fields || {};
    return {
      id: uid(),
      title: fields.title || "",
      notes: fields.notes || "",
      done: false,
      priority: fields.priority || 0,
      due: fields.due || null,
      listId: fields.listId || INBOX_ID,
      tags: fields.tags ? fields.tags.slice() : [],
      subtasks: fields.subtasks ? fields.subtasks.slice() : [],
      createdAt: nowIso(),
      completedAt: null
    };
  }

  function normalizeList(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = str(raw.name, 40).trim();
    if (!name) return null;
    return {
      id: str(raw.id, 40) || uid(),
      name: name,
      color: /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : LIST_COLORS[0]
    };
  }

  function normalizeTask(raw, listIds) {
    if (!raw || typeof raw !== "object") return null;
    var title = str(raw.title != null ? raw.title : raw.text, 240).trim();
    if (!title) return null;
    var priority = Number(raw.priority);
    var tags = Array.isArray(raw.tags)
      ? raw.tags
          .map(function (t) {
            return str(t, 30).trim().toLocaleLowerCase("tr");
          })
          .filter(function (t, i, all) {
            return t && all.indexOf(t) === i;
          })
      : [];
    var subtasks = Array.isArray(raw.subtasks)
      ? raw.subtasks
          .map(function (s) {
            var t = s && str(s.title, 160).trim();
            return t ? { id: str(s.id, 40) || uid(), title: t, done: !!s.done } : null;
          })
          .filter(Boolean)
      : [];
    var done = !!raw.done;
    return {
      id: str(raw.id, 40) || uid(),
      title: title,
      notes: str(raw.notes, 5000),
      done: done,
      priority: priority >= 1 && priority <= 3 ? priority : 0,
      due: D.dates.isKey(raw.due) ? raw.due : null,
      listId: listIds.indexOf(raw.listId) >= 0 ? raw.listId : INBOX_ID,
      tags: tags,
      subtasks: subtasks,
      createdAt: str(raw.createdAt, 40) || nowIso(),
      completedAt: done ? str(raw.completedAt, 40) || nowIso() : null
    };
  }

  /* Dışarıdan gelen veriyi (kayıt ya da içe aktarılan dosya) güvenli biçime getirir. */
  function sanitize(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.tasks)) return null;
    var lists = (Array.isArray(data.lists) ? data.lists : []).map(normalizeList).filter(Boolean);
    var seen = {};
    lists = lists.filter(function (l) {
      if (seen[l.id]) return false;
      seen[l.id] = true;
      return true;
    });
    if (!seen[INBOX_ID]) lists.unshift({ id: INBOX_ID, name: "Gelen kutusu", color: "#8f8e88" });
    var listIds = lists.map(function (l) {
      return l.id;
    });
    var seenTasks = {};
    var tasks = data.tasks
      .map(function (t) {
        return normalizeTask(t, listIds);
      })
      .filter(function (t) {
        if (!t || seenTasks[t.id]) return false;
        seenTasks[t.id] = true;
        return true;
      });
    var settings = defaultSettings();
    var s = data.settings || {};
    if (["light", "dark", "system"].indexOf(s.theme) >= 0) settings.theme = s.theme;
    if (["manual", "due", "priority", "created", "alpha"].indexOf(s.sort) >= 0) settings.sort = s.sort;
    if ([0, 1, 2, 3].indexOf(s.priorityFilter) >= 0) settings.priorityFilter = s.priorityFilter;
    if (typeof s.completedOpen === "boolean") settings.completedOpen = s.completedOpen;
    return { version: 2, lists: lists, tasks: tasks, settings: settings };
  }

  function load() {
    try {
      var saved = sanitize(JSON.parse(localStorage.getItem(KEY)));
      if (saved) return saved;
    } catch (e) {
      /* bozuk kayıt: aşağıda temiz başlanır */
    }
    var state = { version: 2, lists: defaultLists(), tasks: [], settings: defaultSettings() };
    // İlk sürümden kalan görevleri Gelen kutusu'na taşı.
    try {
      var old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (Array.isArray(old)) {
        var ids = state.lists.map(function (l) {
          return l.id;
        });
        state.tasks = old
          .map(function (t) {
            return normalizeTask(t, ids);
          })
          .filter(Boolean);
      }
    } catch (e) {
      /* yok say */
    }
    return state;
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function nextColor(lists) {
    return LIST_COLORS[(lists.length - 1 + LIST_COLORS.length) % LIST_COLORS.length];
  }

  /* Tanıtım için örnek görevler. */
  function sampleTasks(lists) {
    var dates = D.dates;
    var t = dates.today();
    function listId(name) {
      var found = lists.filter(function (l) {
        return l.name === name;
      })[0];
      return found ? found.id : INBOX_ID;
    }
    function sub(title, done) {
      return { id: uid(), title: title, done: !!done };
    }
    function make(fields, done, completedDaysAgo) {
      var task = createTask(fields);
      if (done) {
        task.done = true;
        var d = new Date();
        d.setDate(d.getDate() - (completedDaysAgo || 0));
        task.completedAt = d.toISOString();
      }
      return task;
    }
    var work = listId("İş");
    var personal = listId("Kişisel");
    return [
      make({
        title: "Tanıtım videosunun senaryosunu bitir",
        listId: work,
        priority: 1,
        due: t,
        tags: ["video"],
        notes: "Önce uygulamanın en güçlü üç özelliğini göster, sonra kısa bir kapanış yap.",
        subtasks: [sub("Giriş bölümünü yaz", true), sub("Demo akışını planla"), sub("Kapanış cümlesini seç")]
      }),
      make({ title: "Ekran kaydı için uygulamayı hazırla", listId: work, priority: 2, due: t, tags: ["video", "hazırlık"] }),
      make({ title: "Fatura ödemelerini kontrol et", priority: 1, due: dates.addDays(t, -1), tags: ["finans"] }),
      make({
        title: "Market alışverişi",
        listId: personal,
        due: t,
        tags: ["ev"],
        subtasks: [sub("Süt"), sub("Ekmek", true), sub("Mevsim meyveleri")]
      }),
      make({ title: "Haftalık ekip toplantısı notlarını paylaş", listId: work, priority: 3, due: dates.addDays(t, 1), tags: ["toplantı"] }),
      make({ title: "Spor salonu: bacak günü", listId: personal, priority: 2, due: dates.addDays(t, 2), tags: ["sağlık"] }),
      make({ title: "Kitaptan 50 sayfa oku", listId: personal, due: dates.addDays(t, 3), tags: ["okuma"] }),
      make({ title: "Yeni proje fikirlerini not al", tags: ["fikir"] }),
      make({ title: "Sunum şablonunu güncelle", listId: work, priority: 2, due: t, tags: ["video"] }, true, 0),
      make({ title: "Diş hekiminden randevu al", listId: personal, tags: ["sağlık"] }, true, 1)
    ];
  }

  D.store = {
    INBOX_ID: INBOX_ID,
    LIST_COLORS: LIST_COLORS,
    uid: uid,
    load: load,
    save: save,
    sanitize: sanitize,
    createTask: createTask,
    nextColor: nextColor,
    sampleTasks: sampleTasks
  };
})(window);
