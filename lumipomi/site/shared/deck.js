/* lumipomi.com 첫 화면: 왼쪽 섹션 목록(부드럽게 이동, 지금 보는 화면 표시), 화면이 넘어올 때 효과, 게임 콘솔 */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var slides = [].slice.call(document.querySelectorAll('.slide'));
  var links = [].slice.call(document.querySelectorAll('.deck-nav a[href^="#"], a.scroll[href^="#"]'));

  function go(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    if (history.replaceState) history.replaceState(null, '', id === 'top' ? location.pathname : '#' + id);
  }
  links.forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); go(a.getAttribute('href').slice(1)); });
  });

  /* 언어 전환: 고른 언어를 기억하고(다음에 한국어 첫 화면에 와도 그 언어로), 보던 섹션을 그대로 연다 */
  [].slice.call(document.querySelectorAll('.deck-lang a[data-lang]')).forEach(function (a) {
    a.addEventListener('click', function (e) {
      try { localStorage.setItem('nd-lang', a.getAttribute('data-lang')); } catch (x) {}
      if (location.hash) { e.preventDefault(); location.href = a.getAttribute('href') + location.hash; }
    });
  });

  var navLinks = [].slice.call(document.querySelectorAll('.deck-nav ol a'));
  function mark(id) {
    navLinks.forEach(function (a) {
      if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
  }
  /* 지금 보는 화면: 화면 한가운데 줄을 지나는 섹션 (처음 화면이면 표시 없음) */
  var ticking = false;
  function current() {
    ticking = false;
    var mid = window.innerHeight / 2, id = '';
    for (var k = 0; k < slides.length; k++) {
      var r = slides[k].getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) { id = slides[k].id; break; }
    }
    /* 맨 끝까지 내렸으면 마지막 섹션 (마지막 화면이 위쪽까지 다 못 올라와도) */
    var se = document.scrollingElement || root;
    if (slides.length && window.innerHeight + (window.scrollY || se.scrollTop) >= se.scrollHeight - 4) id = slides[slides.length - 1].id;
    mark(id);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(current); } }, { passive: true });
  window.addEventListener('resize', current);
  if ('onscrollend' in window) window.addEventListener('scrollend', current);
  current();
  /* 넘어올 때 효과 */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('in'); });
    }, { threshold: 0.12 });
    slides.forEach(function (s) { io.observe(s); });
  } else {
    slides.forEach(function (s) { s.classList.add('in'); });
  }
  if (location.hash) { var h = document.getElementById(location.hash.slice(1)); if (h) h.classList.add('in'); }

  /* 게임 콘솔: ◀ ▶ 로 고르고 A(START)나 화면을 누르면 그 게임으로 간다 */
  var con = document.querySelector('[data-console]');
  if (con) {
    var q = function (k) { return con.querySelector('[data-c="' + k + '"]'); };
    var games = [];
    try { games = JSON.parse(q('games').textContent); } catch (e) {}
    var i = 0, screen = q('screen'), start = q('start'), dots = q('dots');
    function show(n) {
      if (!games.length) return;
      i = (n + games.length) % games.length;
      var g = games[i];
      q('title').textContent = g.t; q('desc').textContent = g.d;
      q('count').textContent = (i + 1) + ' / ' + games.length;
      screen.href = start.href = g.u;
      screen.style.setProperty('--glow', g.c);
      var L = document.documentElement.lang; start.setAttribute('aria-label', L === 'ja' ? g.t + 'をスタート' : L === 'en' ? 'Start ' + g.t : g.t + ' 시작');
      [].forEach.call(dots.children, function (d, k) { d.className = k === i ? 'on' : ''; });
    }
    q('prev').addEventListener('click', function () { show(i - 1); });
    q('next').addEventListener('click', function () { show(i + 1); });
    con.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
    });
    var x0 = null;
    screen.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    screen.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { show(dx < 0 ? i + 1 : i - 1); }
    });
    show(0);
  }
})();
