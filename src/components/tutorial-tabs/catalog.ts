import type { AutoGestureOptions } from '@lynx-js/go-web';

/**
 * The site-level Learn tutorials, in reading order. TutorialTabs and the Learn
 * landing page both read this list, so a new tutorial needs one entry here and
 * its `learn.<slug>` and `learn.<slug>.desc` strings in `i18n.json`.
 */
interface LearnTutorial {
  slug: string;
  /** i18n key of the tutorial title. */
  labelKey: LearnTutorialLabelKey;
  /** i18n key of the one-line summary shown on the Learn landing page. */
  descKey: LearnTutorialDescKey;
  /** Locale-free route of the tutorial's first page. */
  path: string;
  /** What the tutorial produces, as shown by the hero `<Go>` on its page. */
  preview: LearnTutorialPreview;
}

interface LearnTutorialPreview {
  /** Form factor of the result; drives framing on the landing page. */
  device: 'phone' | 'desktop';
  /**
   * Intrinsic size of the result in CSS pixels. Phone examples render at the
   * `<Go>` web preview's 375 × 812 design size; desktop results use the size
   * of their recording.
   */
  width: number;
  height: number;
  /** `<Go example>`; its `example-metadata.json` lists the web bundles. */
  example: string;
  /**
   * `<Go defaultEntryName>`. When that entry has a `webFile`, the landing page
   * renders it live; otherwise it shows `img`.
   */
  entryName: string;
  /** `<Go img>`: the recording shown when no live render is available. */
  img: string;
  /** `<Go autoGesture>`: synthetic touches that demonstrate the example. */
  autoGesture?: AutoGestureOptions;
}

type LearnTutorialLabelKey =
  | 'learn.gallery'
  | 'learn.product-detail'
  | 'learn.lynxtron-browser';
type LearnTutorialDescKey = `${LearnTutorialLabelKey}.desc`;

const ASSETS =
  'https://lf-lynx.tiktok-cdns.com/obj/lynx-artifacts-oss-sg/lynx-website/assets';

// Mirrors `swipeDemo` on the product-detail page: walk the carousel to its last
// image and back so a mouse reader sees it move.
const swipeDemo: AutoGestureOptions = {
  loop: true,
  startDelayMs: 1400,
  steps: [
    {
      path: [
        { x: 0.98, y: 0.3 },
        { x: -0.02, y: 0.3 },
      ],
      iterations: 7,
      durationMs: 520,
      restMs: 2600,
    },
    {
      path: [
        { x: 0.02, y: 0.3 },
        { x: 1.02, y: 0.3 },
      ],
      iterations: 7,
      durationMs: 520,
      restMs: 2600,
    },
  ],
};

const LEARN_TUTORIALS: readonly LearnTutorial[] = [
  {
    slug: 'gallery',
    labelKey: 'learn.gallery',
    descKey: 'learn.gallery.desc',
    path: '/learn/gallery',
    preview: {
      device: 'phone',
      width: 375,
      height: 812,
      example: 'gallery',
      entryName: 'GalleryComplete',
      img: `${ASSETS}/galleryComplete.gif`,
    },
  },
  {
    slug: 'product-detail',
    labelKey: 'learn.product-detail',
    descKey: 'learn.product-detail.desc',
    path: '/learn/product-detail',
    preview: {
      device: 'phone',
      width: 375,
      height: 812,
      example: 'swiper',
      entryName: 'Swiper',
      img: `${ASSETS}/doc/tutorial/Swiper/Swiper.webp`,
      autoGesture: swipeDemo,
    },
  },
  {
    slug: 'lynxtron-browser',
    labelKey: 'learn.lynxtron-browser',
    descKey: 'learn.lynxtron-browser.desc',
    path: '/lynxtron/learn/introduction_to_browser',
    preview: {
      device: 'desktop',
      width: 800,
      height: 542,
      example: 'browser',
      entryName: 'main',
      img: `${ASSETS}/lynxtron/browser-demo.gif`,
    },
  },
];

export { LEARN_TUTORIALS };
export type {
  LearnTutorial,
  LearnTutorialPreview,
  LearnTutorialLabelKey,
  LearnTutorialDescKey,
};
