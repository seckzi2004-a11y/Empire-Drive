// ============================================================
// Configuration : à modifier selon ton activité
// ============================================================

// Numéro WhatsApp au format international, sans + ni espaces
const WHATSAPP_NUMBER = "221704890989";

// Options payantes du formulaire de réservation (en FCFA)
const DRIVER_PER_DAY = 20000; // chauffeur, par jour (24h)
const DELIVERY_FEE = 10000;   // livraison du véhicule, une seule fois

// Flotte de démonstration. Elle s'affiche seulement tant que Firebase n'est pas
// configuré (js/firebase-config.js). Ensuite, les voitures se gèrent depuis admin.html.
const DEFAULT_FLEET = [
  { name: "Ford Fusion",    cat: "Berline",  seats: 5,  trans: "Automatique", fuel: "Essence", price: 25000, image: "images/ford-fusion.png" },
  { name: "Toyota Yaris",   cat: "Citadine", seats: 5,  trans: "Manuelle",    fuel: "Essence", price: 20000, image: "" },
  { name: "Hyundai Accent", cat: "Berline",  seats: 5,  trans: "Automatique", fuel: "Essence", price: 30000, image: "" },
  { name: "Toyota Corolla", cat: "Berline",  seats: 5,  trans: "Automatique", fuel: "Essence", price: 40000, image: "" },
  { name: "Toyota RAV4",    cat: "SUV",      seats: 5,  trans: "Automatique", fuel: "Essence", price: 60000, image: "" },
  { name: "Toyota Prado",   cat: "4x4",      seats: 7,  trans: "Automatique", fuel: "Diesel",  price: 90000, image: "" },
  { name: "Toyota Hiace",   cat: "Minibus",  seats: 14, trans: "Manuelle",    fuel: "Diesel",  price: 85000, image: "" }
];

// ============================================================
// Code du site
// ============================================================

const fmt = (n) => Number(n).toLocaleString("fr-FR") + " FCFA";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let FLEET = DEFAULT_FLEET;

// --- Base de données (Firebase) : voitures et réservations gérées dans admin.html ---
function getDb() {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey || cfg.apiKey.startsWith("VOTRE") || !window.firebase) return null;
  try {
    if (!firebase.apps.length) firebase.initializeApp(cfg);
    return firebase.firestore();
  } catch (err) {
    console.error("Firebase :", err);
    return null;
  }
}
const db = getDb();

async function loadFleet() {
  if (!db) return; // pas configuré : on garde la flotte de démonstration
  try {
    const snap = await db.collection("vehicles").orderBy("createdAt").get();
    FLEET = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.error("Impossible de charger les véhicules :", err);
    FLEET = DEFAULT_FLEET;
  }
}

function saveReservation(r) {
  if (!db) return;
  db.collection("reservations")
    .add({ ...r, status: "nouvelle", createdAt: firebase.firestore.FieldValue.serverTimestamp() })
    .catch((err) => console.error("Réservation non enregistrée :", err));
}

const filtersEl = document.getElementById("filters");
const fleetEl = document.getElementById("fleet");
const carSelect = document.getElementById("car");
const form = document.getElementById("booking-form");
const fleetPrev = document.getElementById("fleet-prev");
const fleetNext = document.getElementById("fleet-next");
const fleetBar = document.getElementById("fleet-bar");
const carPick = document.getElementById("car-pick");
const deliveryFields = document.getElementById("delivery-fields");
const deliveryNote = document.getElementById("delivery-note");
const startInput = document.getElementById("start");
const endInput = document.getElementById("end");
const estimateLabel = document.getElementById("estimate-label");
const estimateTotal = document.getElementById("estimate-total");
const messageEl = document.getElementById("form-message");

let currentCat = "Tous";

// --- Filtres par catégorie ---
function renderFilters() {
  const cats = ["Tous", ...new Set(FLEET.map((c) => c.cat))];
  filtersEl.innerHTML = "";
  cats.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pill";
    btn.textContent = cat;
    btn.setAttribute("aria-pressed", String(cat === currentCat));
    btn.addEventListener("click", () => {
      currentCat = cat;
      renderFilters();
      renderFleet();
      fleetEl.scrollLeft = 0;
      updateCarousel();
    });
    filtersEl.appendChild(btn);
  });
}

