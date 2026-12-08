// Sincroniza el estado de la Page entre aparatos usando una planilla de Google (Apps Script).
(function () {
  "use strict";
  var URL = "https://script.google.com/macros/s/AKfycbxJQcbmjFRV-Xz9PF0fbvJ0qeFrVdVXq4qReLWEjK0STkb7Ge2uLRs9gu-abGWEWE8RNw/exec";
  if (!URL || URL.indexOf("http") !== 0) return;
  var KEYS = ["smuggs-v2", "smuggs-contacts"];
  var TS = "smuggs-sync-ts";
  var orig = Storage.prototype.setItem;
  var timer = null;

  function snapshot() {
    var d = {};
    KEYS.forEach(function (k) { var v = localStorage.getItem(k); if (v != null) d[k] = v; });
    return d;
  }
  function localTs() {
    var t = +localStorage.getItem(TS) || 0;
    if (!t && Object.keys(snapshot()).length) t = 1; // datos antiguos sin marca
    return t;
  }
  function push() {
    var body = JSON.stringify({ ts: +localStorage.getItem(TS) || Date.now(), data: snapshot() });
    fetch(URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body }).catch(function () {});
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(push, 800); }

  Storage.prototype.setItem = function (k, v) {
    orig.call(this, k, v);
    if (this === localStorage && KEYS.indexOf(k) !== -1) {
      orig.call(localStorage, TS, String(Date.now()));
      schedule();
    }
  };
  window.addEventListener("pagehide", function () {
    if (timer) { clearTimeout(timer); timer = null;
      try { navigator.sendBeacon(URL, new Blob([JSON.stringify({ ts: +localStorage.getItem(TS), data: snapshot() })], { type: "text/plain" })); } catch (e) {}
    }
  });

  fetch(URL + (URL.indexOf("?") === -1 ? "?" : "&") + "t=" + Date.now())
    .then(function (r) { return r.json(); })
    .then(function (remote) {
      var rts = +(remote && remote.ts) || 0, lts = localTs();
      if (rts > lts && remote.data) {
        KEYS.forEach(function (k) { if (k in remote.data) orig.call(localStorage, k, remote.data[k]); else localStorage.removeItem(k); });
        orig.call(localStorage, TS, String(rts));
        if (!sessionStorage.getItem("smuggs-synced-" + rts)) { sessionStorage.setItem("smuggs-synced-" + rts, "1"); location.reload(); }
      } else if (lts > rts) {
        if (lts === 1) orig.call(localStorage, TS, String(Date.now()));
        push();
      }
    })
    .catch(function () {});
})();
