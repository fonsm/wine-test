// Types for notices.mjs, used by the Vite configs.
import type { Plugin } from 'vite';

export function packageDirOf(id: string): string | null;
export function noticesText(input: {
  moduleIds: Iterable<string>;
  fonts: { name: string; licenseFile: string }[];
  graphics?: { name: string; credit: string; licenseFile: string }[];
  readFile?: (path: string) => string;
  listDir?: (dir: string) => string[];
}): string;
export function appFonts(
  listDir?: (dir: string) => string[],
): { name: string; licenseFile: string }[];
export function appGraphicLicences(): {
  name: string;
  prefix: string;
  credit: string;
  licenseFile: string;
}[];
export const NOTICES_MODULE: string;
export function thirdPartyNotices(): Plugin;
