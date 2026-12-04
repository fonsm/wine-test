import { describe, expect, it } from 'vitest';
import { appFonts, noticesText, packageDirOf } from './notices.mjs';

describe('packageDirOf (which installed package a bundled module comes from)', () => {
  it.each([
    ['/repo/node_modules/react/cjs/react.production.js', '/repo/node_modules/react'],
    [
      '\0/repo/node_modules/three/build/three.module.js?commonjs-es-import',
      '/repo/node_modules/three',
    ],
    ['/repo/node_modules/@pdf-lib/upng/UPNG.js', '/repo/node_modules/@pdf-lib/upng'],
    [
      '/repo/node_modules/pdf-lib/node_modules/tslib/tslib.es6.js',
      '/repo/node_modules/pdf-lib/node_modules/tslib',
    ],
    ['C:\\repo\\node_modules\\zod\\index.js', 'C:/repo/node_modules/zod'],
  ])('%s', (id, dir) => {
    expect(packageDirOf(id)).toBe(dir);
  });

  it.each(['/repo/src/App.tsx', '\0vite/preload-helper', 'virtual:third-party-notices'])(
    "is null for the app's own code: %s",
    (id) => {
      expect(packageDirOf(id)).toBeNull();
    },
  );
});

describe('noticesText', () => {
  const files = {
    '/r/node_modules/react/package.json': JSON.stringify({
      name: 'react',
      version: '19.3.1',
      license: 'MIT',
    }),
    '/r/node_modules/react/LICENSE': 'MIT License\n\nCopyright (c) Meta Platforms, Inc.',
    '/r/node_modules/nolicence/package.json': JSON.stringify({
      name: 'nolicence',
      version: '1.0.0',
      license: 'ISC',
      author: 'Someone',
    }),
    '/r/fonts/OFL-Inter.txt': 'Copyright 2020 The Inter Project Authors\n\nSIL OPEN FONT LICENSE',
  };
  const readFile = (path) => {
    if (!(path in files)) throw new Error(`ENOENT ${path}`);
    return files[path];
  };
  const listDir = (dir) =>
    Object.keys(files)
      .filter((path) => path.startsWith(`${dir}/`) && !path.slice(dir.length + 1).includes('/'))
      .map((path) => path.slice(dir.length + 1));

  const text = noticesText({
    moduleIds: [
      '/r/node_modules/react/index.js',
      '/r/node_modules/react/cjs/react.production.js',
      '/r/node_modules/nolicence/index.js',
      '/r/src/App.tsx',
    ],
    fonts: [{ name: 'Inter', licenseFile: '/r/fonts/OFL-Inter.txt' }],
    readFile,
    listDir,
  });

  it('names each shipped package once, with version and licence, sorted', () => {
    expect(text.match(/^react 19\.3\.1 \(MIT\)$/gm)).toHaveLength(1);
    expect(text.indexOf('nolicence 1.0.0')).toBeLessThan(text.indexOf('react 19.3.1'));
  });

  it("includes the package's own licence text", () => {
    expect(text).toContain('Copyright (c) Meta Platforms, Inc.');
  });

  it('says so when a package has no licence file, with its author', () => {
    expect(text).toMatch(/nolicence 1\.0\.0 \(ISC\)\nSomeone\n.*no licence file/);
  });

  it('includes the fonts with their licence text', () => {
    expect(text).toContain('Inter (font)');
    expect(text).toContain('SIL OPEN FONT LICENSE');
  });

  it('leaves out the app itself', () => {
    expect(text).not.toContain('App.tsx');
  });
});

describe('appFonts', () => {
  it('names the fonts from their licence files, readable', () => {
    const fonts = appFonts(() => ['OFL-EBGaramond.txt', 'OFL-PlayfairDisplay.txt', 'Inter.ttf']);
    expect(fonts.map((font) => font.name)).toEqual(['EB Garamond', 'Playfair Display']);
  });
});
