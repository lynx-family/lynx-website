import { documentationRemarkPlugins } from '@lynx-js/lynx-doc-transform/parser';

// eslint-mdx loads this module in its worker. Resolve syntax through the shared
// parser package instead of relying on transitive website dependencies.
export default { plugins: documentationRemarkPlugins };
