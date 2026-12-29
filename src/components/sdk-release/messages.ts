export type Text = { en: string; zh: string };
export type Locale = keyof Text;
export const text = (en: string, zh = en): Text => ({ en, zh });

const en = {
  overview: {
    sdk: 'Lynx SDK modules',
    sdkDescription: 'Runtime, services and tools in this SDK series.',
    independent: 'Independently versioned Lynx components',
    independentDescription:
      'The SDK uses these engines and libraries. Their version numbers follow their own releases.',
  },
  constraints: {
    host: 'Android host declarations',
    hostDetail:
      'Add these dependencies to the app’s build.gradle when using the corresponding feature. The example versions are host choices, not minimum requirements.',
    when: 'When using',
    declare: 'Declare in Gradle',
    example: 'Example version',
    independent: 'SDK dependencies on independently versioned components',
    independentDetail:
      'Versions paired with or required by SDK {patch}. A dash means no constraint is recorded for that platform.',
    consumer: 'SDK module',
    component: 'Dependency',
  },
  variants: {
    label: 'SDK variants',
    formal: 'Formal',
    development: 'Development',
    engine: 'Independently versioned engine',
    selection: 'Optional packages are shown together by version.',
    alignment: 'requires matching versions of',
  },
  artifacts: {
    title: 'Published Artifacts',
    search: 'Search components or packages…',
    component: 'Component',
    platform: 'Platform',
    all: 'All',
    subspecs: 'Subspecs',
    includedIn: 'Built into',
    submission: 'Submitted for publication',
    empty: 'No matching packages.',
    clear: 'Clear search',
    dash: 'A dash means no separate artifact is listed here.',
  },
};

export const messages = {
  en,
  zh: {
    overview: {
      sdk: 'Lynx SDK 模块',
      sdkDescription: '这个 SDK 系列包含的运行时、服务和工具。',
      independent: '独立发版的 Lynx 生态组件',
      independentDescription: 'SDK 使用的引擎与渲染库，各自维护版本号。',
    },
    constraints: {
      host: 'Android 宿主需要声明的依赖',
      hostDetail:
        '使用对应功能时，在应用的 build.gradle 中声明下列依赖。表中版本是宿主接入示例的选值，不是 SDK 要求的最低版本。',
      when: '使用的功能',
      declare: 'Gradle 依赖坐标',
      example: '示例版本',
      independent: 'SDK 与独立生态组件的版本关系',
      independentDetail:
        'SDK {patch} 为各平台搭配或声明的版本。横线表示此处没有收录该平台的约束。',
      consumer: 'SDK 模块',
      component: '依赖组件',
    },
    variants: {
      label: 'SDK 变体',
      formal: '正式版',
      development: '开发版',
      engine: '独立发版的引擎',
      selection: '按版本归组展示，按需选择相应组件。',
      alignment: '要求以下组件同版：',
    },
    artifacts: {
      title: '已发布产物',
      search: '搜索组件或包名…',
      component: '组件',
      platform: '平台',
      all: '全部',
      subspecs: '子规格',
      includedIn: '内置于',
      submission: '已提交发布',
      empty: '没有匹配的包。',
      clear: '清除搜索',
      dash: '横线表示此处未列出独立产物。',
    },
  },
} satisfies Record<Locale, typeof en>;
