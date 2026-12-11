/* Hızlı ekleme satırını çözümler: "Sunumu bitir yarın !1 #iş @İş" gibi. */
(function (root) {
  "use strict";

  var D = (root.Duet = root.Duet || {});

  var WEEKDAYS = ["pazar", "pazartesi", "salı", "çarşamba", "perşembe", "cuma", "cumartesi"];
  var PRIORITY_WORDS = { "1": 1, "2": 2, "3": 3, "yüksek": 1, "acil": 1, "orta": 2, "düşük": 3 };
  var TAG_RE = /^#([\p{L}\p{N}_-]{1,30})$/u;
  var LIST_RE = /^@([\p{L}\p{N}_-]{1,40})$/u;

  function lower(s) {
    return String(s).toLocaleLowerCase("tr");
  }

  function compact(s) {
    return lower(s).replace(/\s+/g, "");
  }

  function quickAdd(text, lists) {
    var dates = D.dates;
    var result = { title: "", tags: [], priority: null, due: null, listId: null };
    var keep = [];

    String(text)
      .split(/\s+/)
      .forEach(function (word) {
        if (!word) return;
        var lw = lower(word);
        var m;

        if ((m = word.match(TAG_RE))) {
          var tag = lower(m[1]);
          if (result.tags.indexOf(tag) < 0) result.tags.push(tag);
          return;
        }

        if ((m = lw.match(/^!(1|2|3|yüksek|acil|orta|düşük)$/))) {
          result.priority = PRIORITY_WORDS[m[1]];
          return;
        }

        if ((m = word.match(LIST_RE))) {
          var wanted = compact(m[1]);
          var found = (lists || []).filter(function (list) {
            return compact(list.name) === wanted;
          })[0];
          if (found) {
            result.listId = found.id;
            return;
          }
        }

        if (lw === "bugün") {
          result.due = dates.today();
          return;
        }
        if (lw === "yarın") {
          result.due = dates.addDays(dates.today(), 1);
          return;
        }
        if (lw === "haftaya") {
          result.due = dates.addDays(dates.today(), 7);
          return;
        }
        var weekday = WEEKDAYS.indexOf(lw);
        if (weekday >= 0) {
          result.due = dates.nextWeekday(weekday);
          return;
        }

        keep.push(word);
      });

    result.title = keep.join(" ").trim();
    return result;
  }

  D.parse = { quickAdd: quickAdd, lower: lower };
})(window);
