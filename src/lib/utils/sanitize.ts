/**
 * Safely renders untrusted HTML (e.g., SIMRS Informed Consent templates) into a DOM element.
 * Uses the native Sanitizer API (`Element.prototype.setHTML`) when available, falling back
 * to lazy-loaded DOMPurify aligned with native Sanitizer behavior.
 */

const ALLOWED_ELEMENTS = [
  'p', 'br', 'b', 'i', 'strong', 'em', 'u',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4',
  'blockquote', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
];
const ALLOWED_ATTRIBUTES = ['class'];

type DomPurifyLike = {
  sanitize: (dirty: string, cfg: Record<string, unknown>) => string;
};

let domPurifyPromise: Promise<DomPurifyLike> | null = null;

function loadDOMPurify(): Promise<DomPurifyLike> {
  domPurifyPromise ??= import('dompurify').then((mod) => (mod.default ?? mod) as unknown as DomPurifyLike);
  return domPurifyPromise;
}

export async function safeSetHTML(el: HTMLElement, rawHtml: string): Promise<void> {
  const elWithSetHtml = el as HTMLElement & {
    setHTML?: (html: string, options?: unknown) => void;
  };

  if (typeof Element !== 'undefined' && 'setHTML' in Element.prototype && typeof elWithSetHtml.setHTML === 'function') {
    elWithSetHtml.setHTML(rawHtml, {
      sanitizer: {
        elements: ALLOWED_ELEMENTS,
        attributes: ALLOWED_ATTRIBUTES,
      },
    });
    return;
  }

  const DOMPurify = await loadDOMPurify();
  el.innerHTML = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [...ALLOWED_ELEMENTS, '#text'],
    ALLOWED_ATTR: ALLOWED_ATTRIBUTES,
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
  });
}
