import { Stage, renderSnapshots } from './bottle.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = n => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};

let PRODUCTS = [], GIFTS = [], CONFIG = {}, SNAPS = {};
const byId = id => PRODUCTS.find(p => p.id === id);
const giftById = id => GIFTS.find(g => g.id === id);

/* ---------- Cart ---------- */
const cart = {
  items: store.get('bleu_cart', []),
  save() { store.set('bleu_cart', this.items); renderCart(); },
  key: (id, size) => `${id}:${size}`,
  add(id, size, qty = 1) {
    const it = this.items.find(i => i.id === id && i.size === size);
    if (it) it.qty = Math.min(20, it.qty + qty); else this.items.push({ id, size, qty });
    this.save();
    bumpCount();
  },
  setQty(idx, qty) {
    if (qty <= 0) this.items.splice(idx, 1); else this.items[idx].qty = Math.min(20, qty);
    this.save();
  },
  clear() { this.items = []; this.save(); },
  lines() {
    return this.items.map(i => {
      const p = byId(i.id), g = giftById(i.id);
      if (p) return { ...i, name: p.name, unit: i.size === '50' ? p.price50 : p.price100, label: `${i.size}ml · ${p.family}`, img: SNAPS[p.id] };
      if (g) return { ...i, name: g.name, unit: g.price, label: g.description, img: null };
      return null;
    }).filter(Boolean);
  },
  totals() {
    const sub = this.lines().reduce((s, l) => s + l.unit * l.qty, 0);
    const ship = sub === 0 || sub >= CONFIG.freeDeliveryOver ? 0 : CONFIG.deliveryFee;
    return { sub, ship, total: sub + ship };
  }
};

function bumpCount() {
  const c = $('#cartCount');
  c.classList.add('bump');
  setTimeout(() => c.classList.remove('bump'), 250);
}

function renderCart() {
  const lines = cart.lines();
  const { sub, ship, total } = cart.totals();
  $('#cartCount').textContent = lines.reduce((s, l) => s + l.qty, 0);
  $('#cartItems').innerHTML = lines.length ? lines.map((l, i) => `
    <div class="line">
      ${l.img ? `<img src="${l.img}" alt="">` : '<div class="thumb"></div>'}
      <div>
        <h4>${esc(l.name)}</h4>
        <div class="meta">${esc(l.label)}</div>
        <div class="qty" data-idx="${i}"><button data-d="-1" aria-label="Decrease">−</button><span>${l.qty}</span><button data-d="1" aria-label="Increase">+</button></div>
      </div>
      <div style="display:grid;gap:10px;justify-items:end">
        <span class="lp">${fmt(l.unit * l.qty)}</span>
        <button class="rm" data-rm="${i}">Remove</button>
      </div>
    </div>`).join('') : `<div class="cart-empty"><p>Your bag is empty.</p><a href="#collection" class="btn btn-ghost" data-close>Explore the collection</a></div>`;
  $('#cartSubtotal').textContent = fmt(sub);
  $('#cartShip').textContent = ship ? fmt(ship) : (sub ? 'Free' : '—');
  $('#cartTotal').textContent = fmt(total);
  const left = CONFIG.freeDeliveryOver - sub;
  $('#shipMsg').innerHTML = sub === 0 ? `Free delivery on orders above <b>${fmt(CONFIG.freeDeliveryOver)}</b>`
    : left > 0 ? `Add <b>${fmt(left)}</b> more for free delivery` : '🎉 You’ve unlocked <b>free delivery</b>';
  $('#shipFill').style.width = Math.min(100, (sub / CONFIG.freeDeliveryOver) * 100) + '%';
  $('#checkoutBtn').disabled = !lines.length;
  $('#waOrderBtn').disabled = !lines.length;
}

$('#cartItems').addEventListener('click', e => {
  const d = e.target.closest('[data-d]'), rm = e.target.closest('[data-rm]');
  if (d) { const idx = +d.parentElement.dataset.idx; cart.setQty(idx, cart.items[idx].qty + +d.dataset.d); }
  if (rm) cart.setQty(+rm.dataset.rm, 0);
});

