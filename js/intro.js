// Animation d'ouverture : écran logo, puis la voiture arrive et les textes apparaissent.
// Elle ne se joue qu'une fois par visite (onglet), et pas si le visiteur a réduit les animations.
(function () {
  var root = document.documentElement;
  var on = false;
  try {
    on = !sessionStorage.getItem("ed-intro") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { /* stockage indisponible : on joue l'animation */ on = !window.matchMedia("(prefers-reduced-motion: reduce)").matches; }
  if (!on) return;

  root.classList.add("intro");
  var finished = false;
  function done() {
    if (finished) return;
    finished = true;
    root.classList.add("intro-done");
    try { sessionStorage.setItem("ed-intro", "1"); } catch (e) { /* ignoré */ }
    setTimeout(function () {
      var s = document.getElementById("splash");
      if (s && s.parentNode) s.parentNode.removeChild(s);
    }, 1200);
  }
  window.addEventListener("load", function () { setTimeout(done, 1700); });
  setTimeout(done, 4500); // sécurité : on ne bloque jamais le site
})();
