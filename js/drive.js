// La voiture roule : roues qui tournent, route qui défile, lignes de vitesse, petites vibrations.
// Ce script transforme la photo de fond (images/hero-car.png) en voiture animée.
// Si l'image de fond n'est pas hero-car.png, il ne fait rien.
(function () {
  var img = document.querySelector(".bg-car");
  if (!img || img.tagName !== "IMG" || !/hero-car/.test(img.getAttribute("src") || "")) return;

  // 1. La voiture et ses deux roues dans un même bloc
  var wrap = document.createElement("div");
  wrap.className = "bg-car";
  img.className = "car-body";
  img.parentNode.insertBefore(wrap, img);
  wrap.appendChild(img);
  [["front", "images/wheel-front.png"], ["rear", "images/wheel-rear.png"]].forEach(function (w) {
    var el = document.createElement("img");
    el.className = "wheel wheel-" + w[0];
    el.src = w[1];
    el.alt = "";
    el.setAttribute("aria-hidden", "true");
    wrap.appendChild(el);
  });

  // 2. Route, lumières lointaines et lignes de vitesse derrière la voiture
  var fb = document.querySelector(".bg-fallback");
  if (!fb) return;
  var bk = document.createElement("div");
  bk.className = "bokeh";
  fb.insertBefore(bk, wrap.parentNode === fb ? wrap : null);
  ["road", "road road-2"].forEach(function (c) { // la route passe devant le dégradé du sol
    var d = document.createElement("div");
    d.className = c;
    fb.appendChild(d);
  });
  [[34, 22, 1.1, 0], [41, 30, 1.5, .4], [47, 18, .9, .8], [53, 26, 1.3, .2], [60, 34, 1.7, .6]].forEach(function (s) {
    var d = document.createElement("div");
    d.className = "sline";
    d.style.cssText = "--t:" + s[0] + "%;--w:" + s[1] + "%;--d:" + s[2] + "s;--delay:-" + s[3] + "s";
    fb.insertBefore(d, wrap.parentNode === fb ? wrap : null);
  });
})();
