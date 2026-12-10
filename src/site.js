// site.js — piccoli comportamenti del sito: fit del testo, reveal allo scroll, righello.
(function () {
  var doc = document;

  // 1) Titoli che riempiono la larghezza disponibile
  function fitAll() {
    var els = doc.querySelectorAll('[data-fit]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], inner = el.firstElementChild;
      if (!inner) continue;
      var cs = getComputedStyle(el);
      var avail = el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
      if (!avail || avail < 0) continue;
      el.style.fontSize = '100px';
      var w = inner.getBoundingClientRect().width;
      if (w > 0) el.style.fontSize = (100 * avail / w).toFixed(2) + 'px';
    }
  }
  var raf;
  function scheduleFit() { cancelAnimationFrame(raf); raf = requestAnimationFrame(fitAll); }
  fitAll();
  window.addEventListener('resize', scheduleFit);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fitAll);
  window.addEventListener('load', fitAll);

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  // 2) Griglia di "+" interattiva (stessa logica del componente Framer)
  var SP = 60, RADIUS = 150, MAXO = 1, BASE = 0.15, FOOT_BASE = 0.4, DARKEN = 0.3;
  var PATH = 'M3.25 0H4.75V3.25H8V4.75H4.75V8H3.25V4.75H0V3.25H3.25Z';
  var NS = 'http://www.w3.org/2000/svg';
  var grids = [];
  function buildGrids() {
    grids = [];
    var hosts = doc.querySelectorAll('[data-grid]');
    for (var i = 0; i < hosts.length; i++) {
      var host = hosts[i], w = host.clientWidth, h = host.clientHeight;
      var cols = Math.ceil(w / SP), rows = Math.ceil(h / SP), cells = [];
      host.textContent = '';
      var frag = doc.createDocumentFragment();
      for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
        var x = c * SP + SP / 2, y = r * SP + SP / 2;
        var svg = doc.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 8 8');
        svg.style.left = x + 'px'; svg.style.top = y + 'px';
        var p = doc.createElementNS(NS, 'path'); p.setAttribute('d', PATH);
        svg.appendChild(p); frag.appendChild(svg);
        cells.push({ el: svg, x: x, y: y });
      }
      host.appendChild(frag);
      var base = host.closest && host.closest('.ftr') ? FOOT_BASE : BASE;  // nel footer i crocini sono più visibili
      if (base !== BASE) for (var k = 0; k < cells.length; k++) cells[k].el.style.opacity = base;
      grids.push({ host: host, cells: cells, base: base });
    }
  }
  var mx = null, my = null, mraf;
  function lightUp() {
    mraf = 0;
    if (mx === null) return;
    for (var g = 0; g < grids.length; g++) {
      var rc = grids[g].host.getBoundingClientRect(), px = mx - rc.left, py = my - rc.top, cells = grids[g].cells, base = grids[g].base;
      for (var i = 0; i < cells.length; i++) {
        var dx = cells[i].x - px, dy = cells[i].y - py, d = Math.sqrt(dx * dx + dy * dy), o = base;
        if (d <= RADIUS) {
          var r = Math.max(base, (1 - d / RADIUS) * MAXO);
          o = r > base ? r + ((r - base) / (1 - base)) * DARKEN : r;
        }
        cells[i].el.style.opacity = Math.min(1, o).toFixed(3);
      }
    }
  }
  buildGrids();
  window.addEventListener('resize', function () {
    clearTimeout(buildGrids._t);
    buildGrids._t = setTimeout(function () { buildGrids(); }, 120);
  });
  window.addEventListener('load', buildGrids);
  // ricostruisce la griglia se l'altezza del contenitore cambia (font/immagini caricati dopo, barra del browser mobile)
  if (window.ResizeObserver) {
    var gridSizes = '';
    var ro = new ResizeObserver(function () {
      var sig = Array.prototype.map.call(doc.querySelectorAll('[data-grid]'), function (h) { return h.clientWidth + 'x' + h.clientHeight; }).join();
      if (sig !== gridSizes) { gridSizes = sig; buildGrids(); }
    });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-grid]'), function (h) { ro.observe(h); });
  }
  if (!reduce) window.addEventListener('mousemove', function (e) {
    mx = e.clientX; my = e.clientY;
    if (!mraf) mraf = requestAnimationFrame(lightUp);
  }, { passive: true });

  // 2c) Scroll fluido (stile Lenis, come il componente "Smooth Scroll" di Framer):
  //     la rotella sposta un bersaglio e la pagina lo insegue con un'interpolazione.
  if (!reduce && fine) {
    var target = window.scrollY, cur = window.scrollY, running = false, LERP = 0.085;
    var maxScroll = function () { return doc.documentElement.scrollHeight - window.innerHeight; };
    var step = function () {
      cur += (target - cur) * LERP;
      if (Math.abs(target - cur) < 0.3) { cur = target; running = false; }
      window.scrollTo(0, cur);
      if (running) requestAnimationFrame(step);
    };
    doc.documentElement.classList.add('smooth');
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.defaultPrevented) return;           // zoom
      var el = e.target, scrollable = false;
      while (el && el !== doc.body && el.nodeType === 1) {   // lascia stare aree scorrevoli interne
        var cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight) { scrollable = true; break; }
        el = el.parentElement;
      }
      if (scrollable) return;
      e.preventDefault();
      var dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      if (!running) cur = window.scrollY;
      target = Math.max(0, Math.min(maxScroll(), (running ? target : cur) + dy));
      if (!running) { running = true; requestAnimationFrame(step); }
    }, { passive: false });
    // tastiera, barra di scorrimento e link ancora: riallinea il bersaglio
    window.addEventListener('scroll', function () { if (!running) { target = cur = window.scrollY; } }, { passive: true });
    window.addEventListener('keydown', function () { running = false; target = cur = window.scrollY; });
  }

  // 3) Cursore a mirino (solo con mouse), si inverte sullo sfondo
  if (fine) {
    var reticle = doc.createElement('div');
    reticle.className = 'cursor'; reticle.setAttribute('aria-hidden', 'true');
    reticle.innerHTML = '<svg viewBox="0 0 44 44"><path d="M 22.5 13.904 C 24.525 14.014 26.269 14.802 27.734 16.266 C 29.198 17.731 29.986 19.475 30.096 21.5 L 44 21.5 L 44 22.5 L 30.096 22.5 C 29.986 24.525 29.198 26.269 27.734 27.734 C 26.269 29.198 24.525 29.986 22.5 30.096 L 22.5 44 L 21.5 44 L 21.5 30.096 C 19.475 29.986 17.731 29.198 16.266 27.734 C 14.802 26.269 14.014 24.525 13.904 22.5 L 0 22.5 L 0 21.5 L 13.904 21.5 C 14.014 19.475 14.802 17.731 16.266 16.266 C 17.731 14.802 19.475 14.014 21.5 13.904 L 21.5 0 L 22.5 0 Z M 16.973 16.973 C 15.704 18.242 15.015 19.751 14.906 21.5 L 21.5 21.5 L 21.5 14.906 C 19.751 15.015 18.242 15.704 16.973 16.973 Z M 22.5 21.5 L 29.094 21.5 C 28.985 19.751 28.296 18.242 27.027 16.973 C 25.758 15.704 24.249 15.015 22.5 14.906 Z M 14.906 22.5 C 15.015 24.249 15.704 25.758 16.973 27.027 C 18.242 28.296 19.751 28.985 21.5 29.094 L 21.5 22.5 Z M 22.5 29.094 C 24.249 28.985 25.758 28.296 27.027 27.027 C 28.296 25.758 28.985 24.249 29.094 22.5 L 22.5 22.5 Z"/></svg>';
    doc.body.appendChild(reticle);
    window.addEventListener('mousemove', function (e) {
      reticle.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)';
      if (!reticle.classList.contains('on')) { reticle.classList.add('on'); doc.documentElement.classList.add('has-cursor'); }
    }, { passive: true });
    doc.documentElement.addEventListener('mouseleave', function () { reticle.classList.remove('on'); doc.documentElement.classList.remove('has-cursor'); });
  }
  // iOS: abilita lo stato :active (bottone bianco al tocco)
  doc.addEventListener('touchstart', function () {}, { passive: true });

  // 3) Testo introduttivo dei progetti: effetto per riga (Framer "Text effect")
  var intro = doc.querySelector('.pintro');
  var ip = intro && intro.querySelector('p');
  if (ip && !reduce && 'IntersectionObserver' in window) {
    var src = ip.innerHTML.replace(/<br\s*\/?>/gi, '\n'), plain = doc.createElement('div');
    plain.innerHTML = src; src = plain.textContent;
    var played = false;
    var splitLines = function () {
      ip.classList.remove('split'); ip.textContent = '';
      // Misura le righe con un flusso identico a quello finale: parole che non si spezzano (nowrap) e <br> veri tra i paragrafi.
      var parts = src.split('\n'), words = [];
      parts.forEach(function (ln, li) {
        ln.split(/\s+/).filter(Boolean).forEach(function (w) {
          var sp = doc.createElement('span'); sp.textContent = w; sp.style.whiteSpace = 'nowrap';
          words.push(sp); ip.appendChild(sp); ip.appendChild(doc.createTextNode(' '));
        });
        if (li < parts.length - 1) ip.appendChild(doc.createElement('br'));
      });
      var lines = [], lastTop = null;
      words.forEach(function (w) {
        var t = w.offsetTop;
        if (lastTop === null || Math.abs(t - lastTop) > 2) { lines.push([]); lastTop = t; }
        lines[lines.length - 1].push(w.textContent);
      });
      ip.textContent = '';
      lines.forEach(function (ws, i) {
        var l = doc.createElement('span'); l.className = 'ln'; l.style.setProperty('--i', i); l.textContent = ws.join(' '); ip.appendChild(l);
      });
      ip.classList.add('split');
      if (played) intro.classList.add('is-set');
    };
    var lastW = 0;
    var doSplit = function () { splitLines(); lastW = ip.clientWidth; };
    var start = function () { doSplit(); };
    (doc.fonts && doc.fonts.load ? doc.fonts.load('1em "Apfel Grotezk"').catch(function () {}).then(function () { return doc.fonts.ready; }) : Promise.resolve()).then(start);
    if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', function () { doSplit(); });
    window.addEventListener('resize', function () { clearTimeout(splitLines._t); splitLines._t = setTimeout(function () { if (ip.clientWidth !== lastW) doSplit(); }, 150); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting && !played) { played = true; intro.classList.add('is-in'); io.disconnect(); } });
    }, { rootMargin: '0px 0px 10% 0px', threshold: 0 });
    io.observe(ip);
  }
})();

// Selettore lingua: ricorda la scelta (cookie "lang") così la scelta automatica per nazione non la scavalca più.
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('.hdr-lang a[hreflang]');
  if (!a || document.body.classList.contains('is-preview')) return;
  try { document.cookie = 'lang=' + a.getAttribute('hreflang') + '; path=/; max-age=31536000; SameSite=Lax'; } catch (err) {}
});