/* ---------- Overlays ---------- */
let openPanel = null;
function open(el) {
  if (openPanel && openPanel !== el) close(openPanel, true);
  openPanel = el;
  el.classList.add(el.classList.contains('drawer') ? 'open' : 'open');
  el.setAttribute('aria-hidden', 'false');
  $('#overlay').classList.add('show');
  document.body.classList.add('lock');
  setTimeout(() => (el.querySelector('input, button:not([data-close])') || el).focus({ preventScroll: true }), 300);
}
function close(el = openPanel, swapping = false) {
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (!swapping) { $('#overlay').classList.remove('show'); document.body.classList.remove('lock'); openPanel = null; }
}
$('#overlay').addEventListener('click', () => close());
$$('[data-close]').forEach(b => b.addEventListener('click', () => close()));
document.addEventListener('click', e => { if (e.target.closest('.cart-empty [data-close]')) close(); });
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) close(); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
$('#cartBtn').addEventListener('click', () => open($('#cart')));

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- Nav ---------- */
const nav = $('#nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 30), { passive: true });
$('#menuBtn').addEventListener('click', () => $('#navLinks').classList.toggle('open'));
$$('#navLinks a').forEach(a => a.addEventListener('click', () => $('#navLinks').classList.remove('open')));

/* ---------- Product grid ---------- */
function renderGrid() {
  $('#productGrid').innerHTML = PRODUCTS.map(p => `
    <article class="card reveal" data-cat="${p.category}" data-id="${p.id}">
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      <div class="card-media" data-quick="${p.id}" role="button" tabindex="0" aria-label="Quick view ${esc(p.name)}">
        <div class="ph"></div>
        <span class="card-3d">360° VIEW</span>
      </div>
      <div class="card-body">
        <div class="card-family">${esc(p.family)}</div>
        <h3 class="card-name">${esc(p.name)}</h3>
        <p class="card-tag">${esc(p.tagline)}</p>
        <div class="card-foot">
          <span class="price"><small>from</small>${fmt(p.price50)}</span>
          <button class="add-btn" data-add="${p.id}">Add to Bag</button>
        </div>
      </div>
    </article>`).join('');
}

function fillSnapshots() {
  $$('.card').forEach(card => {
    const src = SNAPS[card.dataset.id];
    if (!src) return;
    const media = card.querySelector('.card-media');
    media.querySelector('.ph')?.remove();
    const img = new Image();
    img.src = src; img.alt = byId(card.dataset.id).name + ' perfume bottle'; img.loading = 'lazy';
    media.prepend(img);
  });
  renderCart();
}

$('#productGrid').addEventListener('click', e => {
  const add = e.target.closest('[data-add]'), q = e.target.closest('[data-quick]');
  if (add) { cart.add(add.dataset.add, '50'); toast(`${byId(add.dataset.add).name} (50ml) added to bag`); }
  else if (q) quickView(q.dataset.quick);
});
$('#productGrid').addEventListener('keydown', e => {
  const q = e.target.closest('[data-quick]');
  if (q && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); quickView(q.dataset.quick); }
});

