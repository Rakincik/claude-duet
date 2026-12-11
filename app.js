(function () {
  "use strict";

  var STORAGE_KEY = "claude-duet.todos";

  var form = document.getElementById("add-form");
  var input = document.getElementById("new-task");
  var list = document.getElementById("task-list");
  var empty = document.getElementById("empty");
  var summary = document.getElementById("summary");
  var clearDone = document.getElementById("clear-done");
  var filterButtons = document.querySelectorAll(".filter");

  var tasks = load();
  var filter = "all";

  function load() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved) ? saved : [];
    } catch (e) {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (e) {
      // Tarayıcı depolamaya izin vermiyorsa uygulama yine de çalışır.
    }
  }

  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function addTask(text) {
    tasks.push({ id: newId(), text: text, done: false });
    save();
    render();
  }

  function toggleTask(id) {
    tasks.forEach(function (task) {
      if (task.id === id) task.done = !task.done;
    });
    save();
    render();
  }

  function deleteTask(id) {
    tasks = tasks.filter(function (task) {
      return task.id !== id;
    });
    save();
    render();
  }

  function visibleTasks() {
    return tasks.filter(function (task) {
      if (filter === "active") return !task.done;
      if (filter === "done") return task.done;
      return true;
    });
  }

  function render() {
    list.innerHTML = "";

    visibleTasks().forEach(function (task) {
      var item = document.createElement("li");
      item.className = "task" + (task.done ? " is-done" : "");

      var checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = task.done;
      checkbox.id = "task-" + task.id;
      checkbox.addEventListener("change", function () {
        toggleTask(task.id);
      });

      var label = document.createElement("label");
      label.className = "task-text";
      label.htmlFor = checkbox.id;
      label.textContent = task.text;

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete";
      remove.setAttribute("aria-label", "Görevi sil: " + task.text);
      remove.title = "Sil";
      remove.textContent = "×";
      remove.addEventListener("click", function () {
        deleteTask(task.id);
      });

      item.appendChild(checkbox);
      item.appendChild(label);
      item.appendChild(remove);
      list.appendChild(item);
    });

    var remaining = tasks.filter(function (task) {
      return !task.done;
    }).length;
    var doneCount = tasks.length - remaining;

    if (tasks.length === 0) {
      summary.textContent = "Bugün için temiz bir sayfa.";
    } else if (remaining === 0) {
      summary.textContent = "Hepsi tamam. Harika iş!";
    } else {
      summary.textContent = remaining + " görev kaldı";
    }

    var shown = visibleTasks().length;
    empty.hidden = shown > 0;
    if (tasks.length === 0) {
      empty.textContent = "Henüz görev yok. Yukarıdan bir tane ekle.";
    } else if (filter === "active") {
      empty.textContent = "Yapılacak görev kalmadı.";
    } else {
      empty.textContent = "Henüz tamamlanan görev yok.";
    }

    clearDone.hidden = doneCount === 0;
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    addTask(text);
    input.value = "";
    input.focus();
  });

  filterButtons.forEach(function (button) {
    button.addEventListener("click", function () {
      filter = button.dataset.filter;
      filterButtons.forEach(function (other) {
        other.classList.toggle("is-active", other === button);
        other.setAttribute("aria-pressed", other === button ? "true" : "false");
      });
      render();
    });
  });

  clearDone.addEventListener("click", function () {
    tasks = tasks.filter(function (task) {
      return !task.done;
    });
    save();
    render();
  });

  render();
  input.focus();
})();
