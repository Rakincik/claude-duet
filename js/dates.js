/* Tarih yardımcıları. Son tarihler "YYYY-AA-GG" biçiminde, yerel saate göre saklanır. */
(function (root) {
  "use strict";

  var D = (root.Duet = root.Duet || {});

  var DAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
  var fmtShort = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
  var fmtShortYear = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  var fmtDayMonth = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });
  var fmtStamp = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function toKey(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function fromKey(key) {
    var p = String(key).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function isKey(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return toKey(fromKey(value)) === value;
  }

  function today() {
    return toKey(new Date());
  }

  function addDays(key, days) {
    var d = fromKey(key);
    d.setDate(d.getDate() + days);
    return toKey(d);
  }

  /* Bugünden kaç gün sonra (geçmiş için eksi). */
  function diff(key) {
    return Math.round((fromKey(key) - fromKey(today())) / 86400000);
  }

  function isToday(iso) {
    if (!iso) return false;
    var d = new Date(iso);
    return !isNaN(d) && toKey(d) === today();
  }

  function withinLastDays(iso, days) {
    if (!iso) return false;
    var d = new Date(iso);
    if (isNaN(d)) return false;
    return toKey(d) > addDays(today(), -days);
  }

  function shortDate(key) {
    var d = fromKey(key);
    return (d.getFullYear() === new Date().getFullYear() ? fmtShort : fmtShortYear).format(d);
  }

  function dueLabel(key) {
    var n = diff(key);
    if (n === 0) return "Bugün";
    if (n === 1) return "Yarın";
    if (n === -1) return "Dün";
    if (n > 1 && n < 7) return DAY_NAMES[fromKey(key).getDay()];
    return shortDate(key);
  }

  function dueState(key) {
    var n = diff(key);
    if (n < 0) return "overdue";
    if (n === 0) return "today";
    if (n <= 2) return "soon";
    return "later";
  }

  function groupLabel(key) {
    var n = diff(key);
    if (n < 0) return "Gecikmiş";
    if (n === 0) return "Bugün";
    if (n === 1) return "Yarın";
    return DAY_NAMES[fromKey(key).getDay()] + ", " + fmtDayMonth.format(fromKey(key));
  }

  function longToday() {
    var d = new Date();
    return DAY_NAMES[d.getDay()] + ", " + fmtDayMonth.format(d);
  }

  function stamp(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : fmtStamp.format(d);
  }

  /* Haftanın günü adına göre en yakın tarih (bugün dahil). */
  function nextWeekday(index) {
    var now = new Date();
    var delta = (index - now.getDay() + 7) % 7;
    return addDays(today(), delta);
  }

  D.dates = {
    DAY_NAMES: DAY_NAMES,
    toKey: toKey,
    fromKey: fromKey,
    isKey: isKey,
    today: today,
    addDays: addDays,
    diff: diff,
    isToday: isToday,
    withinLastDays: withinLastDays,
    shortDate: shortDate,
    dueLabel: dueLabel,
    dueState: dueState,
    groupLabel: groupLabel,
    longToday: longToday,
    stamp: stamp,
    nextWeekday: nextWeekday
  };
})(window);
