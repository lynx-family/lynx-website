// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import { useId } from 'react';

import styles from './illustration.module.css';

type Mode = 'sheet' | 'content' | 'close';

const labels = {
  en: {
    foldedStates: ['Folded at 60%', 'Folded fullscreen'],
    unfoldedStates: ['Unfolded card', 'Unfolded fullscreen'],
    folded: 'An attached sheet fills the width of the narrow pane.',
    sheet: 'The panel and its contents stop before the hatched right edge.',
    content:
      'The panel extends under the hatching while the article and controls stop before it.',
    close:
      'The panel and article extend under the hatching. The close button stays to its left.',
  },
  zh: {
    foldedStates: ['折叠 · 60%', '折叠 · 全屏'],
    unfoldedStates: ['展开 · 浮动卡片', '展开 · 全屏'],
    folded: '贴底面板占满窄区域的宽度。',
    sheet: '面板和内容都停在右侧斜线区域之前。',
    content: '面板背景延伸到斜线区域，正文和操作按钮停在斜线区域之前。',
    close: '面板和正文延伸到斜线区域，关闭按钮留在斜线区域左侧。',
  },
};

export function DuoLayoutIllustration({
  mode,
  lang,
}: {
  mode?: Mode;
  lang: keyof typeof labels;
}) {
  const id = useId();
  const copy = labels[lang];

  return (
    <div className={styles.layouts}>
      {(mode ? copy.unfoldedStates : copy.foldedStates).map(
        (caption, index) => {
          const folded = mode === undefined;
          const fullscreen = index === 1;
          const paneLeft = folded ? 53 : 16;
          const paneRight = folded ? 153 : 190;
          const paneTop = 6;
          const paneBottom = 148;
          const safeRight = folded ? paneRight : 150;
          const insetPanel = mode === 'sheet' ? safeRight : paneRight;
          const floating = !folded && !fullscreen;
          const left = paneLeft + (floating ? 10 : 0);
          const right = insetPanel - (floating ? 10 : 0);
          const top = fullscreen ? paneTop : 65;
          const bottom = paneBottom - (floating ? 8 : 0);
          const contentRight =
            mode === 'content' ? Math.min(safeRight, right) : right;
          const closeRight = Math.min(safeRight, right) - 10;
          const bodyWidth = contentRight - left - 20;
          const paneClip = `${id}-pane-${index}`;
          const hatch = `${id}-hatch-${index}`;

          return (
            <figure key={caption} className={styles.layout}>
              <svg
                aria-label={mode ? copy[mode] : copy.folded}
                role="img"
                viewBox="0 0 206 154"
                className={styles.diagram}
              >
                <defs>
                  <clipPath id={paneClip}>
                    <rect
                      x={paneLeft}
                      y={paneTop}
                      width={paneRight - paneLeft}
                      height={paneBottom - paneTop}
                      rx="12"
                    />
                  </clipPath>
                  <pattern
                    id={hatch}
                    width="6"
                    height="6"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M-2 2 2 -2 M0 6 6 0 M4 8 8 4"
                      stroke="var(--rp-c-text-1)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
                <g clipPath={`url(#${paneClip})`}>
                  <rect
                    x={paneLeft}
                    y={paneTop}
                    width={paneRight - paneLeft}
                    height={142}
                    fill="var(--pane)"
                  />
                  <rect
                    x={paneLeft + 13}
                    y="21"
                    width="46"
                    height="4"
                    rx="2"
                    fill="var(--rp-c-text-3)"
                  />
                  <rect
                    x={paneLeft + 13}
                    y="32"
                    width="68"
                    height="4"
                    rx="2"
                    fill="var(--rp-c-divider-light)"
                  />
                  <rect
                    x={left}
                    y={top}
                    width={right - left}
                    height={bottom - top + (folded ? 12 : 0)}
                    rx={fullscreen ? 0 : 11}
                    fill="var(--panel)"
                    stroke="var(--rp-c-brand)"
                  />
                  {!folded && (
                    <>
                      <rect
                        x={safeRight}
                        y={paneTop}
                        width={paneRight - safeRight}
                        height="142"
                        fill="var(--rp-c-text-2)"
                        opacity=".22"
                      />
                      <rect
                        x={safeRight}
                        y={paneTop}
                        width={paneRight - safeRight}
                        height="142"
                        fill={`url(#${hatch})`}
                        opacity=".6"
                      />
                    </>
                  )}
                  <rect
                    x={(left + right) / 2 - 10}
                    y={top + 7}
                    width="20"
                    height="3"
                    rx="1.5"
                    fill="var(--rp-c-text-2)"
                  />
                  <rect
                    x={left + 10}
                    y={top + 20}
                    width={Math.min(bodyWidth * 0.48, closeRight - left - 27)}
                    height="5"
                    rx="2.5"
                    fill="var(--rp-c-text-1)"
                  />
                  <circle
                    cx={closeRight - 5}
                    cy={top + 23}
                    r="6"
                    fill="var(--rp-c-bg)"
                  />
                  <path
                    d={`M${closeRight - 7.5} ${top + 20.5}l5 5m0 -5l-5 5`}
                    stroke="var(--rp-c-text-1)"
                    strokeWidth="1.2"
                  />
                  {[1, 0.84, 0.96, 0.69].map((ratio, line) => (
                    <rect
                      key={ratio}
                      x={left + 10}
                      y={top + 37 + line * 8}
                      width={bodyWidth * ratio}
                      height="3"
                      rx="1.5"
                      fill="var(--rp-c-text-2)"
                    />
                  ))}
                </g>
                <rect
                  x={paneLeft + 0.5}
                  y={paneTop + 0.5}
                  width={paneRight - paneLeft - 1}
                  height="141"
                  rx="12"
                  fill="none"
                  stroke="var(--rp-c-text-3)"
                />
              </svg>
              <figcaption className={styles.caption}>{caption}</figcaption>
            </figure>
          );
        },
      )}
    </div>
  );
}