// --- Carrousel des véhicules : flèches et barre de progression ---
function updateCarousel() {
  const max = fleetEl.scrollWidth - fleetEl.clientWidth;
  const track = fleetBar.parentElement;
  track.hidden = max <= 2;
  if (max <= 2) { fleetPrev.disabled = fleetNext.disabled = true; return; }
  const width = Math.max((fleetEl.clientWidth / fleetEl.scrollWidth) * 100, 12);
  fleetBar.style.width = width + "%";
  fleetBar.style.left = (fleetEl.scrollLeft / max) * (100 - width) + "%";
  fleetPrev.disabled = fleetEl.scrollLeft <= 2;
  fleetNext.disabled = fleetEl.scrollLeft >= max - 2;
}
function scrollFleet(dir) {
  const card = fleetEl.querySelector(".card");
  const step = card ? card.getBoundingClientRect().width + 16 : fleetEl.clientWidth * 0.8;
  fleetEl.scrollBy({ left: dir * step * (window.innerWidth > 1000 ? 2 : 1), behavior: "smooth" });
}
fleetPrev.addEventListener("click", () => scrollFleet(-1));
fleetNext.addEventListener("click", () => scrollFleet(1));
fleetEl.addEventListener("scroll", updateCarousel, { passive: true });
window.addEventListener("resize", updateCarousel);
fleetEl.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") { e.preventDefault(); scrollFleet(1); }
  if (e.key === "ArrowLeft") { e.preventDefault(); scrollFleet(-1); }
});

// --- Galerie photos (jusqu'à 8 par véhicule) ---
function carImages(car) {
  if (Array.isArray(car.images) && car.images.length) return car.images.filter(Boolean).slice(0, 8);
  return car.image ? [car.image] : [];
}

let lb = null;
function buildLightbox() {
  lb = document.createElement("div");
  lb.className = "lb";
  lb.hidden = true;
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.innerHTML = `
    <button type="button" class="lb-close" aria-label="Fermer la galerie">&times;</button>
    <button type="button" class="lb-nav lb-prev" aria-label="Photo précédente">&#8249;</button>
    <figure class="lb-fig"><img class="lb-img" alt=""><figcaption class="lb-cap"></figcaption></figure>
    <button type="button" class="lb-nav lb-next" aria-label="Photo suivante">&#8250;</button>
    <div class="lb-thumbs"></div>`;
  document.body.appendChild(lb);
}

function openGallery(car, imgs, opener) {
  if (!lb) buildLightbox();
  let i = 0;
  const imgEl = lb.querySelector(".lb-img");
  const cap = lb.querySelector(".lb-cap");
  const thumbs = lb.querySelector(".lb-thumbs");
  const prev = lb.querySelector(".lb-prev");
  const next = lb.querySelector(".lb-next");
  const many = imgs.length > 1;

  function show(n) {
    i = (n + imgs.length) % imgs.length;
    imgEl.src = imgs[i];
    imgEl.alt = `${car.name}, photo ${i + 1} sur ${imgs.length}`;
    cap.textContent = `${car.name} · ${i + 1} / ${imgs.length}`;
    thumbs.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
  }

  thumbs.innerHTML = many
    ? imgs.map((s, k) => `<button type="button" aria-label="Photo ${k + 1}"><img src="${esc(s)}" alt=""></button>`).join("")
    : "";
  thumbs.hidden = !many;
  prev.hidden = next.hidden = !many;

  let x0 = null;
  const handlers = {
    key(e) {
      if (e.key === "Escape") close();
      else if (many && e.key === "ArrowRight") show(i + 1);
      else if (many && e.key === "ArrowLeft") show(i - 1);
    },
    click(e) {
      if (e.target.closest(".lb-close") || e.target === lb) close();
      else if (e.target.closest(".lb-prev")) show(i - 1);
      else if (e.target.closest(".lb-next")) show(i + 1);
      else { const b = e.target.closest(".lb-thumbs button"); if (b) show([...thumbs.children].indexOf(b)); }
    },
    ts(e) { x0 = e.touches[0].clientX; },
    te(e) {
      if (x0 === null || !many) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) show(dx < 0 ? i + 1 : i - 1);
      x0 = null;
    }
  };

  function close() {
    lb.hidden = true;
    document.body.style.overflow = "";
    document.removeEventListener("keydown", handlers.key);
    lb.removeEventListener("click", handlers.click);
    lb.removeEventListener("touchstart", handlers.ts);
    lb.removeEventListener("touchend", handlers.te);
    if (opener) opener.focus();
  }

  document.addEventListener("keydown", handlers.key);
  lb.addEventListener("click", handlers.click);
  lb.addEventListener("touchstart", handlers.ts, { passive: true });
  lb.addEventListener("touchend", handlers.te);
  show(0);
  lb.hidden = false;
  document.body.style.overflow = "hidden";
  lb.querySelector(".lb-close").focus();
}

