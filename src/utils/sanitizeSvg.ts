const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'line',
  'rect',
  'circle',
  'ellipse',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'marker',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'title',
  'desc',
]);

const FORBIDDEN_SUBTREE_TAGS = new Set([
  'script',
  'foreignobject',
  'style',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
  'image',
  'link',
  'meta',
  'animate',
  'set',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'xmlns',
  'viewbox',
  'width',
  'height',
  'preserveaspectratio',
  'id',
  'class',
  'transform',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'opacity',
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'dx',
  'dy',
  'points',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'marker-start',
  'marker-mid',
  'marker-end',
  'markerwidth',
  'markerheight',
  'refx',
  'refy',
  'orient',
  'markerunits',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientunits',
  'gradienttransform',
  'clip-path',
  'role',
  'aria-label',
]);

function isSafeAttrValue(name: string, value: string): boolean {
  const trimmed = value.trim();
  const lowered = trimmed.toLowerCase();

  // Disallow javascript:, vbscript:, data:, or external http(s): references
  if (
    lowered.includes('javascript:') ||
    lowered.includes('vbscript:') ||
    lowered.includes('data:') ||
    lowered.includes('http://') ||
    lowered.includes('https://') ||
    lowered.includes('//')
  ) {
    // Exception: the standard SVG XML namespace URI
    if (name === 'xmlns' && trimmed === 'http://www.w3.org/2000/svg') {
      return true;
    }
    return false;
  }

  // Only permit internal #id url() references for markers, gradients, clip-paths
  if (lowered.includes('url(')) {
    return /^url\(\s*#[a-zA-Z0-9_-]+\s*\)$/i.test(trimmed);
  }

  return true;
}

function cleanNodeTree(node: Element): void {
  // Sanitize attributes on this element
  for (const attr of Array.from(node.attributes)) {
    const rawName = attr.name;
    const lowerName = rawName.toLowerCase();

    if (lowerName.startsWith('on')) {
      node.removeAttribute(rawName);
      continue;
    }

    // Never allow external href / xlink:href
    if (lowerName === 'href' || lowerName === 'xlink:href') {
      if (!attr.value.trim().startsWith('#')) {
        node.removeAttribute(rawName);
        continue;
      }
      // Also disallow <use> referencing anything external; we already omit <use> from allowlist
      node.removeAttribute(rawName);
      continue;
    }

    if (!ALLOWED_SVG_ATTRS.has(lowerName) || !isSafeAttrValue(lowerName, attr.value)) {
      node.removeAttribute(rawName);
    }
  }

  // Walk children and strip forbidden or non-allowlisted elements
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (FORBIDDEN_SUBTREE_TAGS.has(tag) || !ALLOWED_SVG_TAGS.has(tag)) {
        el.parentNode?.removeChild(el);
      } else {
        cleanNodeTree(el);
      }
    } else if (child.nodeType === 7 || child.nodeType === 8) {
      // Remove processing instructions & comments
      child.parentNode?.removeChild(child);
    }
  }
}

/**
 * Strictly sanitizes an SVG string via DOMParser('image/svg+xml') using a
 * conservative physics-diagram tag and attribute allowlist.
 * Returns an empty string if the markup is malformed or unsafe.
 */
export function sanitizeSvg(rawSvg: string): string {
  if (typeof rawSvg !== 'string') return '';
  const trimmed = rawSvg.trim();
  if (!trimmed || !trimmed.includes('<svg')) return '';

  // Extract the first <svg ...>...</svg> block in case a model wrapped it in fences
  const start = trimmed.indexOf('<svg');
  const end = trimmed.lastIndexOf('</svg>');
  const candidate =
    start >= 0 && end > start ? trimmed.slice(start, end + 6) : trimmed;

  if (typeof DOMParser === 'undefined') {
    return '';
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(candidate, 'image/svg+xml');
  const parseErrors = doc.getElementsByTagName('parsererror');
  if (parseErrors.length > 0) {
    return '';
  }

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') {
    return '';
  }

  cleanNodeTree(root);

  if (!root.getAttribute('xmlns')) {
    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  if (!root.getAttribute('viewBox')) {
    root.setAttribute('viewBox', '0 0 400 260');
  }
  root.removeAttribute('width');
  root.removeAttribute('height');

  const serializer = new XMLSerializer();
  return serializer.serializeToString(root);
}
