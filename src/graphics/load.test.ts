import { describe, expect, it } from 'vitest';
import { cachedGraphicSvg, graphicDataUrl, graphicImageUrl, loadGraphicSvg } from './load';

const decode = (url: string) => decodeURIComponent(url.slice(url.indexOf(',') + 1));

describe('graphic files', () => {
  it('loads a graphic once, by its id, and keeps it for drawing', async () => {
    expect(cachedGraphicSvg('grapes')).toBeNull();
    const svg = await loadGraphicSvg('grapes');
    expect(svg).toContain('<svg');
    expect(cachedGraphicSvg('grapes')).toBe(svg);
  });

  it('knows nothing of unknown ids', async () => {
    expect(await loadGraphicSvg('no-such-graphic')).toBeNull();
  });
});

describe('graphicDataUrl', () => {
  const mono =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"><path fill="currentColor" stroke="currentColor"/></svg>';
  const multi =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"><path fill="#BF6952"/></svg>';

  it('draws a one-colour graphic in the chosen colour', () => {
    const url = graphicDataUrl(mono, 'one', '#7b1e3a');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decode(url)).toBe(mono.replaceAll('currentColor', '#7b1e3a'));
  });

  it('keeps the own colours of a multi-colour graphic', () => {
    expect(decode(graphicDataUrl(multi, 'multi', '#7b1e3a'))).toBe(multi);
  });

  it('gives an element its image once the file is loaded', async () => {
    const element = { graphicId: 'lucide-heart', style: { color: '#123456' } };
    await loadGraphicSvg('lucide-heart');
    expect(decode(graphicImageUrl(element) ?? '')).toContain('stroke="#123456"');
    expect(graphicImageUrl({ graphicId: 'no-such-graphic', style: { color: null } })).toBeNull();
  });
});
