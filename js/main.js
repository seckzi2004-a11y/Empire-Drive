// ============================================================
// Configuration : à modifier selon ton activité
// ============================================================

// Numéro WhatsApp au format international, sans + ni espaces
const WHATSAPP_NUMBER = "221774729776";

// E-mail à chaque réservation (service gratuit Web3Forms, 250 e-mails par mois).
// 1. Va sur https://web3forms.com, écris l'adresse qui doit RECEVOIR les réservations.
// 2. Tu reçois une "Access Key" par e-mail : colle-la entre les guillemets ci-dessous.
// Laisse vide pour ne pas envoyer d'e-mail.
const WEB3FORMS_KEY = "34ccce1a-8fac-49d9-a8fc-073cc2f8f8f0";;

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

// Langue : L("français", "english") renvoie le texte de la langue choisie (bouton FR | EN)
const L = (fr, en) => (window.I18N ? I18N.L(fr, en) : fr);
const dayW = (n) => L(n > 1 ? "jours" : "jour", n > 1 ? "days" : "day");
const TR = { Berline: "Sedan", Citadine: "City car", SUV: "SUV", "4x4": "4x4", Minibus: "Minibus", Automatique: "Automatic", Manuelle: "Manual", Essence: "Petrol", Diesel: "Diesel", Hybride: "Hybrid", "Électrique": "Electric" };
const tr = (x) => (window.I18N && I18N.lang === "en" && TR[x]) || x;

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

// Envoie un e-mail au propriétaire pour chaque demande (en français, quelle que soit la langue du client)
function sendReservationEmail(r) {
  if (!WEB3FORMS_KEY) return;
  try {
    fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      keepalive: true,
      body: JSON.stringify({
        access_key: WEB3FORMS_KEY,
        subject: `Nouvelle réservation : ${r.car} - ${r.nom}`,
        from_name: "Site Empire Drive",
        nom: r.nom,
        telephone: r.tel,
        vehicule: r.car,
        depart: r.start,
        retour: r.end,
        jours: r.days,
        chauffeur: r.driver ? "Oui" : "Non",
        livraison: r.delivery ? `Oui : ${r.city}, ${r.address}` : "Non (retrait à l'agence)",
        total_estime: r.total + " FCFA",
        whatsapp_client: "https://wa.me/" + String(r.tel).replace(/[^0-9]/g, "")
      })
    }).catch(() => {});
  } catch (e) { /* l'e-mail est un plus : on ne bloque jamais la réservation */ }
}

function saveReservation(r) {
  if (!db) return;
  db.collection("reservations")
    .add({ ...r, status: "nouvelle", createdAt: firebase.firestore.FieldValue.serverTimestamp() })
    .catch((err) => console.error("Réservation non enregistrée :", err));
}

const carSelect = document.getElementById("car");
const form = document.getElementById("booking-form");
const carPick = document.getElementById("car-pick");
const deliveryFields = document.getElementById("delivery-fields");
const deliveryNote = document.getElementById("delivery-note");
const startInput = document.getElementById("start");
const endInput = document.getElementById("end");
const estimateLabel = document.getElementById("estimate-label");
const estimateTotal = document.getElementById("estimate-total");
const messageEl = document.getElementById("form-message");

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
    <button type="button" class="lb-close" aria-label="${L("Fermer la galerie", "Close gallery")}">&times;</button>
    <button type="button" class="lb-nav lb-prev" aria-label="${L("Photo précédente", "Previous photo")}">&#8249;</button>
    <figure class="lb-fig"><img class="lb-img" alt=""><figcaption class="lb-cap"></figcaption></figure>
    <button type="button" class="lb-nav lb-next" aria-label="${L("Photo suivante", "Next photo")}">&#8250;</button>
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
    imgEl.alt = `${car.name}, ${L("photo", "photo")} ${i + 1} ${L("sur", "of")} ${imgs.length}`;
    cap.textContent = `${car.name} · ${i + 1} / ${imgs.length}`;
    thumbs.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
  }

  thumbs.innerHTML = many
    ? imgs.map((s, k) => `<button type="button" aria-label="${L("Photo", "Photo")} ${k + 1}"><img src="${esc(s)}" alt=""></button>`).join("")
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

