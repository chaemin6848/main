// lumipomi.com 쪽 게임 페이지에 넣는 "nihongodic.com 기록 받기" 스크립트.
// 게임 스크립트보다 먼저, <head> 안에서 불러야 한다(받은 기록을 게임이 처음 읽기 전에 써 넣으려고):
//   <script src="/shared/lumimove.js" data-game="jeildang"></script>   (jeildang | geumbaeji | guild | pokemon)
//
// 흐름: nihongodic.com 옛 주소 → (301, ?from=nihongodic 붙음) → 이 페이지
//   → 처음 한 번만 nihongodic.com/move/ 에 들렀다가(그쪽 브라우저 저장소를 읽음) → 이 페이지#lumimove=<기록>
//   → 여기서 기록을 이 도메인 저장소에 써 넣고 주소의 # 와 from 을 지운다.
// - 이미 이 도메인에 있는 값은 덮어쓰지 않는다(새 주소에서 이어서 한 기록이 이긴다).
// - 길드(Godot)는 IndexedDB "/userfs" 가 비어 있을 때만 넣고, 넣은 뒤 한 번 새로 고친다.
// - 검색 로봇과 저장소를 못 쓰는 브라우저는 들르지 않는다. 한 브라우저에서 한 번만 들른다(lumimove:<게임> 표시).
// - 직접 다시 받고 싶으면 LumiMove.start() (예: 설정 화면의 "nihongodic.com 기록 가져오기" 버튼).
(function () {
  "use strict";
  var me = document.currentScript;
  var game = me && me.getAttribute("data-game");
  if (!game) return;
  var OLD = "https://nihongodic.com/move/";
  var FLAG = "lumimove:" + game;

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }

  function cleanUrl() {
    var u = new URL(location.href);
    u.searchParams.delete("from");
    if (u.hash.indexOf("#lumimove=") === 0) u.hash = "";
    var s = u.pathname + (u.search === "?" ? "" : u.search) + u.hash;
    try { history.replaceState(history.state, "", s); } catch (e) {}
    return u.origin + s;
  }

  function go() {
    if (!lsSet(FLAG, "asked")) return false; // 저장소를 못 쓰면 돌아와도 못 넣으니 가지 않는다
    var back = cleanUrl();
    location.replace(OLD + "?game=" + encodeURIComponent(game) + "&back=" + encodeURIComponent(back));
    return true;
  }
  window.LumiMove = { start: go };

  function dec(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function putIdb(spec) {
    return new Promise(function (resolve) {
      var req;
      try { req = indexedDB.open(spec.db, spec.ver || 21); } catch (e) { return resolve(false); }
      req.onupgradeneeded = function () {
        var db = req.result, st;
        if (db.objectStoreNames.contains("FILE_DATA")) st = req.transaction.objectStore("FILE_DATA");
        else st = db.createObjectStore("FILE_DATA");
        if (!st.indexNames.contains("timestamp")) st.createIndex("timestamp", "timestamp", { unique: false });
      };
      req.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); resolve(false); };
      req.onsuccess = function () {
        var db = req.result;
        var tx = db.transaction(["FILE_DATA"], "readwrite"), st = tx.objectStore("FILE_DATA");
        var hasFile = false, cur = st.openCursor();
        cur.onsuccess = function () {
          var c = cur.result;
          if (c) { if (c.value && c.value.contents) hasFile = true; return hasFile ? null : c.continue(); }
          if (hasFile) return; // 이미 새 주소에서 저장한 게 있다
          spec.rows.forEach(function (r) {
            var v = { timestamp: new Date(r.t), mode: r.m };
            if (r.c != null) v.contents = dec(r.c);
            st.put(v, r.k);
          });
        };
        tx.oncomplete = function () { db.close(); resolve(!hasFile); };
        tx.onerror = tx.onabort = function () { db.close(); resolve(false); };
      };
    });
  }

  var h = location.hash;
  if (h.indexOf("#lumimove=") === 0) {
    var tail = h.slice(10);
    lsSet(FLAG, "done");
    cleanUrl();
    if (tail === "none" || tail === "big") return;
    var d;
    try { d = JSON.parse(new TextDecoder().decode(dec(tail))); } catch (e) { return; }
    if (!d || d.v !== 1 || d.g !== game) return;
    if (d.ls) {
      Object.keys(d.ls).forEach(function (k) {
        if (typeof d.ls[k] === "string" && lsGet(k) === null) lsSet(k, d.ls[k]);
      });
    }
    if (d.idb && d.idb.rows) {
      putIdb(d.idb).then(function (wrote) { if (wrote) location.reload(); });
    }
    return;
  }

  var q = new URLSearchParams(location.search);
  if (q.get("from") === "nihongodic") {
    var bot = navigator.webdriver || /bot|crawl|spider|slurp|lighthouse|preview|facebookexternalhit/i.test(navigator.userAgent);
    if (bot || lsGet(FLAG)) { cleanUrl(); return; }
    go();
  }
})();
