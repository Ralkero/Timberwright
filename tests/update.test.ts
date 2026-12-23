import { describe, expect, it } from 'vitest';
import { isNewer, parseVersion, readRelease } from '../src/update/update';

const asset = (name: string, url = `https://github.com/Ralkero/Timberwright/releases/download/v0.3.0/${name}`) => ({ name, browser_download_url: url });
const release = (over: Record<string, unknown> = {}) => ({ tag_name: 'v0.3.0', draft: false, prerelease: false, html_url: 'https://github.com/Ralkero/Timberwright/releases/tag/v0.3.0', body: 'Notes', assets: [asset('Launch-Timberwright.html')], ...over });

describe('version numbers', () => {
  it('reads tags with or without a v, and short forms', () => {
    expect(parseVersion('v0.2.0')).toEqual([0, 2, 0]);
    expect(parseVersion('1.4')).toEqual([1, 4, 0]);
    expect(parseVersion('V2')).toEqual([2, 0, 0]);
    expect(parseVersion('Timberwright-Windows')).toBeNull();
  });
  it('compares by number, not by text', () => {
    expect(isNewer('v0.10.0', '0.9.9')).toBe(true);
    expect(isNewer('v0.2.1', '0.2.0')).toBe(true);
    expect(isNewer('v1.0.0', '0.9.0')).toBe(true);
    expect(isNewer('v0.2.0', '0.2.0')).toBe(false);
    expect(isNewer('v0.1.9', '0.2.0')).toBe(false);
    expect(isNewer('nonsense', '0.2.0')).toBe(false);
  });
});

describe('reading the latest release', () => {
  it('offers a newer release that has the program file attached', () => {
    expect(readRelease(release(), '0.2.0')).toMatchObject({ version: '0.3.0', fileName: 'Launch-Timberwright.html', url: 'https://github.com/Ralkero/Timberwright/releases/download/v0.3.0/Launch-Timberwright.html' });
  });
  it('offers nothing for the same or an older release', () => {
    expect(readRelease(release({ tag_name: 'v0.2.0' }), '0.2.0')).toBeNull();
    expect(readRelease(release({ tag_name: 'v0.1.0' }), '0.2.0')).toBeNull();
  });
  it('ignores drafts, pre-releases and releases with no HTML file', () => {
    expect(readRelease(release({ draft: true }), '0.2.0')).toBeNull();
    expect(readRelease(release({ prerelease: true }), '0.2.0')).toBeNull();
    expect(readRelease(release({ assets: [] }), '0.2.0')).toBeNull();
    expect(readRelease(release({ assets: [asset('source.zip')] }), '0.2.0')).toBeNull();
  });
  it('never offers a download from anywhere but the project release pages', () => {
    expect(readRelease(release({ assets: [asset('Timberwright.html', 'https://example.com/Timberwright.html')] }), '0.2.0')).toBeNull();
    expect(readRelease(release({ assets: [asset('Timberwright.html', 'https://github.com/someone-else/Timberwright/releases/download/v9/Timberwright.html')] }), '0.2.0')).toBeNull();
    expect(readRelease(release({ html_url: 'https://example.com/' }), '0.2.0')!.page).toBe('https://github.com/Ralkero/Timberwright/releases/latest');
  });
  it('survives an answer that is not a release at all', () => {
    for (const bad of [null, 'x', 42, {}, { message: 'API rate limit exceeded' }, { tag_name: 5 }]) expect(readRelease(bad, '0.2.0')).toBeNull();
  });
});
