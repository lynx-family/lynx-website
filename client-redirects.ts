import type { ClientRedirectRule } from './theme/index';

// Rspress serializes global component props as JSON. Pass regex sources, not RegExp objects.
export const clientRedirects: readonly ClientRedirectRule[] = [
  {
    from: /^(\/zh)?\/lynxtron\/api\/@lynx-js\/lynxtron\/Variable\.contextBridge(?:\.html|\.mdx)?\/?$/
      .source,
    to: '$1/lynxtron/api/@lynx-js/lynxtron/context-bridge/Variable.contextBridge',
  },
  {
    from: /^(\/zh)?\/react\/routing\.html$/.source,
    to: '$1/react/routing/react-router',
  },
  {
    from: /^(\/zh)?\/guide\/start\/tutorial-(gallery|product-detail)(?:\.html)?$/
      .source,
    to: '$1/learn/$2',
  },
  {
    from: /^(\/zh)?\/react\/build-time-macros(?:\.html)?$/.source,
    to: '$1/api/react/Documents/Built-in_macros',
  },
  { from: /^(\/zh)?\/lynx-ui(\/.*)?$/.source, to: '$1/ui$2' },
];