// --- Showroom : une voiture sur la plateforme, les autres en vignettes ---
const srCar = document.getElementById("sr-car");
const srInfo = document.getElementById("sr-info");
const srThumbs = document.getElementById("sr-thumbs");
const srStage = document.getElementById("sr-stage");
const srPrev = document.getElementById("sr-prev");
const srNext = document.getElementById("sr-next");
let cur = 0;

function renderThumbs() {
  srThumbs.innerHTML = "";
  FLEET.forEach((car, i) => {
    const img = carImages(car)[0];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "thumb";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(i === cur));
    b.innerHTML = `<div class="thumb-pic">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : carSvg(car.cat)}</div>
      <b>${esc(car.name)}</b><span>${fmt(car.price)} / ${L("jour", "day")}</span>`;
    b.addEventListener("click", () => showCar(i));
    srThumbs.appendChild(b);
  });
}

function showCar(i, animate = true) {
  if (!FLEET.length) return;
  const back = i < cur;
  cur = (i + FLEET.length) % FLEET.length;
  const car = FLEET[cur];
  const imgs = carImages(car);
  const free = car.available !== false;

  srCar.classList.remove("swap", "back");
  srCar.innerHTML = imgs.length
    ? `<img class="photo" src="${esc(imgs[0])}" alt="${esc(car.name)}">`
    : carSvg(car.cat);
  if (animate) {
    void srCar.offsetWidth; // relance l'animation
    srCar.classList.add("swap");
    if (back) srCar.classList.add("back");
  }

  srInfo.innerHTML = `
    <div>
      <h3 class="sr-name">${esc(car.name)}<small>${esc(tr(car.cat))}</small></h3>
      <div class="sr-specs">
        <div class="sr-spec"><span>${L("Places", "Seats")}</span><b>${esc(car.seats)}</b></div>
        <div class="sr-spec"><span>${L("Boîte", "Gearbox")}</span><b>${esc(tr(car.trans))}</b></div>
        <div class="sr-spec"><span>${L("Carburant", "Fuel")}</span><b>${esc(tr(car.fuel))}</b></div>
        <div class="sr-spec"><span>${L("Catégorie", "Category")}</span><b>${esc(tr(car.cat))}</b></div>
      </div>
    </div>
    <div class="sr-buy">
      <div class="sr-price">${fmt(car.price)} <small>/ ${L("jour", "day")}</small></div>
      <div class="sr-actions">
        ${imgs.length >= 4 ? `<button type="button" class="btn btn-ghost" id="sr-360">${L("Vue 360°", "360° view")}</button>` : ""}
        ${imgs.length ? `<button type="button" class="btn btn-ghost" id="sr-gallery">${L("Galerie", "Gallery")}${imgs.length > 1 ? " (" + imgs.length + ")" : ""}</button>` : ""}
        ${free ? `<button type="button" class="btn btn-red" id="sr-book">${L("Réserver ce véhicule", "Book this vehicle")}</button>` : `<span class="badge-off">${L("Indisponible", "Unavailable")}</span>`}
      </div>
    </div>`;

  const v = document.getElementById("sr-360");
  if (v) v.addEventListener("click", () => open360(car, imgs, v));
  const g = document.getElementById("sr-gallery");
  if (g) g.addEventListener("click", () => openGallery(car, imgs, g));
  const bk = document.getElementById("sr-book");
  if (bk) bk.addEventListener("click", () => {
    carSelect.value = car.name;
    updateEstimate();
    document.getElementById("reserver").scrollIntoView({ behavior: "smooth" });
  });

  srThumbs.querySelectorAll(".thumb").forEach((t, k) => {
    t.setAttribute("aria-selected", String(k === cur));
    if (k === cur && animate) t.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  });
}

