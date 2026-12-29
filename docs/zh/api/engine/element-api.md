---
overview: true
overviewHeaders: [2]
---

本节旨在介绍目前对前端框架暴露的 [Element PAPI](/guide/spec.html#elementscomponents-element-papi)。包括这些 API 的作用以及能力边界。方便框架开发者以此文档为基础进行开发。同时以此为基础，讨论 Element PAPI 如何进一步迭代。

:::tip 正在接入前端框架？
Element PAPI 提供主线程上的元素创建、更新和事件处理等底层能力。关于框架生命周期、双线程构建（`pluginLynx`）与跨线程通信（`@lynx-js/lynx-runtime`），请参阅 [前端框架接入指南](/guide/ui-framework-integration/)。
:::

## 事件监听与分发

这组接口供框架主线程代码使用。[`enableEventHandleRefactor`](/api/packages/config-rsbuild-plugin/interfaces/Config#enableeventhandlerefactor) 默认为 `false`。要让 `tap` 等页面事件使用本文所述的监听与分发流程，请在页面配置中显式将其设为 `true`。

- [\_\_AddEventListener](./element-api/__AddEventListener.mdx) 注册监听器。
- [\_\_RemoveEventListener](./element-api/__RemoveEventListener.mdx) 移除匹配的监听器。
- [\_\_RemoveEventListeners](./element-api/__RemoveEventListeners.mdx) 清理一个 Element 的事件绑定和监听器。
- [\_\_CreateEvent](./element-api/__CreateEvent.mdx) 创建用于手动分发的事件。
- [\_\_DispatchEvent](./element-api/__DispatchEvent.mdx) 从指定 Element 开始分发事件。
- [\_\_StopPropagation](./element-api/__StopPropagation.mdx) 在当前 Element 的监听器执行后停止传播。
- [\_\_StopImmediatePropagation](./element-api/__StopImmediatePropagation.mdx) 同时跳过当前 Element 尚未执行的监听器。
