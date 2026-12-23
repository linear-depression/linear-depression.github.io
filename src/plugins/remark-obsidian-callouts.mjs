import { visit } from 'unist-util-visit';

/**
 * Converts Obsidian callouts in Markdown blockquotes:
 *   > [!definition] Sub-Gaussian Variable
 *   > Content...
 * And collapsible callouts:
 *   > [!proof]- Proof sketch
 *   > Content...
 */
export default function remarkObsidianCallouts() {
  return (tree) => {
    visit(tree, 'blockquote', (node) => {
      if (!node.children || node.children.length === 0) return;
      const first = node.children[0];
      if (first.type !== 'paragraph' || !first.children || first.children.length === 0) return;

      const firstChild = first.children[0];
      if (firstChild.type !== 'text') return;

      const match = firstChild.value.match(/^\[!([a-zA-Z0-9_-]+)\]([+-])?(?:[ \t]+([^\n]*))?(?:\n|$)/);
      if (!match) return;

      const type = match[1].toLowerCase();
      const fold = match[2]; // '-' collapsed, '+' expanded, undefined non-collapsible
      const customTitle = match[3]?.trim();
      const titleText =
        customTitle || type.charAt(0).toUpperCase() + type.slice(1);

      const remainder = firstChild.value.slice(match[0].length);
      if (remainder) {
        firstChild.value = remainder;
      } else {
        first.children.shift();
        if (first.children[0]?.type === 'break') {
          first.children.shift();
        }
      }

      if (first.children.length === 0) {
        node.children.shift();
      }

      if (fold === '-' || fold === '+') {
        node.data = {
          hName: 'details',
          hProperties: {
            className: ['proof-box', `callout-${type}`],
            ...(fold === '+' ? { open: true } : {}),
          },
        };
        node.children = [
          {
            type: 'paragraph',
            data: { hName: 'summary' },
            children: [{ type: 'text', value: titleText }],
          },
          {
            type: 'blockquote',
            data: {
              hName: 'div',
              hProperties: { className: ['proof-body'] },
            },
            children: node.children,
          },
        ];
      } else {
        node.data = {
          hName: 'div',
          hProperties: {
            className: ['callout', `callout-${type}`],
          },
        };
        node.children = [
          {
            type: 'paragraph',
            data: {
              hName: 'p',
              hProperties: { className: ['callout__title'] },
            },
            children: [{ type: 'text', value: titleText }],
          },
          ...node.children,
        ];
      }
    });
  };
}