function renderShowroom() {
  const empty = !FLEET.length;
  srPrev.hidden = srNext.hidden = empty || FLEET.length < 2;
  if (empty) {
    srInfo.innerHTML = `<p class="empty">${L("Nos véhicules seront bientôt en ligne. Contactez-nous sur WhatsApp pour connaître les disponibilités.", "Our vehicles will be online soon. Contact us on WhatsApp to check availability.")}</p>`;
    srCar.innerHTML = "";
    srThumbs.innerHTML = "";
    return;
  }
  cur = Math.min(cur, FLEET.length - 1);
  renderThumbs();
  showCar(cur, false);
}

srPrev.addEventListener("click", () => showCar(cur - 1));
srNext.addEventListener("click", () => showCar(cur + 1));
srStage.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") showCar(cur + 1);
  if (e.key === "ArrowLeft") showCar(cur - 1);
});
let sx = null;
srStage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
srStage.addEventListener("touchend", (e) => {
  if (sx === null) return;
  const dx = e.changedTouches[0].clientX - sx;
  if (Math.abs(dx) > 50) showCar(dx < 0 ? cur + 1 : cur - 1);
  sx = null;
});
srStage.tabIndex = 0;

// --- Vue 360° : on fait glisser pour tourner autour du véhicule (photos prises en cercle) ---
let v360 = null;
function open360(car, imgs, opener) {
  if (v360) v360.remove();
  v360 = document.createElement("div");
  v360.className = "lb v360";
  v360.setAttribute("role", "dialog");
  v360.setAttribute("aria-modal", "true");
  v360.innerHTML = `
    <button type="button" class="lb-close" aria-label="${L("Fermer", "Close")}">&times;</button>
    <div class="v360-stage"><img class="v360-img" alt="${esc(car.name)}, 360°" draggable="false"></div>
    <p class="v360-hint">${L("Faites glisser pour tourner autour du véhicule", "Drag to turn around the vehicle")}</p>
    <input class="v360-range" type="range" min="0" max="${imgs.length - 1}" value="0" aria-label="${L("Angle de vue", "Viewing angle")}">
    <p class="lb-cap">${esc(car.name)} · 360°</p>`;
  document.body.appendChild(v360);
  document.body.style.overflow = "hidden";

  const img = v360.querySelector(".v360-img");
  const range = v360.querySelector(".v360-range");
  const stage = v360.querySelector(".v360-stage");
  const n = imgs.length;
  let i = 0, timer = null, startX = null, startI = 0;

  function show(k) { i = ((k % n) + n) % n; img.src = imgs[i]; range.value = String(i); }
  function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }

  stage.addEventListener("pointerdown", (e) => { stopAuto(); startX = e.clientX; startI = i; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener("pointermove", (e) => {
    if (startX === null) return;
    const step = Math.max(22, stage.clientWidth / n / 1.4);
    show(startI + Math.round((startX - e.clientX) / step));
  });
  const end = () => { startX = null; };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  range.addEventListener("input", () => { stopAuto(); show(Number(range.value)); });

  function close() {
    stopAuto();
    document.removeEventListener("keydown", onKey);
    v360.remove(); v360 = null;
    document.body.style.overflow = "";
    if (opener) opener.focus();
  }
  function onKey(e) {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowRight") { stopAuto(); show(i + 1); }
    else if (e.key === "ArrowLeft") { stopAuto(); show(i - 1); }
  }
  v360.querySelector(".lb-close").addEventListener("click", close);
  v360.addEventListener("click", (e) => { if (e.target === v360) close(); });
  document.addEventListener("keydown", onKey);

  show(0);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => show(i + 1), 1200);
  v360.querySelector(".lb-close").focus();
}

// --- Liste déroulante du formulaire ---
function renderCarSelect() {
  carSelect.innerHTML = FLEET
    .filter((c) => c.available !== false)
    .map((c) => `<option value="${esc(c.name)}">${esc(c.name)} · ${fmt(c.price)} / ${L("jour", "day")}</option>`)
    .join("");
}