// --- Cartes des véhicules ---
function renderFleet() {
  fleetEl.innerHTML = "";
  if (!FLEET.length) {
    fleetEl.innerHTML = `<p class="empty">Nos véhicules seront bientôt en ligne. Contactez-nous sur WhatsApp pour connaître les disponibilités.</p>`;
    updateCarousel();
    return;
  }
  FLEET.filter((c) => currentCat === "Tous" || c.cat === currentCat).forEach((car) => {
    const card = document.createElement("article");
    card.className = "card";
    const free = car.available !== false;

    const imgs = carImages(car);
    const photoBlock = imgs.length
      ? `<button type="button" class="card-photo has-photo" aria-label="Voir les photos de ${esc(car.name)}">
           <img class="bg" src="${esc(imgs[0])}" alt="" aria-hidden="true">
           <img class="main" src="${esc(imgs[0])}" alt="${esc(car.name)}">
           ${imgs.length > 1 ? `<span class="photo-count">${imgs.length} photos</span>` : ""}
         </button>`
      : `<div class="card-photo">${carSvg(car.cat)}</div>`;

    card.innerHTML = `
      ${photoBlock}
      <div class="card-body">
        <div class="card-head">
          <h3>${esc(car.name)}</h3>
          <span class="tag">${esc(car.cat)}</span>
        </div>
        <div class="card-specs">${esc(car.seats)} places · ${esc(car.trans)} · ${esc(car.fuel)}</div>
        <div class="card-foot">
          <div class="price"><strong>${fmt(car.price)}</strong><span> / jour</span></div>
          ${free ? `<a class="btn" href="#reserver">Réserver</a>` : `<span class="badge-off">Indisponible</span>`}
        </div>
      </div>`;

    const photoBtn = card.querySelector(".has-photo");
    if (photoBtn) photoBtn.addEventListener("click", () => openGallery(car, imgs, photoBtn));

    const btn = card.querySelector(".btn");
    if (btn) btn.addEventListener("click", () => {
      carSelect.value = car.name;
      updateEstimate();
    });
    fleetEl.appendChild(card);
  });
  requestAnimationFrame(updateCarousel);
}

// --- Liste déroulante du formulaire ---
function renderCarSelect() {
  carSelect.innerHTML = FLEET
    .filter((c) => c.available !== false)
    .map((c) => `<option value="${esc(c.name)}">${esc(c.name)} · ${fmt(c.price)} / jour</option>`)
    .join("");
}

// Petit aperçu du véhicule choisi, sous la liste
function renderCarPick() {
  const car = FLEET.find((c) => c.name === carSelect.value);
  if (!car) { carPick.innerHTML = ""; return; }
  const img = carImages(car)[0];
  carPick.innerHTML = `
    <div class="pthumb">${img ? `<img src="${esc(img)}" alt="">` : ""}</div>
    <div><strong>${esc(car.name)}</strong><span>${esc(car.seats)} places · ${esc(car.trans)} · ${esc(car.fuel)}</span></div>`;
}

// --- Calcul du prix : location + chauffeur (par jour) + livraison (une fois) ---
function getDays() {
  if (!startInput.value || !endInput.value) return 0;
  const ms = new Date(endInput.value) - new Date(startInput.value);
  return Math.round(ms / 86400000);
}

function getPricing() {
  const car = FLEET.find((c) => c.name === carSelect.value) || null;
  const days = getDays();
  const driver = form.elements.driver.value === "1";
  const delivery = form.elements.delivery.value === "1";
  const rental = car ? car.price * days : 0;
  const driverCost = driver ? DRIVER_PER_DAY * days : 0;
  const deliveryCost = delivery ? DELIVERY_FEE : 0;
  return { car, days, driver, delivery, rental, driverCost, deliveryCost, total: rental + driverCost + deliveryCost };
}

const $id = (id) => document.getElementById(id);

