import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/jost/400.css';
import '@fontsource/jost/500.css';
import '@fontsource/jost/600.css';
import './style.css';

import { PRODUCTS, formatPrice } from './data.js';
import { createExperience, createProductViewer } from './scene.js';

const N = PRODUCTS.length;
const LOADER_MIN_MS = 650;

const ARROW_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h9M8.5 3.5 13 8l-4.5 4.5"/></svg>';
const CLOSE_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m3.5 3.5 9 9M12.5 3.5l-9 9"/></svg>';
const SPIN_SVG =
  '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.8-4.05"/><path d="M13.7 2.2v3.2h-3.2"/></svg>';

const loader = document.getElementById('loader');
const header = document.getElementById('site-header');
const headerCta = document.getElementById('header-cta');
const stageLayer = document.getElementById('stage-layer');
const canvas = document.getElementById('scene');
const fallbackStage = document.getElementById('fallback-stage');
const copyLayer = document.getElementById('copy-layer');
const dotsEl = document.getElementById('dots');
const panelsEl = document.getElementById('panels');
const gridEl = document.getElementById('product-grid');
const collectionEl = document.getElementById('collection');
const modalRoot = document.getElementById('modal-root');
const counterCurrent = document.getElementById('counter-current');
const counterBar = document.getElementById('counter-bar');
const footerYear = document.getElementById('footer-year');

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let scene = null;
let thumbs = PRODUCTS.map((product) => fallbackThumb(product));
let activeIndex = -1;
let vh = window.innerHeight;
let lastWidth = window.innerWidth;
let resizeRaf = 0;
let headerCtaMode = 'collection';
let sceneRunning = true;
let isModalOpen = false;
let modalLockY = 0;
let lastFocused = null;
let cardsObserver = null;
let modalViewer = null;

// ---------- markup builders ----------

function slideTemplate(product, index) {
  const active = index === 0;
  const tags = product.tags.map((tag) => `<li>${tag}</li>`).join('');
  return `
    <article class="slide${active ? ' is-active' : ''}" data-index="${index}" aria-labelledby="slide-title-${index}" ${active ? '' : 'inert'} aria-hidden="${active ? 'false' : 'true'}">
      <p class="eyebrow rv" style="--i:0">
        <span class="eyebrow-num">${product.step}</span>
        <span class="eyebrow-line" aria-hidden="true"></span>
        <span>${product.category}</span>
      </p>
      <h2 class="slide-title rv" id="slide-title-${index}" style="--i:1">${product.titleTop} <em>${product.titleEm}</em></h2>
      <p class="slide-desc rv" style="--i:2">${product.short}</p>
      <ul class="tag-row rv" style="--i:3" aria-label="Highlights">${tags}</ul>
      <div class="price-row rv" style="--i:4">
        <span class="price">${formatPrice(product.price)}</span>
        <span class="price-meta">${product.size} &middot; ${product.tags[0]}</span>
      </div>
      <div class="slide-actions rv" style="--i:5">
        <button class="btn btn-primary" type="button" data-open-product="${index}">
          <span>Explore the product</span>
          <span class="btn-arrow" aria-hidden="true">${ARROW_SVG}</span>
        </button>
        <span class="tap-hint">or tap the bottle</span>
      </div>
    </article>`;
}

function cardTemplate(product, index) {
  return `
    <article class="card-wrap" style="--k:${index}; --card-tint:${product.theme.tint}; --card-soft:${product.theme.soft}; --card-deep:${product.theme.deep}; --card-label:${product.theme.label};">
      <button class="card" type="button" data-open-product="${index}" aria-label="View details for ${product.name}, ${formatPrice(product.price)}">
        <span class="card-visual">
          <span class="card-badge">${product.badge}</span>
          <span class="card-num">${product.step}</span>
          <img class="card-img" data-product-img="${index}" alt="" draggable="false" />
        </span>
        <span class="card-body">
          <span class="card-cat">${product.category}</span>
          <span class="card-name">${product.name}</span>
          <span class="card-bottom">
            <span class="card-price-wrap">
              <span class="card-price">${formatPrice(product.price)}</span>
              <span class="card-size">${product.size}</span>
            </span>
            <span class="card-cta">
              <span class="card-cta-label">View details</span>
              <i aria-hidden="true">${ARROW_SVG}</i>
            </span>
          </span>
        </span>
      </button>
    </article>`;
}