// Petit aperçu du véhicule choisi, sous la liste
function renderCarPick() {
  const car = FLEET.find((c) => c.name === carSelect.value);
  if (!car) { carPick.innerHTML = ""; return; }
  const img = carImages(car)[0];
  carPick.innerHTML = `
    <div class="pthumb">${img ? `<img src="${esc(img)}" alt="">` : ""}</div>
    <div><strong>${esc(car.name)}</strong><span>${esc(car.seats)} ${L("places", "seats")} · ${esc(tr(car.trans))} · ${esc(tr(car.fuel))}</span></div>`;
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
    estimateLabel.textContent = L("Aucun véhicule disponible pour le moment", "No vehicle available right now");
    estimateTotal.textContent = "";
    $id("mini-total").textContent = "";
    return;
  }

  $id("r-car-label").textContent = p.days > 0 ? `${L("Location", "Rental")} · ${p.days} ${dayW(p.days)}` : L("Location", "Rental");
  $id("r-car").textContent = p.days > 0 ? fmt(p.rental) : fmt(p.car.price) + " / " + L("jour", "day");
  $id("r-driver").textContent = !p.driver ? "0 FCFA" : p.days > 0 ? fmt(p.driverCost) : "+" + fmt(DRIVER_PER_DAY) + " / " + L("jour", "day");
  $id("r-delivery").textContent = fmt(p.deliveryCost);

  if (p.days > 0) {
    estimateLabel.textContent = `${L("Total estimé pour", "Estimated total for")} ${p.days} ${dayW(p.days)}`;
    estimateTotal.textContent = fmt(p.total);
  } else {
    estimateLabel.textContent = L("Choisissez vos dates pour voir le total estimé", "Pick your dates to see the estimated total");
    estimateTotal.textContent = fmt(p.car.price + (p.driver ? DRIVER_PER_DAY : 0)) + " / " + L("jour", "day") + (p.delivery ? L(" + livraison", " + delivery") : "");
  }
  $id("mini-label").textContent = p.days > 0 ? `Total · ${p.days} ${dayW(p.days)}` : L("Par jour", "Per day");
  $id("mini-total").textContent = p.days > 0 ? fmt(p.total) : fmt(p.car.price + (p.driver ? DRIVER_PER_DAY : 0));
}

