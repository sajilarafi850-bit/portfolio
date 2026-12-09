(function () {
  var rm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  var canHover = matchMedia('(hover:hover) and (pointer:fine)').matches;
  var root = document.documentElement;

  /* Scroll progress bar */
  var bar = document.getElementById('bar');
  function prog() {
    if (!bar) return;
    var h = root.scrollHeight - innerHeight;
    bar.style.width = (h > 0 ? (scrollY / h) * 100 : 0) + '%';
  }
  addEventListener('scroll', prog, { passive: true });
  prog();

  /* 2D fallback constellation (runs only if Three.js / WebGL fails) */
  function start2DFallback() {
    var pc = document.getElementById('particle-background');
    if (!pc || rm) return;
    var ctx = pc.getContext('2d');
    if (!ctx) return;
    var w = 0, h = 0, pts = [], raf = 0, active = true;
    var pointer = { x: null, y: null, radius: 130 };

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = window.innerWidth;
      h = window.innerHeight;
      pc.width = Math.floor(w * dpr);
      pc.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seed() {
      pts = [];
      var count = w < 768 ? 42 : 76;
      for (var i = 0; i < count; i++) {
        pts.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.36,
          vy: (Math.random() - 0.5) * 0.36,
          r: 1.1 + Math.random() * 1.4,
          c: i % 3 === 0 ? 'rgba(129, 140, 248, 0.7)' : 'rgba(56, 189, 248, 0.7)'
        });
      }
    }

    function tick() {
      if (!active || document.visibilityState === 'hidden') return;
      raf = requestAnimationFrame(tick);
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
        if (pointer.x !== null && pointer.y !== null) {
          var pdx = p.x - pointer.x, pdy = p.y - pointer.y;
          var pdist = Math.sqrt(pdx * pdx + pdy * pdy);
          if (pdist > 0 && pdist < pointer.radius) {
            var push = (pointer.radius - pdist) / pointer.radius * 0.7;
            p.x = Math.max(2, Math.min(w - 2, p.x + (pdx / pdist) * push));
            p.y = Math.max(2, Math.min(h - 2, p.y + (pdy / pdist) * push));
          }
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.c;
        ctx.fill();
        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j];
          var dx = p.x - q.x, dy = p.y - q.y;
          var dist = dx * dx + dy * dy;
          if (dist < 19600) {
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = 'rgba(148, 163, 184, ' + ((1 - dist / 19600) * 0.34).toFixed(3) + ')';
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }
      }
    }

    resize();
    seed();
    tick();
    if (canHover) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      }, { passive: true });
      document.addEventListener('mouseleave', function () { pointer.x = null; pointer.y = null; });
    }
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { active = false; cancelAnimationFrame(raf); }
      else { if (!active) { active = true; tick(); } }
    });
  }

  /* 3D Three.js Constellation / Plexus Network across ALL pages (matches reference screenshot) */
  (function initBg3D() {
    var cv = document.getElementById('bg3d');
    if (rm) return;
    if (!cv || typeof THREE !== 'object' || !THREE.WebGLRenderer) {
      start2DFallback();
      return;
    }

    var renderer = null, scene, camera, points, lines, nodes = [], maxEdges = 0;
    var ptPos, ptCol, linePos, lineCol;
    var raf = 0, running = false, mx = 0, my = 0;
    var spreadX = 16, spreadY = 9.5, spreadZ = 6;
    var linkDist = window.innerWidth < 768 ? 3.5 : 3.9;
    var linkDistSq = linkDist * linkDist;

    function createNodeTex() {
      var c = document.createElement('canvas');
      c.width = 48;
      c.height = 48;
      var g = c.getContext('2d');
      var grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.28, 'rgba(226,232,240,0.85)');
      grad.addColorStop(0.6, 'rgba(56,189,248,0.22)');
      grad.addColorStop(1, 'rgba(56,189,248,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 48, 48);
      return new THREE.CanvasTexture(c);
    }

    function setup() {
      if (renderer) return true;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' });
        if (!renderer.getContext()) {
          renderer = null;
          start2DFallback();
          return false;
        }
      } catch (e) {
        renderer = null;
        start2DFallback();
        return false;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(54, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 60);
      camera.position.set(0, 0, 10.5);

      var N = window.innerWidth < 768 ? 58 : 104;
      var clusterCount = 11;
      var centers = [];
      for (var k = 0; k < clusterCount; k++) {
        centers.push({
          x: (Math.random() - 0.5) * spreadX * 1.55,
          y: (Math.random() - 0.5) * spreadY * 1.55,
          z: (Math.random() - 0.5) * spreadZ * 1.2
        });
      }

      var cSky = new THREE.Color('#38bdf8');
      var cIndigo = new THREE.Color('#818cf8');
      var cWhite = new THREE.Color('#e2e8f0');

      ptPos = new Float32Array(N * 3);
      ptCol = new Float32Array(N * 3);
      nodes = [];

      for (var i = 0; i < N; i++) {
        var useCluster = i < Math.floor(N * 0.72);
        var x, y, z;
        if (useCluster) {
          var ctr = centers[i % clusterCount];
          x = ctr.x + (Math.random() - 0.5) * 4.2;
          y = ctr.y + (Math.random() - 0.5) * 3.4;
          z = ctr.z + (Math.random() - 0.5) * 3.0;
        } else {
          x = (Math.random() - 0.5) * spreadX * 1.65;
          y = (Math.random() - 0.5) * spreadY * 1.65;
          z = (Math.random() - 0.5) * spreadZ * 1.3;
        }
        nodes.push({
          x: x, y: y, z: z,
          vx: (Math.random() - 0.5) * 0.011,
          vy: (Math.random() - 0.5) * 0.011,
          vz: (Math.random() - 0.5) * 0.008
        });
        ptPos[i * 3] = x;
        ptPos[i * 3 + 1] = y;
        ptPos[i * 3 + 2] = z;

        var roll = Math.random();
        var clr = roll > 0.62 ? cWhite : roll > 0.3 ? cSky : cIndigo;
        ptCol[i * 3] = clr.r;
        ptCol[i * 3 + 1] = clr.g;
        ptCol[i * 3 + 2] = clr.b;
      }

      var ptGeo = new THREE.BufferGeometry();
      ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPos, 3));
      ptGeo.setAttribute('color', new THREE.BufferAttribute(ptCol, 3));
      var ptMat = new THREE.PointsMaterial({
        map: createNodeTex(),
        size: 0.24,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true
      });
      points = new THREE.Points(ptGeo, ptMat);
      scene.add(points);

      maxEdges = (N * (N - 1)) / 2;
      linePos = new Float32Array(maxEdges * 6);
      lineCol = new Float32Array(maxEdges * 6);
      var lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
      lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
      lineGeo.setDrawRange(0, 0);
      var lineMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.48,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      lines = new THREE.LineSegments(lineGeo, lineMat);
      scene.add(lines);

      resize();
      return true;
    }

    function resize() {
      if (!renderer) return;
      var w = window.innerWidth, h = Math.max(window.innerHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }

    function draw() {
      if (!running) return;
      raf = requestAnimationFrame(draw);

      var halfX = spreadX * 0.9, halfY = spreadY * 0.9, halfZ = spreadZ * 0.75;
      var pointerWorldX = mx * (spreadX * 0.45);
      var pointerWorldY = -my * (spreadY * 0.45);

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        n.z += n.vz;
        if (n.x > halfX || n.x < -halfX) n.vx *= -1;
        if (n.y > halfY || n.y < -halfY) n.vy *= -1;
        if (n.z > halfZ || n.z < -halfZ) n.vz *= -1;

        if (mx !== 0 || my !== 0) {
          var pdx = n.x - pointerWorldX;
          var pdy = n.y - pointerWorldY;
          var pd2 = pdx * pdx + pdy * pdy;
          if (pd2 > 0.01 && pd2 < 6.25) {
            var pd = Math.sqrt(pd2);
            var push = (2.5 - pd) * 0.008;
            n.x += (pdx / pd) * push;
            n.y += (pdy / pd) * push;
          }
        }

        ptPos[i * 3] = n.x;
        ptPos[i * 3 + 1] = n.y;
        ptPos[i * 3 + 2] = n.z;
      }
      points.geometry.attributes.position.needsUpdate = true;

      var edgeVert = 0;
      for (var i = 0; i < nodes.length; i++) {
        var a = nodes[i];
        for (var j = i + 1; j < nodes.length; j++) {
          var b = nodes[j];
          var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
          var d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < linkDistSq) {
            var alpha = 1 - Math.sqrt(d2) / linkDist;
            var r = 0.58 * alpha + 0.12 * alpha;
            var g = 0.72 * alpha;
            var bl = 0.92 * alpha;

            var base = edgeVert * 3;
            linePos[base] = a.x; linePos[base + 1] = a.y; linePos[base + 2] = a.z;
            linePos[base + 3] = b.x; linePos[base + 4] = b.y; linePos[base + 5] = b.z;

            lineCol[base] = r; lineCol[base + 1] = g; lineCol[base + 2] = bl;
            lineCol[base + 3] = r; lineCol[base + 4] = g; lineCol[base + 5] = bl;
            edgeVert += 2;
          }
        }
      }
      lines.geometry.setDrawRange(0, edgeVert);
      lines.geometry.attributes.position.needsUpdate = true;
      lines.geometry.attributes.color.needsUpdate = true;

      var scrollShift = (window.scrollY || 0) * -0.0022;
      camera.position.x += (mx * 0.95 - camera.position.x) * 0.04;
      camera.position.y += (-my * 0.65 + scrollShift - camera.position.y) * 0.04;
      camera.lookAt(0, scrollShift * 0.6, 0);

      renderer.render(scene, camera);
    }

    function syncState() {
      var ok = document.visibilityState !== 'hidden';
      if (ok) {
        if (!setup()) return;
        if (!running) { running = true; draw(); }
      } else if (running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    }

    if (canHover) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        mx = (e.clientX / window.innerWidth - 0.5) * 2;
        my = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      }, { passive: true });
      document.addEventListener('mouseleave', function () { mx = 0; my = 0; });
    }
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', syncState);
    syncState();
  })();

  /* Mobile menu drawer */
  var menuBtn = document.getElementById('menuBtn');
  var mobileNav = document.getElementById('mobileNav');
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', function () {
      var open = mobileNav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  /* Command-K Search Modal across all portfolio pages & items */
  var searchItems = [
    { title: 'Home', desc: 'Hero overview & main links', url: 'index.html', tag: 'Page' },
    { title: 'About Me & Focus Areas', desc: 'Background, stats strip, Computer Vision, NLP & Multimodal AI', url: 'about.html', tag: 'Page' },
    { title: 'Where I Focus (What I Do)', desc: 'Computer Vision, NLP & RAG, Multimodal AI', url: 'about.html#what-i-do', tag: 'About' },
    { title: 'Projects', desc: 'Featured AI/ML projects with sliders & pipelines', url: 'projects.html', tag: 'Page' },
    { title: 'Experience & Certificates', desc: 'Internships at ARCH Technologies & CodeAlpha, BSAI degree', url: 'experience.html', tag: 'Page' },
    { title: 'Skills', desc: 'AI/ML, frameworks, languages & tools', url: 'skills.html', tag: 'Page' },
    { title: 'FactFusion: Multimodal Misinformation Detection', desc: 'RoBERTa 90.27%, EfficientNet-B3, SHAP, Grad-CAM, Flask, React.js', url: 'projects.html#factfusion', tag: 'FYP' },
    { title: 'AI Research Assistant (RAG)', desc: 'LangChain, ChromaDB, Groq API, 72% accuracy, Streamlit', url: 'projects.html#rag', tag: 'Project' },
    { title: 'Brain Tumor Detection', desc: 'YOLO11, SAM2, OpenCV medical image segmentation', url: 'projects.html#brain-tumor', tag: 'Project' },
    { title: 'License Plate Detection', desc: 'YOLOv8 fine-tuned on 10,000-image Ukrainian dataset', url: 'projects.html#license-plate', tag: 'Project' },
    { title: 'Handwriting Recognition', desc: 'CNN, RNN, LSTM, MLP and SLP comparison', url: 'projects.html#more-projects', tag: 'Project' },
    { title: 'Eye Disease Detection', desc: 'ML models for retinal image analysis', url: 'projects.html#more-projects', tag: 'Project' },
    { title: 'Social Networking Database', desc: 'MySQL schema, ER diagrams and optimized queries', url: 'projects.html#more-projects', tag: 'Project' },
    { title: 'College Network Design', desc: 'Cisco Packet Tracer routers, switches and VLANs', url: 'projects.html#more-projects', tag: 'Project' },
    { title: 'Machine Learning Intern — ARCH Technologies', desc: 'Jun 2025 – Jul 2025 · Brain Tumor Detection with YOLO11 & SAM2', url: 'experience.html#arch', tag: 'Experience' },
    { title: 'Machine Learning Intern — CodeAlpha', desc: 'Dec 2025 · Translator App & FAQ Chatbot with TF-IDF', url: 'experience.html#codealpha', tag: 'Experience' },
    { title: 'BS Artificial Intelligence (BSAI) & Certificates', desc: 'SZABIST Islamabad · Sep 2022 – Jun 2026', url: 'experience.html#education', tag: 'Education' },
    { title: 'PyTorch, TensorFlow, LangChain, ChromaDB, OpenCV', desc: 'Core AI/ML frameworks & libraries', url: 'skills.html', tag: 'Skills' },
    { title: 'Email Sajila Rafi', desc: 'sajila.rafi850@gmail.com · Islamabad, Pakistan', url: 'mailto:sajila.rafi850@gmail.com', tag: 'Contact' }
  ];

  var searchBtn = document.getElementById('searchBtn');
  var searchModal = document.getElementById('searchModal');
  var searchInput = document.getElementById('searchInput');
  var searchResults = document.getElementById('searchResults');
  var searchEsc = document.getElementById('searchEsc');

  function renderSearch(q) {
    if (!searchResults) return;
    var term = (q || '').trim().toLowerCase();
    var matches = searchItems.filter(function (it) {
      return !term || (it.title + ' ' + it.desc + ' ' + it.tag).toLowerCase().indexOf(term) !== -1;
    });
    if (!matches.length) {
      searchResults.innerHTML = '<div class="search-empty">No matches found for "' + term.replace(/[<>&"]/g, '') + '"</div>';
      return;
    }
    searchResults.innerHTML = matches.map(function (it) {
      return '<a class="search-item" href="' + it.url + '"><div><strong>' + it.title + '</strong><span>' + it.desc + '</span></div><span class="search-tag">' + it.tag + '</span></a>';
    }).join('');
  }

  function openSearch() {
    if (!searchModal) return;
    searchModal.classList.add('open');
    renderSearch('');
    if (searchInput) {
      searchInput.value = '';
      setTimeout(function () { searchInput.focus(); }, 20);
    }
  }
  function closeSearch() {
    if (!searchModal) return;
    searchModal.classList.remove('open');
  }

  if (searchBtn) searchBtn.addEventListener('click', openSearch);
  if (searchEsc) searchEsc.addEventListener('click', closeSearch);
  if (searchModal) {
    searchModal.addEventListener('click', function (e) {
      if (e.target === searchModal) closeSearch();
    });
  }
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      renderSearch(searchInput.value);
    });
  }
  addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal && searchModal.classList.contains('open')) closeSearch();
      else openSearch();
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  });

  /* 3D background initialized above via initBg3D */

  /* 3-zone cursor sliders */
  document.querySelectorAll('[data-slider]').forEach(function (slider) {
    var frame = slider.querySelector('.slider-frame');
    var track = slider.querySelector('.slider-track');
    var slides = [].slice.call(slider.querySelectorAll('.slide'));
    var prev = slider.querySelector('.slider-btn.prev');
    var next = slider.querySelector('.slider-btn.next');
    var dots = [].slice.call(slider.querySelectorAll('.slider-dot'));
    var cur = 0, zone = null, edgeTimer = null, lastStep = 0, sx = 0, sy = 0, swiping = false;

    function clearEdge() { if (edgeTimer) { clearTimeout(edgeTimer); edgeTimer = null; } }
    function updateUI(idx) {
      cur = Math.max(0, Math.min(idx, slides.length - 1));
      track.style.transform = 'translateX(-' + (cur * 100) + '%)';
      dots.forEach(function (d, i) {
        var act = i === cur;
        d.classList.toggle('active', act);
        d.setAttribute('aria-selected', act ? 'true' : 'false');
      });
      var atStart = cur <= 0, atEnd = cur >= slides.length - 1;
      if (prev) prev.disabled = atStart;
      if (next) next.disabled = atEnd;
      frame.setAttribute('data-at-start', atStart ? 'true' : 'false');
      frame.setAttribute('data-at-end', atEnd ? 'true' : 'false');
    }
    function goTo(idx) {
      idx = Math.max(0, Math.min(idx, slides.length - 1));
      if (idx === cur) return;
      lastStep = performance.now();
      updateUI(idx);
    }
    function scheduleEdge(dir) {
      clearEdge();
      if ((dir < 0 && cur <= 0) || (dir > 0 && cur >= slides.length - 1)) return;
      var elapsed = performance.now() - lastStep;
      var wait = Math.max(400, 900 - elapsed);
      edgeTimer = setTimeout(function tick() {
        edgeTimer = null;
        if ((dir < 0 && zone !== 'left') || (dir > 0 && zone !== 'right')) return;
        if ((dir < 0 && cur <= 0) || (dir > 0 && cur >= slides.length - 1)) return;
        goTo(cur + dir);
        if ((dir < 0 && cur > 0) || (dir > 0 && cur < slides.length - 1)) {
          edgeTimer = setTimeout(tick, 900);
        }
      }, wait);
    }
    if (prev) prev.addEventListener('click', function () { clearEdge(); goTo(cur - 1); });
    if (next) next.addEventListener('click', function () { clearEdge(); goTo(cur + 1); });
    dots.forEach(function (d, i) { d.addEventListener('click', function () { clearEdge(); goTo(i); }); });
    frame.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var r = frame.getBoundingClientRect();
      if (!r.width) return;
      var ratio = (e.clientX - r.left) / r.width;
      var nz = ratio < 0.25 ? 'left' : ratio > 0.75 ? 'right' : 'center';
      frame.setAttribute('data-zone', nz);
      if (nz === zone) return;
      zone = nz;
      if (nz === 'center') clearEdge();
      else scheduleEdge(nz === 'left' ? -1 : 1);
    });
    frame.addEventListener('pointerleave', function () {
      zone = null;
      frame.removeAttribute('data-zone');
      clearEdge();
    });
    frame.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      swiping = true;
    }, { passive: true });
    frame.addEventListener('touchend', function (e) {
      if (!swiping || !e.changedTouches || !e.changedTouches.length) return;
      swiping = false;
      var dx = e.changedTouches[0].clientX - sx;
      var dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) {
        clearEdge();
        goTo(cur + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    slider.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); clearEdge(); goTo(cur - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); clearEdge(); goTo(cur + 1); }
    });
    updateUI(0);
  });

  /* Typing effect */
  var tEl = document.getElementById('typed');
  if (tEl && !rm) {
    var words = ['Computer Vision systems', 'NLP applications', 'RAG assistants', 'multimodal AI'];
    var w = 0, c = 0, del = false;
    (function tick() {
      var s = words[w];
      c += del ? -1 : 1;
      tEl.textContent = s.slice(0, c);
      var d = del ? 35 : 75;
      if (!del && c === s.length) { del = true; d = 1400; }
      else if (del && c === 0) { del = false; w = (w + 1) % words.length; d = 300; }
      setTimeout(tick, d);
    })();
  }

  /* Card spotlight & 3D tilt */
  document.querySelectorAll('.card').forEach(function (c) {
    c.addEventListener('pointermove', function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });
  var tiltCards = document.querySelectorAll('.skills .card,#education .card,.grid.small .proj-card');
  tiltCards.forEach(function (c) { c.classList.add('tilt-card'); });
  if (canHover && !rm) {
    tiltCards.forEach(function (c) {
      c.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        if (c.classList.contains('reveal') && c.dataset.tiltReady !== '1') return;
        var r = c.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var nx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
        var ny = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
        c.classList.add('tilting');
        c.style.setProperty('--rx', (-ny * 16).toFixed(2) + 'deg');
        c.style.setProperty('--ry', (nx * 16).toFixed(2) + 'deg');
      });
      c.addEventListener('pointerleave', function () {
        c.classList.remove('tilting');
        c.style.setProperty('--rx', '0deg');
        c.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* Counters & reveal on scroll */
  if ('IntersectionObserver' in window && !rm) {
    var cs = document.querySelectorAll('[data-count]');
    cs.forEach(function (el) {
      el.textContent = (el.dataset.pre || '') + (0).toFixed(+(el.dataset.dec || 0)) + (el.dataset.suf || '');
    });
    var co = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, to = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0), t0 = performance.now();
        co.unobserve(el);
        (function step(t) {
          var p = Math.min((t - t0) / 1400, 1), k = 1 - Math.pow(1 - p, 3);
          el.textContent = (el.dataset.pre || '') + (to * k).toFixed(dec) + (el.dataset.suf || '');
          if (p < 1) requestAnimationFrame(step);
        })(t0);
      });
    }, { threshold: .6 });
    cs.forEach(function (el) { co.observe(el); });

    root.classList.add('js');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        el.classList.add('in');
        io.unobserve(el);
        var dMs = Math.round((parseFloat(el.style.getPropertyValue('--d')) || 0) * 1000);
        setTimeout(function () { el.dataset.tiltReady = '1'; }, dMs + 720);
        setTimeout(function () { el.style.setProperty('--d', '0s'); }, 1600);
      });
    }, { threshold: .12 });
    document.querySelectorAll('.eyebrow,.about-centered,.stat-strip,.orbit,section h2,.sub,.card,.contact-banner,h3.more').forEach(function (el) {
      el.classList.add('reveal');
      var i = [].indexOf.call(el.parentNode.children, el);
      el.style.setProperty('--d', (Math.min(i, 6) * .08) + 's');
      io.observe(el);
    });
  } else {
    document.querySelectorAll('.tilt-card').forEach(function (c) { c.dataset.tiltReady = '1'; });
  }
})();
