import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from '../sanitizeSvg';

describe('sanitizeSvg', () => {
  it('preserves clean dark-mode physics FBD SVG elements and internal marker references', () => {
    const cleanFbd = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220">
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#0A84FF" />
          </marker>
        </defs>
        <rect x="0" y="0" width="360" height="220" fill="#111318" />
        <rect x="150" y="90" width="60" height="40" stroke="#F5F5F7" fill="#272B36" />
        <line x1="180" y1="90" x2="180" y2="30" stroke="#0A84FF" stroke-width="2" marker-end="url(#arrow)" />
        <text x="190" y="45" fill="#0A84FF" font-size="12">N</text>
      </svg>
    `;

    const result = sanitizeSvg(cleanFbd);
    expect(result).toContain('<svg');
    expect(result).toContain('viewBox="0 0 360 220"');
    expect(result).toContain('marker-end="url(#arrow)"');
    expect(result).toContain('<text');
    expect(result).toContain('>N<');
  });

  it('strips script tags, foreignObject, style blocks, event handlers, and external URLs', () => {
    const malicious = `
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 100" onload="alert(1)">
        <script>alert('xss')</script>
        <style>body { display: none; }</style>
        <foreignObject width="100" height="100"><div>bad</div></foreignObject>
        <image href="https://evil.example/tracker.png" width="50" height="50" />
        <a xlink:href="javascript:alert(2)"><rect x="10" y="10" width="20" height="20" onclick="steal()" fill="url(https://evil.example/p)" /></a>
        <line x1="0" y1="0" x2="100" y2="100" stroke="#30D158" onmouseover="evil()" />
      </svg>
    `;

    const result = sanitizeSvg(malicious);
    expect(result).not.toMatch(/<script/i);
    expect(result).not.toMatch(/<foreignobject/i);
    expect(result).not.toMatch(/<style/i);
    expect(result).not.toMatch(/<image/i);
    expect(result).not.toMatch(/onload/i);
    expect(result).not.toMatch(/onclick/i);
    expect(result).not.toMatch(/onmouseover/i);
    expect(result).not.toMatch(/javascript:/i);
    expect(result).not.toMatch(/evil\.example/i);
    // Safe vector line survives without event attributes
    expect(result).toContain('<line');
    expect(result).toContain('stroke="#30D158"');
  });

  it('returns empty string for non-SVG or malformed XML input', () => {
    expect(sanitizeSvg('')).toBe('');
    expect(sanitizeSvg('<div>Not an SVG</div>')).toBe('');
    expect(sanitizeSvg('<svg><rect unclosed')).toBe('');
  });
});