// subtle 3D tilt on cards (pointer devices only)
if (matchMedia('(hover: hover)').matches) {
  $('#productGrid').addEventListener('pointermove', e => {
    const card = e.target.closest('.card'); if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    card.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-4px)`;
  });
  $('#productGrid').addEventListener('pointerout', e => {
    const card = e.target.closest('.card');
    if (card && !card.contains(e.relatedTarget)) card.style.transform = '';
  });
}

function applyFilter(f) {
  $$('#filters .chip').forEach(c => c.classList.toggle('active', c.dataset.filter === f));
  $$('.card').forEach(c => c.classList.toggle('hide', f !== 'all' && c.dataset.cat !== f));
}
$('#filters').addEventListener('click', e => { const c = e.target.closest('[data-filter]'); if (c) applyFilter(c.dataset.filter); });
$$('[data-goto]').forEach(a => a.addEventListener('click', () => applyFilter(a.dataset.goto)));

/* ---------- Notes / meters ---------- */
const notesHTML = p => ['top', 'heart', 'base'].map(t =>
  `<div class="tier"><b>${t}</b><span>${p.notes[t].map(esc).join(' · ')}</span></div>`).join('');

/* ---------- Hero ---------- */
const HERO_IDS = ['bleu-royale', 'oud-e-lahore', 'mughal-rose', 'saffron-sultan'];
let hero, heroIdx = 0, heroTimer;
function initHero() {
  hero = new Stage($('#heroCanvas'), {
    background: ['#0b1534', '#060a18'],
    particles: true,
    cameraZ: 9.6,
    liftY: 0.3,
    offsetX: (w, h, z) => (w > 860 ? Math.tan(Math.PI / 12) * z * (w / h) * 0.42 : 0)
  });
  const sw = $('#heroSwitch');
  sw.innerHTML = HERO_IDS.map((id, i) => {
    const p = byId(id);
    return `<button role="tab" aria-label="${esc(p.name)}" class="${i ? '' : 'active'}" data-i="${i}"><span style="background:${p.bottle.liquid}"></span></button>`;
  }).join('');
  sw.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { setHero(+b.dataset.i); restartHeroTimer(); } });
  $('#heroQuick').addEventListener('click', () => quickView(HERO_IDS[heroIdx]));
  setHero(0);
  restartHeroTimer();
}
function setHero(i) {
  heroIdx = i;
  const p = byId(HERO_IDS[i]);
  hero.setProduct(p);
  $$('#heroSwitch button').forEach((b, j) => { b.classList.toggle('active', i === j); b.setAttribute('aria-selected', i === j); });
  const lead = $('#heroTagline');
  lead.style.opacity = 0;
  setTimeout(() => { lead.textContent = p.tagline; $('#heroName').textContent = p.name; $('#heroUrdu').textContent = p.urdu; lead.style.opacity = 1; }, 200);
}
function restartHeroTimer() {
  clearInterval(heroTimer);
  heroTimer = setInterval(() => setHero((heroIdx + 1) % HERO_IDS.length), 7000);
}

/* ---------- Scent lab ---------- */
let lab, labId;
function initLab() {
  lab = new Stage($('#labCanvas'), { background: ['#121f55', '#070c1d'], cameraZ: 7.6 });
  $('#labPicker').innerHTML = PRODUCTS.map(p =>
    `<button data-id="${p.id}"><i style="background:${p.bottle.liquid}"></i>${esc(p.name)}</button>`).join('');
  $('#labPicker').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) setLab(b.dataset.id); });
  $('#labAdd').addEventListener('click', () => { cart.add(labId, '100'); toast(`${byId(labId).name} (100ml) added to bag`); });
  setLab(PRODUCTS[0].id);
}
function setLab(id) {
  labId = id;
  const p = byId(id);
  lab.setProduct(p);
  $('#labName').textContent = p.name;
  $('#labFamily').textContent = p.family;
  $('#labDesc').textContent = p.description;
  $('#labNotes').innerHTML = notesHTML(p);
  $('#labMeters').innerHTML = [['Longevity', p.longevity, `${p.longevity}h+`], ['Projection', p.sillage, `${p.sillage}/10`]].map(([k, v, t]) =>
    `<div class="meter"><p><span>${k}</span><span>${t}</span></p><div class="bar"><span style="width:${(v / 12) * 100}%"></span></div></div>`).join('');
  $('#labPrice').innerHTML = `${fmt(p.price100)} <small class="muted" style="font:400 12px var(--sans)">/ 100ml</small>`;
  $$('#labPicker button').forEach(b => b.classList.toggle('active', b.dataset.id === id));
}

/* ---------- Quick view ---------- */
let qv, qvState = { id: null, size: '100', qty: 1 };
function quickView(id) {
  const p = byId(id);
  qvState = { id, size: '100', qty: 1 };
  $('#qvFamily').textContent = p.family;
  $('#qvName').textContent = p.name;
  $('#qvUrdu').textContent = p.urdu;
  $('#qvDesc').textContent = p.description;
  $('#qvNotes').innerHTML = notesHTML(p);
  $('#qvSizes').innerHTML = [['50', p.price50], ['100', p.price100]].map(([s, pr]) =>
    `<button data-size="${s}" class="${s === '100' ? 'active' : ''}"><b>${s}ml</b><span>${fmt(pr)}</span></button>`).join('');
  $('#qvQty span').textContent = 1;
  open($('#quick'));
  requestAnimationFrame(() => {
    if (!qv) qv = new Stage($('#qvCanvas'), { background: ['#13215c', '#080d20'], cameraZ: 7.4 });
    qv.resize();
    qv.setProduct(p);
  });
}
$('#qvSizes').addEventListener('click', e => {
  const b = e.target.closest('[data-size]'); if (!b) return;
  qvState.size = b.dataset.size;
  $$('#qvSizes button').forEach(x => x.classList.toggle('active', x === b));
});
$('#qvQty').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  qvState.qty = Math.max(1, Math.min(20, qvState.qty + +b.dataset.d));
  $('#qvQty span').textContent = qvState.qty;
});
$('#qvAdd').addEventListener('click', () => {
  cart.add(qvState.id, qvState.size, qvState.qty);
  open($('#cart'));
});

/* ---------- Gift ---------- */
$('#giftAdd').addEventListener('click', () => { cart.add('discovery-set', 'set'); toast('Discovery Set added to bag'); });

/* ---------- WhatsApp ---------- */
const waUrl = text => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
function orderText(extra = '') {
  const lines = cart.lines().map(l => `• ${l.name} ${l.size === 'set' ? '' : `(${l.size}ml)`} x${l.qty} = ${fmt(l.unit * l.qty)}`).join('\n');
  const { ship, total } = cart.totals();
  return `Assalam o Alaikum Bleu Scents! I'd like to order:\n${lines}\nDelivery: ${ship ? fmt(ship) : 'Free'}\nTotal: ${fmt(total)}${extra}`;
}
$('#waOrderBtn').addEventListener('click', () => window.open(waUrl(orderText()), '_blank', 'noopener'));
function bindWaLinks() {
  $$('.wa-link').forEach(a => {
    a.href = waUrl('Assalam o Alaikum Bleu Scents! I have a question.');
    a.target = '_blank'; a.rel = 'noopener';
  });
}

/* ---------- Checkout ---------- */
$('#checkoutBtn').addEventListener('click', () => {
  const { sub, ship, total } = cart.totals();
  $('#coSummary').innerHTML = `
    ${cart.lines().map(l => `<div class="row"><span>${esc(l.name)} ${l.size === 'set' ? '' : `· ${l.size}ml`} × ${l.qty}</span><span>${fmt(l.unit * l.qty)}</span></div>`).join('')}
    <div class="row muted"><span>Subtotal</span><span>${fmt(sub)}</span></div>
    <div class="row muted"><span>Delivery</span><span>${ship ? fmt(ship) : 'Free'}</span></div>
    <div class="row total"><span>Total</span><b>${fmt(total)}</b></div>`;
  $('#coFormWrap').hidden = false;
  $('#coDone').hidden = true;
  $('#coMsg').textContent = '';
  const saved = store.get('bleu_customer', {});
  const f = $('#coForm');
  ['name', 'phone', 'email', 'city', 'postal', 'address'].forEach(k => { if (saved[k] && !f[k].value) f[k].value = saved[k]; });
  open($('#checkout'));
});

const PHONE_RE = /^(\+92|0092|92|0)?3\d{9}$/;
$('#coForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries(new FormData(f));
  data.phone = (data.phone || '').replace(/[\s-]/g, '');
  const bad = [];
  if ((data.name || '').trim().length < 3) bad.push('name');
  if (!PHONE_RE.test(data.phone)) bad.push('phone');
  if (!data.city) bad.push('city');
  if ((data.address || '').trim().length < 8) bad.push('address');
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) bad.push('email');
  $$('input, select, textarea', f).forEach(el => el.classList.toggle('invalid', bad.includes(el.name)));
  if (bad.length) { $('#coMsg').textContent = 'Please check the highlighted fields. Phone must be a Pakistani mobile number, e.g. 0300 1234567.'; return; }
  $('#coMsg').textContent = '';

  const btn = $('#coSubmit');
  btn.disabled = true; btn.textContent = 'Placing order…';
  const payload = { customer: data, payment: data.payment, items: cart.items };
  store.set('bleu_customer', { name: data.name, phone: data.phone, email: data.email, city: data.city, postal: data.postal, address: data.address });
  try {
    const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || 'Order failed');
    showDone(out.orderId, data);
  } catch (err) {
    if (err instanceof TypeError || /Order failed|JSON/.test(err.message)) {
      // No backend reachable (e.g. static hosting): fall back to WhatsApp ordering
      const id = 'BS-' + Date.now().toString(36).toUpperCase().slice(-6);
      window.open(waUrl(orderText(`\n\nOrder ref: ${id}\nName: ${data.name}\nPhone: ${data.phone}\nCity: ${data.city}\nAddress: ${data.address}\nPayment: ${data.payment.toUpperCase()}`)), '_blank', 'noopener');
      showDone(id, data, true);
    } else {
      $('#coMsg').textContent = err.message;
    }
  } finally {
    btn.disabled = false; btn.textContent = 'Place Order';
  }
});

