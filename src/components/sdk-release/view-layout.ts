import { text, type Text } from './messages';
import type { Component, Package } from './model';

const tools = text('Build tooling', '构建工具');
const engine = text('JavaScript engine', 'JavaScript 引擎');
const names: Record<string, Text> = {
  base: text('Base', '基础库'),
  graphics: text('Graphics', '图形'),
  trace: text('Trace', '性能追踪'),
  jssdk: text('JavaScript SDK'),
  jsvm: text('JSVM initializer', 'JSVM 初始化'),
  serviceAPI: text('Service API', '服务接口'),
  service: text('Service pod', 'Service 主包'),
  devtool: text('DevTool'),
  baseDevtool: text('Base DevTool'),
  recorder: text('Recorder', '录制器'),
  xelement: text('Aggregate / parent', '聚合包 / 主包'),
  processor: text('Annotation processor', '注解处理器'),
  primjs: engine,
  svgRenderer: text('SVG renderer', 'SVG 渲染器'),
};
export function inventoryName(id: string, component: Component) {
  return (
    names[id] ??
    text(component.name, component.name.replace(/ Service$/, ' 服务'))
  );
}
export const inventoryGroups: {
  title: Text;
  categories: Component['category'][];
}[] = [
  { title: text('SDK runtime', 'SDK 运行时'), categories: ['runtime'] },
  {
    title: text('Services and developer tools', '服务与开发工具'),
    categories: ['service', 'devtool'],
  },
  { title: text('XElement'), categories: ['element'] },
  { title: tools, categories: ['tool'] },
  {
    title: text('Independently published components', '独立发布的组件'),
    categories: ['engine', 'library'],
  },
];
export const overviewCategories = {
  runtime: text('Core runtime', '核心运行时'),
  service: text('Services', '服务'),
  devtool: text('Developer tools', '开发者工具'),
  tool: tools,
  element: text('XElement'),
  engine,
  library: text('Rendering and text', '渲染与文本'),
} satisfies Record<Component['category'], Text>;

export function cohortLabel(pkg: Package, component: Component) {
  if (['tool', 'engine', 'library'].includes(component.category))
    return undefined;
  if (pkg.platform === 'iOS') return pkg.coordinate;
  if (component.category === 'element') return 'XElement';
  if (
    component.category === 'service' &&
    !['service', 'serviceAPI'].includes(pkg.componentId)
  )
    return 'Services';
  if (
    ['baseDevtool', 'jssdk', 'jsvm'].includes(pkg.componentId) ||
    (pkg.platform === 'HarmonyOS' && pkg.componentId === 'graphics')
  )
    return component.name;
  if (pkg.platform === 'Android' && pkg.componentId === 'devtool')
    return 'DevTool';
  return shortCoordinate(pkg);
}
export const shortCoordinate = (pkg: Package) =>
  pkg.registry === 'mavenCentral'
    ? pkg.coordinate.split(':').pop()!
    : pkg.coordinate;
export function packageDescription(pkg: Package) {
  if (pkg.componentId === 'processor')
    return text(
      'Generates Java code from Lynx annotations at compile time.',
      '编译时根据 Lynx 注解生成 Java 代码。',
    );
  if (
    pkg.componentId === 'autolink' &&
    pkg.publications.every((p) => p.track === 'independent')
  )
    return text('Versioned independently', '独立发版');
}