function updateEstimate() {
  const p = getPricing();
  renderCarPick();

  if (!p.car) {
    estimateLabel.textContent = "Aucun véhicule disponible pour le moment";
    estimateTotal.textContent = "";
    return;
  }

  $id("r-car-label").textContent = p.days > 0 ? `Location · ${p.days} ${p.days > 1 ? "jours" : "jour"}` : "Location";
  $id("r-car").textContent = p.days > 0 ? fmt(p.rental) : fmt(p.car.price) + " / jour";
  $id("r-driver").textContent = !p.driver ? "0 FCFA" : p.days > 0 ? fmt(p.driverCost) : "+" + fmt(DRIVER_PER_DAY) + " / jour";
  $id("r-delivery").textContent = fmt(p.deliveryCost);

  if (p.days > 0) {
    estimateLabel.textContent = `Total estimé pour ${p.days} ${p.days > 1 ? "jours" : "jour"}`;
    estimateTotal.textContent = fmt(p.total);
  } else {
    estimateLabel.textContent = "Choisissez vos dates pour voir le total estimé";
    estimateTotal.textContent = fmt(p.car.price + (p.driver ? DRIVER_PER_DAY : 0)) + " / jour" + (p.delivery ? " + livraison" : "");
  }
}

// Livraison : affiche l'adresse seulement si elle est demandée
function updateDelivery() {
  const on = form.elements.delivery.value === "1";
  deliveryFields.hidden = !on;
  deliveryNote.textContent = on
    ? `Livraison à votre adresse : +${fmt(DELIVERY_FEE)}.`
    : "Vous récupérez le véhicule auprès de l'agence à Dakar.";
  updateEstimate();
}

// --- Envoi de la demande par WhatsApp ---
function showMessage(text, isError) {
  messageEl.textContent = text;
  messageEl.classList.toggle("error", Boolean(isError));
  messageEl.hidden = false;
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const p = getPricing();
  const addressInput = document.getElementById("address");

  // Vérification simple des champs obligatoires
  let ok = true;
  ["start", "end", "nom", "tel"].concat(p.delivery ? ["address"] : []).forEach((id) => {
    const input = document.getElementById(id);
    const empty = !input.value.trim();
    input.classList.toggle("invalid", empty);
    if (empty) ok = false;
  });
  if (!p.delivery) addressInput.classList.remove("invalid");
  if (!ok) return showMessage("Merci de remplir tous les champs.", true);
  if (p.days <= 0) return showMessage("La date de retour doit être après la date de départ.", true);
  if (!p.car) return showMessage("Choisissez un véhicule disponible.", true);

  const place = p.delivery ? String(data.get("city")) : "Retrait à l'agence";
  const address = p.delivery ? String(data.get("address")).trim().slice(0, 200) : "";
  const text =
    `Bonjour, je souhaite réserver :\n` +
    `Véhicule : ${p.car.name}\n` +
    `Du ${data.get("start")} au ${data.get("end")} (${p.days} ${p.days > 1 ? "jours" : "jour"})\n` +
    `Chauffeur : ${p.driver ? `Oui (+${fmt(DRIVER_PER_DAY)} / jour)` : "Non"}\n` +
    `Livraison : ${p.delivery ? `Oui (+${fmt(DELIVERY_FEE)}) - ${place}, ${address}` : "Non (retrait à l'agence)"}\n` +
    `Total estimé : ${fmt(p.total)}\n` +
    `Nom : ${data.get("nom")}\n` +
    `Téléphone : ${data.get("tel")}`;

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener");
  // Enregistre aussi la demande dans l'espace admin (si Firebase est configuré)
  saveReservation({
    nom: String(data.get("nom")).trim().slice(0, 100),
    tel: String(data.get("tel")).trim().slice(0, 40),
    car: p.car.name,
    city: place,
    start: String(data.get("start")),
    end: String(data.get("end")),
    days: p.days,
    total: p.total,
    driver: p.driver,
    delivery: p.delivery,
    address
  });
  showMessage("Votre demande s'ouvre dans WhatsApp. Envoyez le message pour la confirmer.");
});

[startInput, endInput, carSelect].forEach((el) => el.addEventListener("change", updateEstimate));
form.querySelectorAll('input[name="driver"]').forEach((el) => el.addEventListener("change", updateEstimate));
form.querySelectorAll('input[name="delivery"]').forEach((el) => el.addEventListener("change", updateDelivery));

// Dates : pas avant aujourd'hui, retour après le départ
const today = new Date().toISOString().split("T")[0];
startInput.min = today;
endInput.min = today;
startInput.addEventListener("change", () => { endInput.min = startInput.value || today; });