function showDone(id, data, viaWa = false) {
  $('#coId').textContent = id;
  $('#coPhone').textContent = data.phone;
  const notes = {
    cod: 'Please keep the exact amount ready. You can open the parcel before paying.',
    jazzcash: `Send the total to JazzCash ${CONFIG.walletNumber} and share the screenshot on WhatsApp with your order number.`,
    easypaisa: `Send the total to EasyPaisa ${CONFIG.walletNumber} and share the screenshot on WhatsApp with your order number.`,
    bank: `Transfer to ${CONFIG.bankDetails} and share the receipt on WhatsApp.`
  };
  $('#coPayNote').textContent = (viaWa ? 'Your order details were sent to us on WhatsApp. ' : '') + notes[data.payment];
  $('#coFormWrap').hidden = true;
  $('#coDone').hidden = false;
  cart.clear();
}

/* ---------- Newsletter ---------- */
$('#newsForm').addEventListener('submit', async e => {
  e.preventDefault();
  const email = e.target.email.value.trim();
  const msg = $('#newsMsg');
  try {
    const r = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.error || 'fail');
  } catch (err) {
    if (!(err instanceof TypeError) && err.message !== 'fail') { msg.textContent = err.message; return; }
  }
  msg.textContent = 'Welcome to the club! Use code BLEU10 on your first order.';
  e.target.reset();
});

