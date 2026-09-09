import { memo } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

// Only convert paired TeX delimiters, never the equation itself. Preserve code
// fences/spans and escaped backslashes verbatim; Markdown handles all other syntax.
function mathDelimiters(source: string): string {
  let result = '', index = 0;
  while (index < source.length) {
    if (index === 0 || source[index - 1] === '\n') {
      // Be conservative with indented code/list continuations: retain their
      // notation literally instead of changing an explanatory code sample.
      const indented = /^(?: {4}|\t)[^\n]*(?:\n|$)/.exec(source.slice(index));
      if (indented) { result += indented[0]; index += indented[0].length; continue; }
      const fence = /^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n|$)/.exec(source.slice(index));
      if (fence) {
        const start = index + fence[0].length;
        const end = new RegExp(`^ {0,3}${fence[1]![0]}{${fence[1]!.length},}[ \\t]*(?:\\r?\\n|$)`, 'm').exec(source.slice(start));
        const next = end ? start + end.index + end[0].length : source.length;
        result += source.slice(index, next); index = next; continue;
      }
    }
    if (source[index] === '`') {
      const ticks = /^`+/.exec(source.slice(index))![0];
      const end = source.indexOf(ticks, index + ticks.length);
      const next = end < 0 ? source.length : end + ticks.length;
      result += source.slice(index, next); index = next; continue;
    }
    if (source.slice(index, index + 2) === '\\\\') {
      result += '\\\\'; index += 2; continue;
    }
    if (source[index] === '\\' && (source[index + 1] === '(' || source[index + 1] === '[')) {
      const display = source[index + 1] === '[';
      const end = source.indexOf(display ? '\\]' : '\\)', index + 2);
      if (end >= 0) {
        const equation = source.slice(index + 2, end);
        // Dollar signs would create a different Markdown boundary: leave that
        // uncommon expression literal instead of guessing or repairing it.
        if (!equation.includes('$')) {
          result += display ? `\n\n$$\n${equation}\n$$\n\n` : `$${equation}$`;
          index = end + 2; continue;
        }
      }
    }
    result += source[index++];
  }
  return result;
}

// No raw HTML plugin, active links, external images, trusted TeX or shared macros.
// KaTeX is bounded and fails visibly as literal notation, not executable markup.
const remarkPlugins = [remarkMath];
const rehypePlugins: NonNullable<Parameters<typeof Markdown>[0]['rehypePlugins']> = [
  [rehypeKatex, { trust: false, strict: 'ignore', maxExpand: 200, maxSize: 10, errorColor: '#625175' }],
];
const components: Components = {
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => <span>{alt}</span>,
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h3>{children}</h3>,
  h4: ({ children }) => <h4>{children}</h4>,
  h5: ({ children }) => <h4>{children}</h4>,
  h6: ({ children }) => <h4>{children}</h4>,
  pre: ({ children }) => <pre tabIndex={0} aria-label="Code or notation">{children}</pre>,
};

export default memo(function TutorProse({ children, className = '' }: { children: string; className?: string }) {
  return <div className={`tutor-prose ${className}`}>
    <Markdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={components} urlTransform={() => ''}>
      {mathDelimiters(children)}
    </Markdown>
  </div>;
});
