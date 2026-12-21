/* ============================================
   MAIN.JS — Portfolio João Victor Conde
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initCvDownload();
  initCertificationsCarousel();
  initCertificationDropdowns();
  initContact();
  initBackToTop();

  initPreloader(() => {
    initCanvas();
    initTypewriter();
    initScrollReveal();
  });
});

/* ══════════════════════════════════════════
   PRELOADER
══════════════════════════════════════════ */
function initPreloader(onFinish) {
  const preloader = document.getElementById('preloader');
  const notifyDone = () => {
    if (typeof onFinish === 'function') onFinish();
  };

  if (!preloader) {
    notifyDone();
    return;
  }

  const CARDS_TIMEOUT_MS = 1200;
  const MAX_WAIT_MS = 3200;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN_ANIM_MS = reduceMotion ? 200 : 1200;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const decodeImage = (img) => {
    const safeDecode = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());

    if (img.complete && img.naturalWidth > 0) {
      return safeDecode();
    }

    return new Promise((resolve) => {
      const done = () => safeDecode().then(resolve);
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', resolve, { once: true });
    });
  };

  const cards = Array.from(preloader.querySelectorAll('.preloader__card'));
  const cardsReady = Promise.race([
    Promise.all(cards.map(decodeImage)),
    wait(CARDS_TIMEOUT_MS),
  ]);

  const pageReady = document.readyState === 'complete'
    ? Promise.resolve()
    : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));

  const maxTimeout = wait(MAX_WAIT_MS);

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;

    preloader.classList.add('is-ready');
    preloader.classList.add('hidden');
    notifyDone();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      preloader.classList.add('is-done');
    };

    preloader.addEventListener('transitionend', (e) => {
      if (e.propertyName === 'opacity') cleanup();
    });

    setTimeout(cleanup, reduceMotion ? 50 : 600);
  };

  const startAnimAndWait = cardsReady.then(() => {
    if (finished) return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        preloader.classList.add('is-ready');
      });
    });
    return Promise.all([wait(MIN_ANIM_MS), pageReady]);
  });

  Promise.race([startAnimAndWait, maxTimeout]).then(finish);
}

