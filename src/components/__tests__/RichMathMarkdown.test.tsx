import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  normalizeLatexDelimiters,
  RichMathMarkdown,
} from '../RichMathMarkdown';

describe('normalizeLatexDelimiters', () => {
  it('converts \\(...\\) and \\[...\\] into $...$ and $$...$$ delimiters', () => {
    const input =
      'By Newton law \\(F = ma\\), the acceleration on an incline is \\[a = g\\sin\\theta\\]';
    const out = normalizeLatexDelimiters(input);
    expect(out).toContain('$F = ma$');
    expect(out).toContain('$$\na = g\\sin\\theta\n$$');
  });

  it('preserves inline code spans and fenced code blocks untouched', () => {
    const input = [
      'Inline code `\\(a + b\\)` should remain raw, while \\(v = u + at\\) converts.',
      '```tex',
      '\\[E = mc^2\\]',
      '```',
    ].join('\n');

    const out = normalizeLatexDelimiters(input);
    expect(out).toContain('`\\(a + b\\)`');
    expect(out).toContain('$v = u + at$');
    expect(out).toContain('```tex\n\\[E = mc^2\\]\n```');
  });
});

describe('RichMathMarkdown', () => {
  it('renders offline KaTeX DOM nodes for inline and display equations', () => {
    const { container } = render(
      <RichMathMarkdown content={'Kinetic energy is \\(K = \\frac{1}{2}mv^2\\) and \\[\\vec{F} = m\\vec{a}\\]'} />,
    );

    const wrapper = container.querySelector('.rich-markdown');
    expect(wrapper).toBeInTheDocument();
    const katexNodes = container.querySelectorAll('.katex');
    expect(katexNodes.length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('.katex-display')).toBeInTheDocument();
  });
});
