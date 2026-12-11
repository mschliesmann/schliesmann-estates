"use client";

import { useEffect } from "react";
import { trackMeta } from "./MetaPixel";

/**
 * Fires a single Meta ViewContent event on mount. Lets server-rendered
 * marketing pages report interest without becoming client components.
 *
 *   <TrackViewContent name="Nick Lake Lodge" category="property" />
 */
export default function TrackViewContent({ name, category = "page" }) {
  useEffect(() => {
    trackMeta("ViewContent", {
      content_name: name,
      content_category: category
    });
  }, [name, category]);

  return null;
}