function fallbackThumb(product) {
  const { theme, label } = product;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 640">
    <defs>
      <linearGradient id="b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="${theme.accent}"/>
        <stop offset="1" stop-color="${theme.deep}"/>
      </linearGradient>
    </defs>
    <ellipse cx="300" cy="566" rx="196" ry="36" fill="${theme.tint}" stroke="${theme.soft}" stroke-width="2"/>
    <ellipse cx="300" cy="558" rx="146" ry="22" fill="#2a1e12" opacity=".16"/>
    <rect x="205" y="150" width="190" height="388" rx="52" fill="url(#b)"/>
    <rect x="258" y="98" width="84" height="72" rx="16" fill="${theme.deep}"/>
    <rect x="220" y="268" width="160" height="182" rx="10" fill="${theme.label}"/>
    <g fill="none" stroke="${theme.labelInk}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M300 287 C306 298 318 308 318 320 C318 330 310 337 300 337 C290 337 282 330 282 320 C282 308 294 298 300 287Z"/>
      <path d="M296 332 C304 327 309 319 306 310"/>
    </g>
    <path d="M295 351 C290 341 279 335 266 336 C267 347 278 355 295 351Z" fill="${theme.leaf}"/>
    <path d="M305 351 C310 341 321 335 334 336 C333 347 322 355 305 351Z" fill="${theme.leaf}"/>
    <text x="300" y="392" text-anchor="middle" font-family="Jost, Arial, sans-serif" font-size="28" font-weight="500" letter-spacing="3" fill="${theme.labelInk}">AFFORD</text>
    <text x="300" y="414" text-anchor="middle" font-family="Cormorant Garamond, Georgia, serif" font-size="24" font-weight="600" fill="${theme.labelInk}">${label.title[0]} ${label.title[1]}</text>
    <text x="300" y="435" text-anchor="middle" font-family="Jost, Arial, sans-serif" font-size="10" letter-spacing="2" fill="${theme.labelInk}">${label.size}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// ---------- boot-time DOM ----------

copyLayer.innerHTML = PRODUCTS.map(slideTemplate).join('');
dotsEl.innerHTML = PRODUCTS.map(
  (product, index) =>
    `<button class="dot${index === 0 ? ' is-active' : ''}" type="button" data-goto="${index}" aria-label="Go to ${product.name}"${index === 0 ? ' aria-current="true"' : ''}><span></span></button>`
).join('');
gridEl.innerHTML = PRODUCTS.map(cardTemplate).join('');
panelsEl.innerHTML = PRODUCTS.map((_, index) => `<div class="panel" id="panel-${index}"></div>`).join('');
if (footerYear) footerYear.textContent = String(new Date().getFullYear());

const slides = Array.from(copyLayer.querySelectorAll('.slide'));
const dots = Array.from(dotsEl.querySelectorAll('.dot'));

// ---------- helpers ----------

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function setThumbnails(list) {
  thumbs = list;
  document.querySelectorAll('[data-product-img]').forEach((img) => {
    const index = Number(img.dataset.productImg);
    img.onload = () => img.classList.add('is-loaded');
    img.onerror = () => img.classList.add('is-loaded');
    img.src = list[index];
    if (img.complete && img.naturalWidth > 0) img.classList.add('is-loaded');
  });
  if (fallbackStage && activeIndex >= 0) fallbackStage.src = list[activeIndex];
}

function setActive(index, force = false) {
  if (!force && index === activeIndex) return;
  activeIndex = index;
  const product = PRODUCTS[index];
  const theme = product.theme;

  slides.forEach((slide, i) => {
    const active = i === index;
    slide.classList.toggle('is-active', active);
    if (active) {
      slide.removeAttribute('inert');
      slide.setAttribute('aria-hidden', 'false');
    } else {
      slide.setAttribute('inert', '');
      slide.setAttribute('aria-hidden', 'true');
    }
  });

  dots.forEach((dot, i) => {
    const active = i === index;
    dot.classList.toggle('is-active', active);
    if (active) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
  });

  const root = document.documentElement.style;
  root.setProperty('--accent', theme.accent);
  root.setProperty('--accent-deep', theme.deep);
  root.setProperty('--tint', theme.tint);
  root.setProperty('--soft', theme.soft);
  root.setProperty('--orb-a', theme.orbA);
  root.setProperty('--orb-b', theme.orbB);

  if (counterCurrent) counterCurrent.textContent = product.step;
  if (fallbackStage) fallbackStage.src = thumbs[index] || fallbackThumb(product);
  if (scene) scene.setActive(index);
}

function renderHeaderCta() {
  headerCta.dataset.mode = headerCtaMode;
  const label = headerCta.querySelector('.cta-label');
  if (label) label.textContent = headerCtaMode === 'collection' ? 'Shop all' : 'Back to top';
  headerCta.setAttribute('aria-label', headerCtaMode === 'collection' ? 'Shop all products' : 'Back to top');
}

// ---------- scroll → stage ----------

function updateScroll() {
  if (isModalOpen) return;
  const y = window.scrollY;
  const stageEnd = N * vh;
  const raw = y / vh;
  const progress = clamp(raw, 0, N - 1);
  const nextIndex = clamp(Math.round(progress), 0, N - 1);

  if (scene) scene.setProgress(progress);
  if (nextIndex !== activeIndex) setActive(nextIndex);

  if (counterBar) counterBar.style.width = `${((progress + 1) / N) * 100}%`;

  const stageDone = y >= stageEnd - 1.5;
  stageLayer.classList.toggle('is-done', stageDone);
  if (scene) {
    if (stageDone && sceneRunning) {
      scene.setRunning(false);
      sceneRunning = false;
    } else if (!stageDone && !sceneRunning) {
      scene.setRunning(true);
      sceneRunning = true;
    }
  }

  header.classList.toggle('is-scrolled', y > 20);
  const inCollection = y > stageEnd - vh * 0.38;
  const nextMode = inCollection ? 'top' : 'collection';
  if (nextMode !== headerCtaMode) {
    headerCtaMode = nextMode;
    renderHeaderCta();
  }
}

function updateVh() {
  vh = window.innerHeight;
  document.documentElement.style.setProperty('--vh', `${vh * 0.01}px`);
}

function handleResize(force = false) {
  const newWidth = window.innerWidth;
  const newHeight = window.innerHeight;
  const widthChanged = newWidth !== lastWidth;
  const anchorIndex = activeIndex < 0 ? 0 : activeIndex;
  lastWidth = newWidth;
  updateVh();

  if (scene) scene.resize();

  if ((widthChanged || force) && !isModalOpen && force === false) {
    const previousBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, anchorIndex * vh);
    document.documentElement.style.scrollBehavior = previousBehavior;
  }
  updateScroll();
}

