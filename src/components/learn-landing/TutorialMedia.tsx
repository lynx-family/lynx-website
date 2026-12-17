import { useEffect, useRef, useState } from 'react';
import { withBase } from '@rspress/core/runtime';
import { playAutoGesture } from '@lynx-js/go-web';
import type { AutoGestureHandle } from '@lynx-js/go-web';
import type { LearnTutorialPreview } from '../tutorial-tabs/catalog';
import styles from './TutorialMedia.module.scss';

/** What a tile ends up showing; `pending` until it nears the viewport. */
type MediaKind = 'pending' | 'live' | 'recording';

interface TutorialMediaProps {
  preview: LearnTutorialPreview;
  /** Accessible description of the result. */
  label: string;
  onKindChange?: (kind: MediaKind) => void;
}

interface ExampleMetadata {
  templateFiles?: Array<{ name: string; webFile?: string }>;
}

const EXAMPLE_BASE = '/lynx-examples';
// Start work a little before a tile scrolls in, so it is ready on arrival.
const NEAR_VIEWPORT = '320px 0px';
const RENDER_TIMEOUT_MS = 20000;
// The page root appears before lists lay out their first frame; wait a beat
// so the fade-in reveals a composed screen.
const SETTLE_MS = 600;

const metadataCache = new Map<string, Promise<ExampleMetadata | null>>();

function loadMetadata(example: string) {
  let pending = metadataCache.get(example);
  if (!pending) {
    pending = fetch(
      withBase(`${EXAMPLE_BASE}/${example}/example-metadata.json`),
    )
      .then((res) => (res.ok ? (res.json() as Promise<ExampleMetadata>) : null))
      .catch(() => null);
    metadataCache.set(example, pending);
  }
  return pending;
}

async function resolveWebBundle(preview: LearnTutorialPreview) {
  const metadata = await loadMetadata(preview.example);
  const entry = metadata?.templateFiles?.find(
    (file) => file.name === preview.entryName,
  );
  return entry?.webFile
    ? withBase(`${EXAMPLE_BASE}/${preview.example}/${entry.webFile}`)
    : null;
}

let runtime: Promise<unknown> | null = null;
function ensureRuntime() {
  return (runtime ??= import('@lynx-js/web-core/client'));
}

/**
 * Makes a list item report its unscaled size to Lynx for Web's waterfall list.
 *
 * The waterfall positions items from `getBoundingClientRect()`, which includes
 * the scale this host applies to the whole view, while the items themselves lay
 * out unscaled, so the list stacks them by their shrunken heights and they
 * overlap. Dividing by the current scale restores the layout size. Drop this
 * once `@lynx-js/web-elements` measures items by their layout size.
 */
function reportUnscaledSize(item: Element, getScale: () => number) {
  Object.defineProperty(item, 'getBoundingClientRect', {
    configurable: true,
    value(this: Element) {
      const rect = Element.prototype.getBoundingClientRect.call(this);
      const scale = getScale();
      if (!scale || scale === 1) return rect;
      return new DOMRect(
        rect.x,
        rect.y,
        rect.width / scale,
        rect.height / scale,
      );
    },
  });
}

function watchListItems(root: ShadowRoot, getScale: () => number) {
  const patch = (node: Node) => {
    if (node instanceof Element && node.localName === 'list-item') {
      reportUnscaledSize(node, getScale);
    }
    if (node instanceof Element || node instanceof DocumentFragment) {
      node
        .querySelectorAll('list-item')
        .forEach((item) => reportUnscaledSize(item, getScale));
    }
  };
  patch(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(patch);
  });
  observer.observe(root, { childList: true, subtree: true });
  return observer;
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Shows what a tutorial builds. When the tutorial's example ships a web bundle
 * for the entry its page previews, the tile runs it live in a `<lynx-view>`;
 * otherwise, or if the live render fails, it plays the recording the page's
 * `<Go>` uses. Nothing loads until the tile nears the viewport.
 *
 * The media fills its parent, which owns the size and aspect ratio.
 */