/* ---------- Reveal on scroll ---------- */
function initReveal() {
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
  }), { threshold: 0.12 });
  $$('.section-head, .feature, .review, .gift, .lab-inner, .faq details, .card').forEach((el, i) => {
    el.classList.add('reveal');
    el.style.transitionDelay = (el.classList.contains('card') ? (i % 4) * 80 : 0) + 'ms';
    io.observe(el);
  });
}

/* ---------- Boot ---------- */
async function boot() {
  $('#year').textContent = new Date().getFullYear();
  const [p, g, c] = await Promise.all(['data/products.json', 'data/gifts.json', 'data/config.json'].map(u => fetch(u).then(r => r.json())));
  PRODUCTS = p; GIFTS = g; CONFIG = c;
  bindWaLinks();
  renderGrid();
  renderCart();
  initReveal();

  try { await document.fonts.load('600 60px "Cormorant Garamond"'); await document.fonts.load('400 18px Inter'); } catch { /* fonts optional */ }

  try {
    initHero();
    initLab();
    $('#loader').classList.add('done');
    SNAPS = await renderSnapshots(PRODUCTS);
    fillSnapshots();
  } catch (err) {
    console.error('3D unavailable:', err);
    document.documentElement.classList.add('no-webgl');
    $('#loader').classList.add('done');
    $$('.card-media .ph').forEach(ph => ph.remove());
  }
}
boot();