window.addEventListener(
  'resize',
  () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => handleResize());
  },
  { passive: true }
);

window.addEventListener('scroll', updateScroll, { passive: true });

// ---------- navigation ----------

function scrollToPanel(index) {
  window.scrollTo({ top: clamp(index, 0, N - 1) * vh, behavior: reducedMotion ? 'auto' : 'smooth' });
}

function scrollToCollection() {
  window.scrollTo({ top: collectionEl.offsetTop, behavior: reducedMotion ? 'auto' : 'smooth' });
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
}

headerCta.addEventListener('click', () => {
  if (headerCtaMode === 'collection') scrollToCollection();
  else scrollToTop();
});

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  if (isModalOpen) {
    if (target.closest('[data-close-modal]')) closeModal();
    return;
  }

  const openButton = target.closest('[data-open-product]');
  if (openButton) {
    openModal(Number(openButton.dataset.openProduct));
    return;
  }

  const dotButton = target.closest('[data-goto]');
  if (dotButton) {
    scrollToPanel(Number(dotButton.dataset.goto));
    return;
  }

  const scrollButton = target.closest('[data-scroll]');
  if (scrollButton) {
    event.preventDefault();
    const action = scrollButton.dataset.scroll;
    if (action === 'top') scrollToTop();
    else if (action === 'collection') scrollToCollection();
    else if (action === 'discover') scrollToPanel(0);
  }
});

