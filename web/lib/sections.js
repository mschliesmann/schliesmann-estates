import { readFileSync } from "node:fs";
import { join } from "node:path";

const SCRIPT_RE = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const EXTERNAL_SCRIPT_RE = /<script[^>]*\bsrc=["']([^"']+)["'][^>]*><\/script>/gi;

/**
 * Reads a ported Squarespace code-block section from sections/.
 * Splits out inline and external scripts so CodeSection can execute
 * them exactly once per mount (scripts inserted via innerHTML never
 * run on their own). <style> tags stay in the HTML and apply normally.
 */
export function readSection(relPath) {
  const raw = readFileSync(join(process.cwd(), "sections", relPath), "utf8");

  const scripts = [];
  const externalScripts = [];

  const html = raw
    .replace(EXTERNAL_SCRIPT_RE, (_, src) => {
      externalScripts.push(src);
      return "";
    })
    .replace(SCRIPT_RE, (_, code) => {
      scripts.push(code);
      return "";
    });

  return { html, scripts, externalScripts };
}
