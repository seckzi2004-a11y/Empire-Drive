// Application installable (PWA) : enregistre le service worker et propose
// d'ajouter Empire Drive à l'écran d'accueil du téléphone.
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    });
  }

  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  if (standalone) return; // déjà installée

  var KEY = "ed-install-dismissed";
  var DAYS = 14;
  function dismissedRecently() {
    try { var t = Number(localStorage.getItem(KEY)); return t && Date.now() - t < DAYS * 864e5; }
    catch (e) { return false; }
  }
  function rememberDismiss() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }
  if (dismissedRecently()) return;

  var css = document.createElement("style");
  css.textContent =
    ".ed-install{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom,0px));z-index:90;max-width:460px;margin:0 auto;" +
    "display:flex;align-items:center;gap:12px;background:#14151B;color:#fff;border:1px solid #2E303A;border-top:3px solid #D2111F;" +
    "border-radius:14px;padding:12px 12px 12px 16px;box-shadow:0 12px 32px rgba(0,0,0,.45);font:500 14px/1.4 Inter,system-ui,sans-serif}" +
    ".ed-install[hidden]{display:none}" +
    ".ed-install p{margin:0;flex:1;min-width:0}" +
    ".ed-install strong{display:block;font-family:'Space Grotesk',system-ui,sans-serif;font-size:15px}" +
    ".ed-install .ed-go{font:600 14px Inter,system-ui,sans-serif;background:#D2111F;color:#fff;border:0;border-radius:8px;padding:10px 16px;cursor:pointer}" +
    ".ed-install .ed-go:hover{background:#9E0B16}" +
    ".ed-install .ed-x{font-size:24px;line-height:1;background:none;border:0;color:#C4C7D0;cursor:pointer;padding:4px 8px;border-radius:8px}" +
    ".ed-install :focus-visible{outline:3px solid #2F7BFF;outline-offset:2px}";
  document.head.appendChild(css);

  var bar = document.createElement("div");
  bar.className = "ed-install";
  bar.hidden = true;
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Installer l'application");
  document.body.appendChild(bar);

  function close() { bar.hidden = true; rememberDismiss(); }
  function render(html, withButton) {
    bar.innerHTML = "<p>" + html + "</p>" +
      (withButton ? '<button type="button" class="ed-go">Installer</button>' : "") +
      '<button type="button" class="ed-x" aria-label="Fermer">&times;</button>';
    bar.querySelector(".ed-x").addEventListener("click", close);
    bar.hidden = false;
  }

  // Android / Chrome / Edge : bouton d'installation
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    render("<strong>Installer Empire Drive</strong>Ajoutez l'application à votre écran d'accueil.", true);
    bar.querySelector(".ed-go").addEventListener("click", function () {
      bar.hidden = true;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; });
    });
  });
  window.addEventListener("appinstalled", function () { bar.hidden = true; });

  // iPhone / iPad (Safari) : pas de bouton possible, on explique le geste
  var ua = navigator.userAgent || "";
  var isIos = /iPhone|iPad|iPod/i.test(ua);
  var isSafari = isIos && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  if (isSafari) {
    setTimeout(function () {
      if (!deferred) render("<strong>Installer Empire Drive</strong>Touchez Partager, puis « Sur l'écran d'accueil ».", false);
    }, 4000);
  }
})();