// --- Menu du téléphone ---
const menuBtn = document.getElementById("menu-btn");
const navEl = document.getElementById("nav");
function setMenu(open) {
  navEl.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
}
menuBtn.addEventListener("click", () => setMenu(!navEl.classList.contains("open")));
navEl.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });

// --- Silhouettes de voitures (dessins vectoriels génériques) ---
const SHAPES = {
  Citadine: { r: 13, body: "M10 60 V48 Q11 42 20 41 L52 37 Q60 21 80 20 H122 Q138 21 148 37 L178 42 Q192 44 192 54 V60 Z",
              win: "M60 37 Q66 26 82 25 H98 V37 Z M104 25 H122 Q133 26 141 37 H104 Z" },
  Berline:  { r: 13, body: "M8 60 V50 Q9 44 18 43 L50 39 Q64 22 88 21 H118 Q138 22 150 38 L182 43 Q194 45 194 54 V60 Z",
              win: "M62 38 Q72 26 90 26 H100 V38 Z M106 26 H118 Q132 27 142 38 H106 Z" },
  SUV:      { r: 14, body: "M8 60 V44 Q9 38 20 37 L44 35 L58 19 H148 Q160 19 166 33 L184 37 Q196 39 196 52 V60 Z",
              win: "M62 33 L70 24 H98 V33 Z M104 24 H146 Q153 25 158 33 H104 Z" },
  "4x4":    { r: 15, body: "M8 60 V40 L30 38 L44 19 H152 L166 37 L192 39 Q196 41 196 54 V60 Z",
              win: "M50 35 L58 24 H98 V35 Z M104 24 H146 L154 35 H104 Z" },
  Minibus:  { r: 14, body: "M6 60 V22 Q6 16 14 16 H150 Q160 16 168 31 L192 39 Q197 41 197 52 V60 Z",
              win: "M14 22 H44 V36 H14 Z M50 22 H80 V36 H50 Z M86 22 H116 V36 H86 Z M122 22 H148 Q155 24 160 36 H122 Z" }
};

function wheelSvg(cx, cy, r) {
  return `<g class="wheel">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#070D16"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="#1A2638" stroke="currentColor" stroke-width="1.5" opacity="0.9"/>
    <path d="M${cx - r + 6} ${cy}H${cx + r - 6}M${cx} ${cy - r + 6}V${cy + r - 6}M${cx - 5} ${cy - 5}L${cx + 5} ${cy + 5}M${cx + 5} ${cy - 5}L${cx - 5} ${cy + 5}" stroke="currentColor" stroke-width="1.2" opacity="0.8"/>
    <circle cx="${cx}" cy="${cy}" r="2.6" fill="currentColor"/>
  </g>`;
}

function carSvg(type) {
  const s = SHAPES[type] || SHAPES.Berline;
  return `<svg class="car-svg" viewBox="0 0 200 78" aria-hidden="true">
    <path d="${s.body}" fill="currentColor"/>
    <path d="${s.win}" fill="rgba(7,13,22,0.6)"/>
    <rect x="186" y="47" width="8" height="4" rx="2" fill="#FFE08A"/>
    <rect x="7" y="47" width="4" height="4" rx="1" fill="#E5484D"/>
    ${wheelSvg(52, 60, s.r)}${wheelSvg(150, 60, s.r)}
  </svg>`;
}

// --- Apparition au défilement ---
function setupReveal() {
  const items = document.querySelectorAll(".section-title, .section-intro, .filters, .booking, .service, .terms > div, .contact-inner > *");
  items.forEach((el, i) => {
    el.classList.add("reveal");
    el.style.transitionDelay = (i % 4) * 80 + "ms";
  });
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  items.forEach((el) => io.observe(el));
}

// --- Démarrage ---
function renderAll() {
  renderFilters();
  renderFleet();
  renderCarSelect();
  if (FLEET.some((c) => c.name === "Ford Fusion" && c.available !== false)) carSelect.value = "Ford Fusion";
  updateDelivery();
  const prices = FLEET.filter((c) => c.available !== false && Number(c.price) > 0).map((c) => Number(c.price));
  if (prices.length) document.getElementById("hero-price").textContent = fmt(Math.min(...prices));
}

setupReveal();
if (db) {
  fleetEl.innerHTML = `<p class="empty">Chargement des véhicules…</p>`;
  loadFleet().then(renderAll);
} else {
  renderAll();
}