// Livraison : affiche l'adresse seulement si elle est demandée
function updateDelivery() {
  const on = form.elements.delivery.value === "1";
  deliveryFields.hidden = !on;
  deliveryNote.textContent = on
    ? L(`Livraison à votre adresse : +${fmt(DELIVERY_FEE)}.`, `Delivery to your address: +${fmt(DELIVERY_FEE)}.`)
    : L("Vous récupérez le véhicule auprès de l'agence à Dakar.", "You pick up the vehicle at our Dakar agency.");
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
  if (!ok) return showMessage(L("Merci de remplir tous les champs.", "Please fill in all fields."), true);
  if (p.days <= 0) return showMessage(L("La date de retour doit être après la date de départ.", "The return date must be after the departure date."), true);
  if (!p.car) return showMessage(L("Choisissez un véhicule disponible.", "Choose an available vehicle."), true);

  const place = p.delivery ? String(data.get("city")) : "Retrait à l'agence"; // l'espace admin reste en français
  const address = p.delivery ? String(data.get("address")).trim().slice(0, 200) : "";
  const en = window.I18N && I18N.lang === "en";
  const text = en
    ? `Hello, I would like to book:\n` +
      `Vehicle: ${p.car.name}\n` +
      `From ${data.get("start")} to ${data.get("end")} (${p.days} ${dayW(p.days)})\n` +
      `Driver: ${p.driver ? `Yes (+${fmt(DRIVER_PER_DAY)} / day)` : "No"}\n` +
      `Delivery: ${p.delivery ? `Yes (+${fmt(DELIVERY_FEE)}) - ${place}, ${address}` : "No (pick-up at the agency)"}\n` +
      `Estimated total: ${fmt(p.total)}\n` +
      `Name: ${data.get("nom")}\n` +
      `Phone: ${data.get("tel")}`
    : `Bonjour, je souhaite réserver :\n` +
      `Véhicule : ${p.car.name}\n` +
      `Du ${data.get("start")} au ${data.get("end")} (${p.days} ${dayW(p.days)})\n` +
      `Chauffeur : ${p.driver ? `Oui (+${fmt(DRIVER_PER_DAY)} / jour)` : "Non"}\n` +
      `Livraison : ${p.delivery ? `Oui (+${fmt(DELIVERY_FEE)}) - ${place}, ${address}` : "Non (retrait à l'agence)"}\n` +
      `Total estimé : ${fmt(p.total)}\n` +
      `Nom : ${data.get("nom")}\n` +
      `Téléphone : ${data.get("tel")}`;

  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener");
  // Enregistre aussi la demande dans l'espace admin (si Firebase est configuré)
  const reservation = {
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
  };
  saveReservation(reservation);
  sendReservationEmail(reservation);
  showMessage(L("Votre demande s'ouvre dans WhatsApp. Envoyez le message pour la confirmer.", "Your request is opening in WhatsApp. Send the message to confirm it."));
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
  menuBtn.setAttribute("aria-label", open ? L("Fermer le menu", "Close menu") : L("Ouvrir le menu", "Open menu"));
  document.body.style.overflow = open ? "hidden" : "";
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

// --- Effets : fond qui s'assombrit, barre de progression, en-tête ---
const rootEl = document.documentElement;
const headerEl = document.getElementById("header");
const progressBar = document.getElementById("progress-bar");
let ticking = false;
function onScroll() {
  const y = window.scrollY;
  const h = document.documentElement.scrollHeight - window.innerHeight;
  rootEl.style.setProperty("--dim", Math.min(Math.max(y / (window.innerHeight * 1.1), 0), 0.8).toFixed(3));
  progressBar.style.height = (h > 0 ? (y / h) * 100 : 0) + "%";
  headerEl.classList.toggle("solid", y > 40);
  ticking = false;
}
window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

// --- Vidéo d'ouverture (optionnelle : images/hero.mp4) ---
const bgEl = document.querySelector(".bg");
const video = document.getElementById("hero-video");
const soundBtn = document.getElementById("sound-btn");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (video && !reduceMotion) {
  video.addEventListener("canplay", () => {
    bgEl.classList.add("has-video");
    soundBtn.hidden = false;
    video.play().catch(() => {});
  }, { once: true });
  video.load();
}
soundBtn.addEventListener("click", () => {
  video.muted = !video.muted;
  updateSoundLabel();
  soundBtn.setAttribute("aria-pressed", String(!video.muted));
});
function updateSoundLabel() {
  soundBtn.textContent = video.muted ? L("Activer le son", "Sound on") : L("Couper le son", "Sound off");
}

// --- Apparition au défilement ---
function setupReveal() {
  const items = document.querySelectorAll(".hero-inner > *, .chapter-inner > *, .trio-item, .service, .showroom-inner > *, .booking-sec .wrap > p, .step, .recap, .term, .contact-inner > *");
  items.forEach((el, i) => { el.classList.add("reveal"); el.style.transitionDelay = (i % 4) * 70 + "ms"; });
  if (!("IntersectionObserver" in window)) { items.forEach((el) => el.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
}

// --- Démarrage ---
function renderAll() {
  renderShowroom();
  renderCarSelect();
  const ford = FLEET.findIndex((c) => c.name === "Ford Fusion" && c.available !== false);
  if (ford >= 0) carSelect.value = "Ford Fusion";
  updateDelivery();
  const prices = FLEET.filter((c) => c.available !== false && Number(c.price) > 0).map((c) => Number(c.price));
  if (prices.length) document.getElementById("hero-price").textContent = fmt(Math.min(...prices));
}

// Changement de langue : on redessine les textes créés par le script
if (window.I18N) {
  I18N.onChange(() => {
    if (lb) { lb.remove(); lb = null; document.body.style.overflow = ""; }
    if (v360) { v360.remove(); v360 = null; document.body.style.overflow = ""; }
    messageEl.hidden = true;
    renderShowroom();
    const keep = carSelect.value;
    renderCarSelect();
    if (keep) carSelect.value = keep;
    updateDelivery();
    updateSoundLabel();
    setMenu(false);
  });
  I18N.init();
}

setupReveal();
if (db) {
  srInfo.innerHTML = `<p class="empty">${L("Chargement des véhicules…", "Loading vehicles…")}</p>`;
  loadFleet().then(renderAll);
} else {
  renderAll();
}
