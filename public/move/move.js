// 게임을 lumipomi.com 으로 옮기면서, 로그인하지 않은 사람의 기록(브라우저 저장소)도 함께 넘긴다.
// 저장소는 도메인마다 따로라 새 주소에서는 nihongodic.com 기록이 보이지 않는다. 그래서 새 주소의 페이지가
// 한 번 이 페이지로 왔다가 돌아가게 하고(tools/lumimove/lumimove.js), 여기서 그 게임 기록만 골라
// 돌아가는 주소의 # 뒤에 붙여 준다. # 뒤는 서버로 가지 않는다.
//   /move/?game=jeildang&back=https://jeildang.lumipomi.com/play/
// 돌아갈 곳은 아래 HOSTS 만 허용한다(다른 사이트로 기록이 새지 않게). 게임마다 정해진 키만 담는다.
(function () {
  "use strict";
  var HOSTS = ["lumipomi.com", "www.lumipomi.com", "jeildang.lumipomi.com"];
  var GAMES = {
    jeildang: { home: "https://jeildang.lumipomi.com/", keys: /^(party1:|jd-)/ },
    geumbaeji: { home: "https://lumipomi.com/games/geumbaeji/", keys: /^geumbaeji/ },
    pokemon: { home: "https://lumipomi.com/games/pokemon/", keys: /^(dex-|frlg-|rs-|bw-|b2w2-)/ },
    // 길드는 Godot 웹판이라 IndexedDB "/userfs" 에 저장 파일이 있다
    guild: { home: "https://lumipomi.com/games/guild/", keys: null, idb: "/userfs" }
  };
  var MAX = 1800000; // 주소 길이 한도(브라우저 대부분 2MB) 아래로

  var q = new URLSearchParams(location.search);
  var name = q.get("game");
  var g = Object.prototype.hasOwnProperty.call(GAMES, name) ? GAMES[name] : null;
  var back = g ? g.home : "https://lumipomi.com/";
  try {
    var b = new URL(q.get("back") || "");
    if (b.protocol === "https:" && HOSTS.indexOf(b.hostname) >= 0 && !b.username && !b.password && !b.port) {
      b.hash = "";
      back = b.href;
    }
  } catch (e) {}
  document.getElementById("go").href = back;

  function b64(bytes) {
    var s = "";
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function enc(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function finish(data) {
    var tail = "none";
    if (data) {
      var s = enc(data);
      if (s.length <= MAX) tail = s;
      else tail = "big";
    }
    if (tail === "big") {
      document.getElementById("msg").textContent = "기록이 너무 커서 자동으로 옮기지 못했어요. 새 주소에서 새로 시작해야 해요.";
      document.getElementById("alt").hidden = false;
      return;
    }
    location.replace(back + "#lumimove=" + tail);
  }

  function readLs() {
    var out = {}, n = 0;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (g.keys.test(k)) { out[k] = localStorage.getItem(k); n++; }
      }
    } catch (e) {}
    return n ? out : null;
  }

  function readIdb(dbName, done) {
    var settled = false;
    function end(v) { if (!settled) { settled = true; done(v); } }
    setTimeout(function () { end(null); }, 4000);
    var req;
    try {
      // 버전 없이 열어 이미 있는 DB만 읽는다. 없으면 upgradeneeded 에서 만들지 않고 그만둔다
      req = indexedDB.open(dbName);
    } catch (e) { return end(null); }
    req.onupgradeneeded = function () { try { req.transaction.abort(); } catch (e) {} end(null); };
    req.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); end(null); };
    req.onsuccess = function () {
      var db = req.result;
      if (!db.objectStoreNames.contains("FILE_DATA")) { db.close(); return end(null); }
      var rows = [];
      try {
        var st = db.transaction(["FILE_DATA"], "readonly").objectStore("FILE_DATA");
        var cur = st.openCursor();
        cur.onsuccess = function () {
          var c = cur.result;
          if (!c) {
            db.close();
            return end(rows.some(function (r) { return r.c != null; }) ? { db: dbName, ver: db.version, rows: rows } : null);
          }
          var v = c.value || {};
          rows.push({
            k: String(c.key),
            t: v.timestamp instanceof Date ? v.timestamp.getTime() : +v.timestamp || Date.now(),
            m: v.mode,
            c: v.contents ? b64(new Uint8Array(v.contents.buffer || v.contents, v.contents.byteOffset || 0, v.contents.byteLength)) : null
          });
          c.continue();
        };
        cur.onerror = function () { db.close(); end(null); };
      } catch (e) { db.close(); end(null); }
    };
  }

  if (!g) return finish(null);
  if (g.idb) {
    readIdb(g.idb, function (idb) { finish(idb ? { v: 1, g: name, idb: idb } : null); });
  } else {
    var ls = readLs();
    finish(ls ? { v: 1, g: name, ls: ls } : null);
  }
})();