function TutorialMedia({ preview, label, onKindChange }: TutorialMediaProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [kind, setKind] = useState<MediaKind>('pending');
  const [liveSrc, setLiveSrc] = useState<string | null>(null);

  useEffect(() => {
    onKindChange?.(kind);
  }, [kind, onKindChange]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: NEAR_VIEWPORT },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    void resolveWebBundle(preview).then((src) => {
      if (cancelled) return;
      if (src) setLiveSrc(src);
      else setKind('recording');
    });
    return () => {
      cancelled = true;
    };
  }, [near, preview]);

  return (
    <div
      ref={rootRef}
      className={styles.media}
      data-kind={kind}
      role="img"
      aria-label={label}
    >
      {kind !== 'recording' && <div className={styles.placeholder} />}
      {liveSrc && kind !== 'recording' && (
        <LiveLynxView
          src={liveSrc}
          preview={preview}
          onRendered={() => setKind('live')}
          onFailed={() => setKind('recording')}
        />
      )}
      {kind === 'recording' && (
        <img
          className={styles.recording}
          src={preview.img}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
    </div>
  );
}

interface LiveLynxViewProps {
  src: string;
  preview: LearnTutorialPreview;
  onRendered: () => void;
  onFailed: () => void;
}

/**
 * A chrome-free `<lynx-view>` laid out at the example's design size and scaled
 * to its container, so every tile shows the same composition at any width.
 */
function LiveLynxView({
  src,
  preview,
  onRendered,
  onFailed,
}: LiveLynxViewProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const scaleRef = useRef(0);
  scaleRef.current = scale;
  const [rendered, setRendered] = useState(false);
  const [view, setView] = useState<HTMLElement | null>(null);
  const callbacks = useRef({ onRendered, onFailed });
  callbacks.current = { onRendered, onFailed };
  const { width, height, autoGesture } = preview;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    // Cover the box: callers give it the design aspect ratio, so this is an
    // exact fit, and a rounding mismatch crops a pixel instead of a gap.
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.contentRect;
      setScale(Math.max(box.width / width, box.height / height));
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [width, height]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let disposed = false;
    let element: HTMLElement | null = null;
    let poll = 0;
    let settle = 0;
    let items: MutationObserver | null = null;
    const fail = () => {
      if (!disposed) callbacks.current.onFailed();
    };

    ensureRuntime()
      .then(() => {
        if (disposed) return;
        const pixelRatio = window.devicePixelRatio || 1;
        element = document.createElement('lynx-view');
        Object.assign(element, {
          browserConfig: {
            pixelWidth: Math.round(width * pixelRatio),
            pixelHeight: Math.round(height * pixelRatio),
            pixelRatio,
          },
        });
        element.setAttribute('transform-vh', 'true');
        element.setAttribute('transform-vw', 'true');
        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
        element.addEventListener('error', fail);
        element.setAttribute('url', src);
        stage.firstElementChild?.appendChild(element);
        setView(element);

        // web-core paints into a shadow root it creates asynchronously; the
        // page root appears once the bundle has rendered.
        const startedAt = performance.now();
        poll = window.setInterval(() => {
          const root = element?.shadowRoot;
          if (root && !items) {
            items = watchListItems(root, () => scaleRef.current);
          }
          const page = root?.querySelector('[part="page"], [lynx-tag="page"]');
          if (page) {
            window.clearInterval(poll);
            settle = window.setTimeout(() => {
              setRendered(true);
              callbacks.current.onRendered();
            }, SETTLE_MS);
          } else if (performance.now() - startedAt > RENDER_TIMEOUT_MS) {
            window.clearInterval(poll);
            fail();
          }
        }, 120);
      })
      .catch(fail);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.clearTimeout(settle);
      items?.disconnect();
      element?.removeEventListener('error', fail);
      element?.remove();
      setView(null);
    };
  }, [src, width, height]);

  // Gesture playback aims with elementFromPoint, so it only works on screen.
  useEffect(() => {
    if (!autoGesture || !rendered || !view || prefersReducedMotion()) return;
    let playback: AutoGestureHandle | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          playback ??= playAutoGesture(view, autoGesture);
        } else {
          playback?.stop();
          playback = null;
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(view);
    return () => {
      observer.disconnect();
      playback?.stop();
    };
  }, [autoGesture, rendered, view]);

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-rendered={rendered || undefined}
    >
      <div
        className={styles.canvas}
        style={{ width, height, transform: `scale(${scale})` }}
      />
    </div>
  );
}

export { TutorialMedia };
export type { MediaKind, TutorialMediaProps };
