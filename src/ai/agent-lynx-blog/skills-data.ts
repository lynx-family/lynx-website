// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import type { SkillCatalog } from './layout';

export const blogSkillsData: SkillCatalog = {
  edition: 'public-blog',
  catalog: {
    en: 'lynx-community/skills \u00b7 Agent Skills',
    zh: 'lynx-community/skills \u00b7 Agent Skills',
  },
  routerUrl: 'https://skills.sh/lynx-community/skills',
  skillBaseUrl: 'https://skills.sh/lynx-community/skills/',
  commands: [
    'skills',
    'trace',
    'recorder',
    'tasm',
    'list-clients',
    'wait-for-client',
    'list-sessions',
    'open',
    'snapshot',
    'screenshot',
    'tap/long-press/scroll',
    'fill/clear',
    'wait/get',
    'get-source-info',
    'get-console',
    'evaluate',
    'inspect',
    'reactlynx',
    'global-switch',
    'app',
    'daemon',
    'cdp',
    'get-sources',
    'take-heap-snapshot',
    'help',
  ],
  skills: [
    {
      name: 'agent-lynx',
      commands: ['skills'],
    },
    {
      name: 'habitat-usage',
      commands: [],
    },
    {
      name: 'lynx-a2ui',
      commands: [],
    },
    {
      name: 'lynx-api-docs',
      commands: [],
    },
    {
      name: 'lynx-check-css-support',
      commands: [],
    },
    {
      name: 'lynx-debug-info-remapping',
      commands: [],
    },
    {
      name: 'lynx-devtool',
      commands: [
        'skills',
        'trace',
        'list-clients',
        'wait-for-client',
        'list-sessions',
        'open',
        'snapshot',
        'screenshot',
        'tap/long-press/scroll',
        'fill/clear',
        'wait/get',
        'get-console',
        'evaluate',
        'inspect',
        'reactlynx',
        'global-switch',
        'app',
        'daemon',
        'cdp',
        'get-sources',
        'take-heap-snapshot',
        'help',
      ],
    },
    {
      name: 'lynx-openui',
      commands: [],
    },
    {
      name: 'lynx-recorder',
      commands: ['recorder'],
    },
    {
      name: 'lynx-recorder-fixture',
      commands: ['recorder', 'list-clients', 'open', 'screenshot'],
    },
    {
      name: 'lynx-tasm-codec',
      commands: ['tasm'],
    },
    {
      name: 'lynx-trace-analysis',
      commands: [],
    },
    {
      name: 'lynx-trace-record',
      commands: [],
    },
    {
      name: 'lynx-typescript',
      commands: [],
    },
    {
      name: 'lynx-ui',
      commands: [],
    },
    {
      name: 'reactlynx-best-practices',
      commands: [],
    },
    {
      name: 'rspeedy-bundle-size',
      commands: [],
    },
    {
      name: 'vanilla-lynx',
      commands: [],
    },
  ],
};
