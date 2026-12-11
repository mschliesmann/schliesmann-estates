"use client";

import { useEffect, useRef } from "react";

/**
 * Renders a ported Squarespace code-block section verbatim and executes
 * its scripts after mount. The HTML is server-rendered (SEO intact);
 * scripts are executed exactly once per mount via the data-guard, which
 * also absorbs React Strict Mode's double-effect in dev.
 */
export default function CodeSection({ html, scripts = [], externalScripts = [] }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || el.dataset.seScriptsRan === "1") return;
    el.dataset.seScriptsRan = "1";

    externalScripts.forEach(src => {
      if (document.querySelector(`script[src="${src}"]`)) return;
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      document.body.appendChild(s);
    });

    scripts.forEach(code => {
      const s = document.createElement("script");
      s.textContent = code;
      el.appendChild(s);
    });
  }, [scripts, externalScripts]);

  return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}