modalRoot.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (target && target.closest('[data-close-modal]')) closeModal();
});

window.addEventListener(
  'pointermove',
  (event) => {
    if (event.pointerType !== 'mouse' || isModalOpen || !scene) return;
    scene.setPointer((event.clientX / window.innerWidth - 0.5) * 2, (event.clientY / window.innerHeight - 0.5) * 2);
  },
  { passive: true }
);

document.documentElement.addEventListener('mouseleave', () => {
  if (scene) scene.setPointer(0, 0);
});

// ---------- product details modal ----------

function openModal(index) {
  if (isModalOpen) return;
  const product = PRODUCTS[index];
  if (!product) return;
  const theme = product.theme;
  lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalLockY = window.scrollY;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-modal></div>
    <div class="modal-shell">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" aria-describedby="modal-desc" style="--tint:${theme.tint}; --soft:${theme.soft}; --accent:${theme.accent}; --accent-deep:${theme.deep};">
        <div class="modal-visual">
          <span class="modal-badge">${product.badge}</span>
          <span class="modal-step">${product.step} / 06</span>
          <canvas class="modal-canvas" data-modal-canvas aria-hidden="true"></canvas>
          <img class="modal-img" src="${thumbs[index] || fallbackThumb(product)}" alt="${product.name} by AFFORD Skincare" draggable="false" />
          <span class="modal-spin-hint" aria-hidden="true">${SPIN_SVG}Drag to spin</span>
        </div>
        <div class="modal-info">
          <button class="modal-close" type="button" data-close-modal aria-label="Close product details">${CLOSE_SVG}</button>
          <p class="modal-cat">${product.category}</p>
          <h2 class="modal-title" id="modal-title">${product.titleTop} <em>${product.titleEm}</em></h2>
          <div class="modal-price-row">
            <span class="modal-price">${formatPrice(product.price)}</span>
            <span class="modal-size-pill">${product.size}</span>
          </div>
          <p class="modal-desc" id="modal-desc">${product.description}</p>

          <div class="modal-section">
            <h3>Why you'll love it</h3>
            <ul class="modal-benefits">
              ${product.benefits.map((benefit) => `<li>${benefit}</li>`).join('')}
            </ul>
          </div>

          <div class="modal-section">
            <h3>Key ingredients</h3>
            <div class="modal-chips">
              ${product.ingredients.map((ingredient) => `<span class="chip">${ingredient}</span>`).join('')}
            </div>
          </div>

          <div class="modal-section">
            <h3>How to use</h3>
            <p class="modal-usage">${product.usage}</p>
          </div>

          <div class="modal-foot">
            <span>Every AFFORD formula is BDT 599 or less.</span>
            <button class="btn btn-primary" type="button" data-close-modal><span>Close</span></button>
          </div>
        </div>
      </div>
    </div>`;

  isModalOpen = true;
  modalRoot.classList.add('is-open');
  modalRoot.setAttribute('aria-hidden', 'false');
  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
  document.body.style.top = `-${modalLockY}px`;
  canvas.classList.remove('is-hovering');

  // The clicked product pops out as a live 3D model. If that cannot start,
  // the packshot image inside the modal stays visible as a fallback.
  modalViewer = null;
  const modalCanvas = modalRoot.querySelector('[data-modal-canvas]');
  const modalVisual = modalRoot.querySelector('.modal-visual');
  if (modalCanvas && modalVisual && !document.body.classList.contains('no-webgl')) {
    try {
      modalViewer = createProductViewer({ canvas: modalCanvas, products: PRODUCTS, index, reducedMotion });
      modalVisual.classList.add('has-3d');
    } catch (error) {
      console.warn('The 3D preview could not start. Showing the packshot image instead.', error);
      modalViewer = null;
    }
  }

  requestAnimationFrame(() => {
    const closeButton = modalRoot.querySelector('.modal-close');
    if (closeButton) closeButton.focus({ preventScroll: true });
  });
}

function closeModal() {
  if (!isModalOpen) return;
  if (modalViewer) {
    modalViewer.destroy();
    modalViewer = null;
  }
  modalRoot.classList.remove('is-open');
  modalRoot.setAttribute('aria-hidden', 'true');
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
  document.body.style.top = '';
  document.documentElement.classList.remove('modal-open');

  const previousBehavior = document.documentElement.style.scrollBehavior;
  document.documentElement.style.scrollBehavior = 'auto';
  window.scrollTo(0, modalLockY);
  document.documentElement.style.scrollBehavior = previousBehavior;

  isModalOpen = false;
  updateScroll();

  if (lastFocused && document.contains(lastFocused) && !lastFocused.closest('[inert]')) {
    lastFocused.focus({ preventScroll: true });
  }
  lastFocused = null;
}

document.addEventListener('keydown', (event) => {
  if (!isModalOpen) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    closeModal();
    return;
  }

  if (event.key === 'Tab') {
    const modal = modalRoot.querySelector('.modal');
    if (!modal) return;
    const focusable = Array.from(
      modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && (active === first || !modal.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !modal.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }
});

// ---------- card reveal ----------

function observeCards() {
  const cards = Array.from(document.querySelectorAll('.card-wrap'));
  if (!('IntersectionObserver' in window) || reducedMotion) {
    cards.forEach((card) => card.classList.add('in-view'));
    return;
  }
  cardsObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          cardsObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );
  cards.forEach((card) => cardsObserver.observe(card));
}

// ---------- fonts, scene, start ----------

async function waitForFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const sample = 'AFFORD Skincare 0123456789';
  try {
    await Promise.all([
      document.fonts.load('600 64px "Cormorant Garamond"', sample),
      document.fonts.load('500 italic 64px "Cormorant Garamond"', sample),
      document.fonts.load('500 32px "Jost"', sample),
      document.fonts.load('600 32px "Jost"', sample),
      document.fonts.load('400 16px "Manrope"', sample),
      document.fonts.load('600 16px "Manrope"', sample),
    ]);
    await document.fonts.ready;
  } catch (error) {
    // Custom fonts are a nice-to-have; system fallbacks still work.
    console.warn('Font loading check failed.', error);
  }
}

async function boot() {
  const startedAt = performance.now();
  updateVh();
  renderHeaderCta();
  setActive(0, true);
  observeCards();

  // Safety net so the loader can never trap the page.
  const guard = window.setTimeout(() => {
    loader.classList.add('is-hidden');
    document.body.classList.add('is-ready');
  }, 6000);

  await waitForFonts();

  try {
    scene = createExperience({
      canvas,
      products: PRODUCTS,
      reducedMotion,
      onProductClick: openModal,
    });
    const generated = scene.makeThumbnails();
    setThumbnails(generated);
  } catch (error) {
    console.error('The 3D scene could not start. Showing the illustrated fallback instead.', error);
    document.body.classList.add('no-webgl');
    scene = null;
    setThumbnails(PRODUCTS.map((product) => fallbackThumb(product)));
  }

  updateVh();
  if (scene) scene.resize();
  updateScroll();

  const wait = Math.max(0, LOADER_MIN_MS - (performance.now() - startedAt));
  window.setTimeout(() => {
    window.clearTimeout(guard);
    updateVh();
    if (scene) scene.resize();
    updateScroll();
    loader.classList.add('is-hidden');
    document.body.classList.add('is-ready');
  }, wait);
}

boot();
