import { readFileSync } from 'node:fs';

// Inline the same CSS sources used by the client. Standalone HTML needs no asset request or client build.
export const DESIGN_SYSTEM_CSS = ['tokens.css', 'themes.css', 'primitives.css']
  .map((file) => readFileSync(new URL(`../../design-system/${file}`, import.meta.url), 'utf8'))
  .join('\n');
