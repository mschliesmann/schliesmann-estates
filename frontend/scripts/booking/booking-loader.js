(function () {
  const UNSET_ASSET_VERSION = "__ASSET_VERSION__";
  const ASSET_VERSION = "__INJECTED_ASSET_VERSION__";
  const currentScript = document.currentScript;
  if (!currentScript?.src) return;
  if (window.SE_BOOKING_LOADER_INITIALIZED) return;
  window.SE_BOOKING_LOADER_INITIALIZED = true;

  ensureBookingTransitionLoader();

  const scriptUrl = new URL(currentScript.src);
  const loaderPath = "/pages/booking-loader.js";
  const basePath = scriptUrl.pathname.endsWith(loaderPath)
    ? scriptUrl.pathname.slice(0, -loaderPath.length)
    : scriptUrl.pathname.replace(/\/[^/]*$/, "");
  const assetBaseUrl = `${scriptUrl.origin}${basePath}`;
  appendAssets(ASSET_VERSION === UNSET_ASSET_VERSION ? "" : ASSET_VERSION);

  function appendAssets(version) {
    const cssReady = appendStylesheet(`${assetBaseUrl}/styles/bundle.css${toVersionQuery(version)}`);
    window.SE_BOOKING_ASSETS_READY = cssReady;

    cssReady.finally(() => {
      appendScript(`${assetBaseUrl}/pages/booking-itinerary.js${toVersionQuery(version)}`)
        .finally(() => {
          appendScript(`${assetBaseUrl}/pages/booking-controller.js${toVersionQuery(version)}`);
        });
    });
  }

  function appendStylesheet(href) {
    const existing = document.querySelector(`link[data-se-booking-asset="bundle"][href="${href}"]`);
    if (existing) return waitForAsset(existing);

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.seBookingAsset = "bundle";
    const ready = waitForAsset(link);
    document.head.appendChild(link);
    return ready;
  }

  function appendScript(src) {
    const existing = document.querySelector(`script[data-se-booking-asset][src="${src}"]`);
    if (existing) return waitForAsset(existing);

    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.dataset.seBookingAsset = src.includes("booking-itinerary")
      ? "itinerary"
      : "controller";
    const ready = waitForAsset(script);
    document.body.appendChild(script);
    return ready;
  }

  function waitForAsset(element) {
    if (element.dataset.seBookingLoaded === "true") {
      return Promise.resolve();
    }

    return new Promise(resolve => {
      const timeout = window.setTimeout(done, 2500);

      function done() {
        window.clearTimeout(timeout);
        element.dataset.seBookingLoaded = "true";
        element.removeEventListener("load", done);
        element.removeEventListener("error", done);
        resolve();
      }

      element.addEventListener("load", done, { once: true });
      element.addEventListener("error", done, { once: true });

      if (element.tagName === "LINK" && element.sheet) {
        done();
      }
    });
  }

  function toVersionQuery(version) {
    return version ? `?v=${encodeURIComponent(version)}` : "";
  }

  function ensureBookingTransitionLoader() {
    const bookingPaths = [
      "/select-season",
      "/select-package",
      "/group-details",
      "/select-availability",
      "/reservation-details",
      "/reservation-summary",
    ];
    const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";
    const shouldShow = bookingPaths.includes(currentPath) ||
      sessionStorage.getItem("se-booking-loader") === "1";

    appendLoaderStyles();
    syncBookingPreloadState(shouldShow);

    let loader = document.getElementById("se-loader");
    if (!loader) {
      loader = document.createElement("div");
      loader.id = "se-loader";
      loader.setAttribute("aria-hidden", "true");
      loader.innerHTML = `
        <img src="/images/brand/schliesmann-estates-icon-white.png" alt="" id="se-loader-logo">
      `;
      (document.body || document.documentElement).appendChild(loader);
    }

    if (shouldShow) {
      loader.style.display = "flex";
      loader.classList.remove("se-loader-hidden");
      document.documentElement.classList.add("se-loader-active");
    } else {
      loader.style.display = "none";
      loader.classList.add("se-loader-hidden");
      document.documentElement.classList.remove("se-loader-active");
      document.documentElement.classList.remove("se-booking-preload");
    }

    window.addEventListener("pageshow", function (event) {
      if (!event.persisted) return;
      loader.style.display = "none";
      loader.classList.add("se-loader-hidden");
      document.documentElement.classList.remove("se-loader-active");
      document.documentElement.classList.remove("se-booking-preload");
      sessionStorage.removeItem("se-booking-loader");
    });
  }

  function syncBookingPreloadState(shouldShow) {
    if (shouldShow) {
      document.documentElement.classList.add("se-booking-preload");
      return;
    }

    document.documentElement.classList.remove("se-booking-preload");
  }

  function appendLoaderStyles() {
    if (document.getElementById("se-loader-critical-styles")) return;

    const style = document.createElement("style");
    style.id = "se-loader-critical-styles";
    style.textContent = `
      #se-loader{position:fixed;top:calc(env(safe-area-inset-top,0px) * -1);right:0;bottom:calc(env(safe-area-inset-bottom,0px) * -1);left:0;width:100vw;min-height:calc(100dvh + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px));height:calc(100dvh + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px));padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);box-sizing:border-box;background:#1E271D;display:flex;align-items:center;justify-content:center;z-index:999999;opacity:1;transition:opacity .6s ease;touch-action:none;overscroll-behavior:contain;}
      #se-loader.se-loader-hidden{opacity:0;pointer-events:none;}
      #se-loader-logo{width:80px;height:auto;animation:se-spin 2s ease-in-out infinite;}
      .se-loader-active,.se-loader-active body{overflow:hidden;background:#1E271D;overscroll-behavior:none;}
      .se-booking-preload #se-booking,
      .se-booking-preload .se-step-trail,
      .se-booking-preload #se-itinerary,
      .se-booking-preload #se-package-step,
      .se-booking-preload #se-package-cards,
      .se-booking-preload .se-packages-grid,
      .se-booking-preload .se-package-card{visibility:hidden;}
      @keyframes se-spin{0%{transform:rotate(0deg) scale(1);opacity:.7;}50%{transform:rotate(180deg) scale(1.05);opacity:1;}100%{transform:rotate(360deg) scale(1);opacity:.7;}}
    `;
    document.head.appendChild(style);
  }
})();
