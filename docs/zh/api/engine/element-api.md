---
overview: true
overviewHeaders: [2]
---

本节旨在介绍目前对前端框架暴露的 [Element PAPI](/guide/spec.html#elementscomponents-element-papi)。包括这些 API 的作用以及能力边界。方便框架开发者以此文档为基础进行开发。同时以此为基础，讨论 Element PAPI 如何进一步迭代。

## 事件监听器清理

清理单个 Element 拥有的全部监听器、在事件分发中清理的行为及相关监听器 API，见 [\_\_RemoveEventListeners](./element-api/__RemoveEventListeners.mdx)。
