/**
 * Confines a stylesheet to one or more containers, so a design system can be used on
 * some pages without its tokens, reset and utilities leaking into the rest of the app.
 *
 * Opt in per file with a comment: `@scope-to .my-root, [data-my-portal]`.
 * - tokens declared on the document root move to the container
 * - reset rules (no class or data attribute) get zero specificity, so host components win
 * - everything else is prefixed with the container
 */
const DARK = '.theme-dark';

module.exports = () => ({
  postcssPlugin: 'scope-styles',
  OnceExit(root) {
    let scope;
    root.walkComments((comment) => {
      const match = /^!?\s*@scope-to\s+(.+)$/.exec(comment.text);
      if (match) scope = `:is(${match[1].trim()})`;
    });
    if (!scope) return;

    const scopeSelector = (selector) => {
      const dark = /^(?:\.dark|\[data-fd-palette=["']?dark["']?\])(?=$|\s)\s*(.*)$/.exec(selector);
      if (dark) return `${DARK} ${scope} ${dark[1]}`.trim();
      if (/^(?::root|:host|html|body|\[data-fd-palette=["']?light["']?\])$/.test(selector)) return scope;
      if (/\.[\w\\-]|\[data-/.test(selector)) return `${scope} ${selector}`;
      const [, base, pseudoElement] = /^(.*?)(::[\w-]+(?:\([^)]*\))?)?$/.exec(selector);
      return `:where(${scope} ${base || '*'})${pseudoElement || ''}`;
    };

    root.walkRules((rule) => {
      if (rule.parent.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
      rule.selectors = [...new Set(rule.selectors.map(scopeSelector))];
    });
  },
});
module.exports.postcss = true;