/* ══════════════════════════════════════════
   NAVIGATION
══════════════════════════════════════════ */
function initNav() {
  const navbar    = document.getElementById('navbar');
  const hamburger = document.getElementById('hamburger');
  const mobileMenu = document.getElementById('mobile-menu');
  const mobileLinks = document.querySelectorAll('.mobile-nav-link');
  const navLinks  = document.querySelectorAll('.nav-link');

  // Glassmorphism on scroll
  window.addEventListener('scroll', () => {
    if (window.scrollY > 40) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
    updateActiveLink();
  }, { passive: true });

  // Hamburger toggle
  if (hamburger && mobileMenu) {
    hamburger.addEventListener('click', () => {
      const isOpen = hamburger.classList.toggle('open');
      mobileMenu.classList.toggle('open', isOpen);
      document.body.style.overflow = isOpen ? 'hidden' : '';
    });

    mobileLinks.forEach(link => {
      link.addEventListener('click', () => {
        hamburger.classList.remove('open');
        mobileMenu.classList.remove('open');
        document.body.style.overflow = '';
      });
    });
  }

  // Active section highlighting
  function updateActiveLink() {
    const sections = document.querySelectorAll('section[id]');
    let current = '';
    sections.forEach(section => {
      const sectionTop = section.offsetTop - 120;
      if (window.scrollY >= sectionTop) current = section.getAttribute('id');
    });
    navLinks.forEach(link => {
      link.classList.toggle('active', link.getAttribute('data-section') === current);
    });
  }

  // Smooth scroll for all anchor links
  document.querySelectorAll('a[href^="#"]').forEach(link => {
    link.addEventListener('click', e => {
      const target = document.querySelector(link.getAttribute('href'));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

/* ══════════════════════════════════════════
   TYPEWRITER EFFECT
══════════════════════════════════════════ */
function initTypewriter() {
  const el = document.getElementById('typewriter');
  if (!el) return;

  const roles = [
    'Full Stack Developer',
    'Gestão de Projetos',
    'Solutions Architect Aspirant',
    'React & TypeScript',
    'Node.js & PHP',
  ];

  const roleWrap = el.closest('.hero__role');
  let roleIndex = 0;
  let charIndex = 0;
  let isDeleting = false;
  let isCrimson = false;
  const TYPING_SPEED   = 80;
  const DELETING_SPEED = 40;
  const PAUSE_AFTER    = 1800;

  function type() {
    const current = roles[roleIndex];

    if (!isDeleting) {
      el.textContent = current.slice(0, charIndex + 1);
      charIndex++;
      if (charIndex === current.length) {
        isDeleting = true;
        setTimeout(type, PAUSE_AFTER);
        return;
      }
    } else {
      el.textContent = current.slice(0, charIndex - 1);
      charIndex--;
      if (charIndex === 0) {
        isDeleting = false;
        roleIndex = (roleIndex + 1) % roles.length;
        isCrimson = !isCrimson;
        if (roleWrap) roleWrap.classList.toggle('hero__role--crimson', isCrimson);
      }
    }

    setTimeout(type, isDeleting ? DELETING_SPEED : TYPING_SPEED);
  }

  // Start shortly after preloader begins fading out
  setTimeout(type, 250);
}

/* ══════════════════════════════════════════
   HERO CANVAS — Animated Dot Grid
══════════════════════════════════════════ */
function initCanvas() {
  const canvas = document.getElementById('hero-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width, height, dots;
  const DOT_SPACING = 36;
  const DOT_RADIUS  = 1.2;
  const GLOW_RADIUS = 120;

  let mouse = { x: -9999, y: -9999 };

  function resize() {
    width  = canvas.width  = canvas.offsetWidth;
    height = canvas.height = canvas.offsetHeight;
    buildDots();
    if (reduceMotion) drawFrame();
  }

  function buildDots() {
    dots = [];
    for (let x = DOT_SPACING / 2; x < width; x += DOT_SPACING) {
      for (let y = DOT_SPACING / 2; y < height; y += DOT_SPACING) {
        dots.push({ x, y, baseX: x, baseY: y });
      }
    }
  }

  function drawFrame() {
    ctx.clearRect(0, 0, width, height);

    dots.forEach(dot => {
      const dx   = mouse.x - dot.x;
      const dy   = mouse.y - dot.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const influence = reduceMotion ? 0 : Math.max(0, 1 - dist / GLOW_RADIUS);

      const alpha  = 0.18 + influence * 0.6;
      const radius = DOT_RADIUS + influence * 1.8;

      ctx.beginPath();
      ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(77, 141, 255, ${alpha})`;
      ctx.fill();
    });
  }

  function loop() {
    drawFrame();
    requestAnimationFrame(loop);
  }

  if (!reduceMotion) {
    canvas.addEventListener('mousemove', e => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    });

    canvas.addEventListener('mouseleave', () => {
      mouse.x = -9999;
      mouse.y = -9999;
    });
  }

  window.addEventListener('resize', resize, { passive: true });
  resize();
  if (!reduceMotion) loop();
}

/* ══════════════════════════════════════════
   SCROLL REVEAL (Intersection Observer)
══════════════════════════════════════════ */
function initScrollReveal() {
  const reveals = document.querySelectorAll('.reveal-up, .reveal-left, .reveal-right, .reveal-scale');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  reveals.forEach(el => observer.observe(el));
}

/* ══════════════════════════════════════════
   CV DOWNLOAD (rate limit server-side: 2/24h por IP)
══════════════════════════════════════════ */
function initCvDownload() {
  const link     = document.getElementById('download-cv');
  const feedback = document.getElementById('cv-feedback');
  if (!link) return;

  let isDownloading = false;
  const originalLabel = link.textContent;

  link.addEventListener('click', async (e) => {
    e.preventDefault();
    if (isDownloading) return;

    isDownloading = true;
    link.setAttribute('aria-busy', 'true');
    link.style.pointerEvents = 'none';
    link.textContent = 'Preparando CV...';

    try {
      const res = await fetch('/api/cv', { cache: 'no-store' });

      if (res.status === 429) {
        const data = await res.json().catch(() => null);
        setFeedback(
          feedback,
          data?.message || 'Limite diário de downloads do CV atingido (2 a cada 24h). Tente novamente mais tarde.',
          'warn'
        );
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setFeedback(
          feedback,
          data?.message || 'Não foi possível baixar o CV no momento. Tente novamente.',
          'error'
        );
        return;
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const tempLink = document.createElement('a');
      tempLink.href = objectUrl;
      tempLink.download = 'CV-Joao-Victor-Conde.pdf';
      document.body.appendChild(tempLink);
      tempLink.click();
      tempLink.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      setFeedback(feedback, '✓ Download do CV iniciado!', 'success');
    } catch {
      setFeedback(feedback, '✗ Erro de conexão ao baixar o CV. Tente novamente.', 'error');
    } finally {
      isDownloading = false;
      link.removeAttribute('aria-busy');
      link.style.pointerEvents = '';
      link.textContent = originalLabel;
    }
  });
}

/* ══════════════════════════════════════════
   CONTACT FORM
══════════════════════════════════════════ */
function initContact() {
  const form     = document.getElementById('contact-form');
  const feedback = document.getElementById('form-feedback');
  if (!form) return;

  form.addEventListener('submit', e => {
    e.preventDefault();

    const name    = form.querySelector('#form-name').value.trim();
    const email   = form.querySelector('#form-email').value.trim();
    const message = form.querySelector('#form-message').value.trim();

    if (!name || !email || !message) {
      setFeedback(feedback, '⚠ Preencha todos os campos.', 'warn');
      return;
    }

    const btn = form.querySelector('.form-submit');
    btn.disabled = true;
    btn.textContent = 'Enviando...';

    fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, message }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);

        if (res.status === 429) {
          setFeedback(
            feedback,
            data?.message || 'Limite diário de mensagens atingido (2 a cada 24h). Tente novamente mais tarde.',
            'warn'
          );
          return;
        }

        if (res.ok && data?.success) {
          form.reset();
          setFeedback(feedback, '✓ Mensagem enviada! Retorno em breve.', 'success');
        } else {
          setFeedback(
            feedback,
            data?.message || '✗ Erro ao enviar. Tente novamente.',
            res.status === 400 ? 'warn' : 'error'
          );
        }
      })
      .catch(() => {
        setFeedback(feedback, '✗ Erro de conexão. Tente novamente.', 'error');
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = 'Enviar Mensagem';
      });
  });
}

function setFeedback(el, msg, type) {
  if (!el) return;
  el.textContent = msg;
  const colors = { success: 'var(--accent)', error: 'var(--crimson)', warn: '#f59e0b' };
  el.style.color = colors[type] || 'var(--muted)';
  setTimeout(() => { el.textContent = ''; }, 5000);
}

/* ══════════════════════════════════════════
   BACK TO TOP
══════════════════════════════════════════ */
function initBackToTop() {
  const btn = document.getElementById('back-to-top');
  if (!btn) return;
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

/* ══════════════════════════════════════
   CERTIFICATIONS — Carousel (ativa com mais de 12 itens)
══════════════════════════════════════ */
function initCertificationsCarousel() {
  const grid = document.querySelector('.certifications__grid');
  if (!grid) return;

  const cards = grid.querySelectorAll('.cert-card');
  if (cards.length <= 12) return;

  const carousel = grid.closest('.certifications__carousel');
  const prev = carousel && carousel.querySelector('.certifications__nav--prev');
  const next = carousel && carousel.querySelector('.certifications__nav--next');
  if (!carousel || !prev || !next) return;

  carousel.classList.add('certifications__carousel--active');

  const step = () => {
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    return cards[0].offsetWidth + gap;
  };

  prev.addEventListener('click', () => grid.scrollBy({ left: -step(), behavior: 'smooth' }));
  next.addEventListener('click', () => grid.scrollBy({ left: step(), behavior: 'smooth' }));
}

/* ══════════════════════════════════════
   CERTIFICATIONS — Dropdowns (cursos agrupados)
══════════════════════════════════════ */
function initCertificationDropdowns() {
  const cards = document.querySelectorAll('.cert-card--expandable');
  if (!cards.length) return;

  const toggle = (card) => {
    const isOpen = card.classList.toggle('is-open');
    card.setAttribute('aria-expanded', String(isOpen));
  };

  cards.forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      toggle(card);
    });

    card.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('a')) return;
      e.preventDefault();
      toggle(card);
    });
  });
}
