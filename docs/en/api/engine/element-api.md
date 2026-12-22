---
overview: true
overviewHeaders: [2]
---

This section aims to introduce the [Element PAPI](/guide/spec.html#elementscomponents-element-papi) currently exposed to the front-end framework. It includes the functions of these APIs and their capability boundaries. Based on this document, the developers can develop the front-end framework. Additionally, based on this, we will discuss how the Element PAPI can be further iterated.

:::tip Integrating a UI framework?
Element PAPI provides low-level main-thread primitives for creating/updating elements and handling events. For framework lifecycle, dual-thread bundling (`pluginLynx`), and cross-thread messaging (`@lynx-js/lynx-runtime`), see the [UI Framework Integration Guide](/guide/ui-framework-integration/).
:::

## Event listeners and dispatch

These APIs are for framework main-thread code. [`enableEventHandleRefactor`](/api/packages/config-rsbuild-plugin/interfaces/Config#enableeventhandlerefactor) defaults to `false`. Set it explicitly to `true` in the page configuration to use this listener and dispatch flow for page events such as `tap`.

- [\_\_AddEventListener](./element-api/__AddEventListener.mdx) registers a listener.
- [\_\_RemoveEventListener](./element-api/__RemoveEventListener.mdx) removes matching registrations.
- [\_\_RemoveEventListeners](./element-api/__RemoveEventListeners.mdx) clears an Element's event bindings and listeners.
- [\_\_CreateEvent](./element-api/__CreateEvent.mdx) creates an event for manual dispatch.
- [\_\_DispatchEvent](./element-api/__DispatchEvent.mdx) dispatches an event from an Element.
- [\_\_StopPropagation](./element-api/__StopPropagation.mdx) stops propagation after the current Element's listeners run.
- [\_\_StopImmediatePropagation](./element-api/__StopImmediatePropagation.mdx) also skips the remaining listeners on the current Element.
