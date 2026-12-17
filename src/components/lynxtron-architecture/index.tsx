import { useLang } from '@rspress/core/runtime';
import { useId } from 'react';
import styles from './index.module.scss';

type Kind = 'carry' | 'change' | 'move';

const strings = {
  en: {
    label:
      'Electron and Lynxtron side by side: which parts carry over, which change, and where the work of the Electron renderer process goes in Lynxtron.',
    legend: {
      carry: 'Carries over',
      change: 'Changes',
      move: 'Moves out of the renderer process',
    },
    electron: 'Electron',
    lynxtron: 'Lynxtron',
    mainProcess: 'Main process',
    rendererProcess: 'Renderer process',
    oneProcess: 'One process',
    mainThread: 'Main thread',
    onePerApp: 'one per app',
    backgroundThread: 'Lynx background thread',
    nodeApis: 'Node.js main-process APIs',
    eNodeApis: 'app · Menu · Tray · dialog',
    lNodeApis: 'the same APIs as Electron',
    eWindowNote: 'loads HTML · has webContents',
    lWindowNote: 'loads a Lynx bundle, not HTML',
    chromium: 'Chromium rendering',
    chromiumNote: 'DOM · input · layout · paint',
    preload: 'Preload script',
    ePreloadNote: 'exposes Node.js APIs to the page',
    lPreloadNote: 'exposes allowlisted Node.js APIs',
    pageJs: 'Page JavaScript',
    pageJsNote: 'app logic',
    lynxRendering: 'Lynx rendering',
    lynxRenderingNote: 'MTS · input · layout · rendering',
    bts: 'Lynx BTS context',
    btsNote: 'app logic · isolated per window',
  },
  zh: {
    label:
      'Electron 与 Lynxtron 对照：哪些部分沿用，哪些部分改变，以及 Electron 渲染进程的工作在 Lynxtron 中分别去了哪里。',
    legend: {
      carry: '沿用',
      change: '改变',
      move: '移出渲染进程',
    },
    electron: 'Electron',
    lynxtron: 'Lynxtron',
    mainProcess: '主进程',
    rendererProcess: '渲染进程',
    oneProcess: '单一进程',
    mainThread: '主线程',
    onePerApp: '每个应用一个',
    backgroundThread: 'Lynx 后台线程',
    nodeApis: 'Node.js 主进程 API',
    eNodeApis: 'app · Menu · Tray · dialog',
    lNodeApis: '与 Electron 相同的 API',
    eWindowNote: '加载 HTML · 提供 webContents',
    lWindowNote: '加载 Lynx bundle 而非 HTML',
    chromium: 'Chromium 渲染',
    chromiumNote: 'DOM · 输入 · 布局 · 绘制',
    preload: 'Preload script',
    ePreloadNote: '向页面暴露 Node.js API',
    lPreloadNote: '暴露白名单内的 Node.js API',
    pageJs: '页面 JavaScript',
    pageJsNote: '应用逻辑',
    lynxRendering: 'Lynx 渲染',
    lynxRenderingNote: 'MTS · 输入 · 布局 · 渲染',
    bts: 'Lynx BTS 上下文',
    btsNote: '应用逻辑 · 每个窗口相互隔离',
  },
};

const EX = 24;
const LX = 436;
const CW = 300;
const EB = 40;
const LB = 468;
const EBW = 268;
const LBW = 236;

function Container({
  x,
  y,
  w,
  h,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx="8"
      className={styles.container}
    />
  );
}

function Box({
  x,
  y,
  w,
  kind,
  title,
  note,
}: {
  x: number;
  y: number;
  w: number;
  kind: Kind;
  title: string;
  note: string;
}) {
  return (
    <g className={styles[kind]}>
      <rect x={x} y={y} width={w} height="56" rx="8" className={styles.box} />
      <text x={x + 12} y={y + 24} fontWeight="600" className={styles.ink}>
        {title}
      </text>
      <text x={x + 12} y={y + 40} fontSize="11.5" className={styles.ink}>
        {note}
      </text>
    </g>
  );
}

/**
 * Lynx as one shape across the thread boundary: its main-thread part renders
 * and its background-thread part runs the app logic. A band on the right joins
 * the two, leaving room on the left for the background thread's title.
 */
function LynxSpan({
  x,
  w,
  label,
  top,
  bottom,
}: {
  x: number;
  w: number;
  label: string;
  top: { y: number; title: string; note: string };
  bottom: { y: number; title: string; note: string };
}) {
  const r = 8;
  const right = x + w;
  const band = right - 28;
  const topEnd = top.y + 56;
  const end = bottom.y + 56;
  const outline = [
    `M${x + r} ${top.y}H${right - r}Q${right} ${top.y} ${right} ${top.y + r}`,
    `V${end - r}Q${right} ${end} ${right - r} ${end}H${x + r}`,
    `Q${x} ${end} ${x} ${end - r}V${bottom.y + r}Q${x} ${bottom.y} ${x + r} ${bottom.y}`,
    `H${band}V${topEnd}H${x + r}Q${x} ${topEnd} ${x} ${topEnd - r}`,
    `V${top.y + r}Q${x} ${top.y} ${x + r} ${top.y}Z`,
  ].join('');
  const bandMid = (topEnd + bottom.y) / 2;
  return (
    <g className={styles.move}>
      <path d={outline} className={styles.box} />
      <text
        x={band + 14}
        y={bandMid}
        transform={`rotate(-90 ${band + 14} ${bandMid})`}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="11.5"
        fontWeight="600"
        className={styles.ink}
      >
        {label}
      </text>
      {[top, bottom].map(({ y, title, note }) => (
        <g key={title}>
          <text x={x + 12} y={y + 24} fontWeight="600" className={styles.ink}>
            {title}
          </text>
          <text x={x + 12} y={y + 40} fontSize="11.5" className={styles.ink}>
            {note}
          </text>
        </g>
      ))}
    </g>
  );
}

function GroupTitle({
  x,
  right,
  y,
  title,
  note,
}: {
  x: number;
  right: number;
  y: number;
  title: string;
  note?: string;
}) {
  return (
    <>
      <text x={x} y={y} fontWeight="600" className={styles.ink}>
        {title}
      </text>
      {note && (
        <text
          x={right}
          y={y}
          textAnchor="end"
          fontSize="11.5"
          className={styles.quiet}
        >
          {note}
        </text>
      )}
    </>
  );
}

/**
 * Electron-to-Lynxtron architecture diagram for the Lynxtron launch post.
 * Colors follow the site theme, so it reads in light and dark mode.
 */
export function LynxtronArchitecture() {
  const t = useLang() === 'zh' ? strings.zh : strings.en;
  const id = useId().replace(/:/g, '');
  const marker = (kind: Kind) => `${id}-${kind}`;
  const kinds: Kind[] = ['carry', 'change', 'move'];
  const arrows: { d: string; kind: Kind }[] = [
    { d: 'M312 220H464', kind: 'carry' },
    { d: 'M312 284H464', kind: 'change' },
    { d: 'M312 412L464 348', kind: 'move' },
    { d: 'M312 476L464 468', kind: 'move' },
    { d: 'M312 540L464 532', kind: 'carry' },
  ];
  const legendX = { carry: 24, change: 150, move: 260 };

  return (
    // Focusable so keyboard users can scroll the diagram on narrow screens.
    <figure className={styles.figure} tabIndex={0} aria-label={t.label}>
      <svg
        viewBox="0 0 760 600"
        role="img"
        aria-label={t.label}
        fontSize="13"
        className={styles.svg}
      >
        <defs>
          {kinds.map((kind) => (
            <marker
              key={kind}
              id={marker(kind)}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
              className={styles[kind]}
            >
              <path d="M0 0L10 5L0 10z" className={styles.head} />
            </marker>
          ))}
        </defs>

        {kinds.map((kind) => (
          <g key={kind} className={styles[kind]}>
            <rect
              x={legendX[kind]}
              y="24"
              width="12"
              height="12"
              rx="3"
              className={styles.box}
            />
            <text
              x={legendX[kind] + 18}
              y="34"
              fontSize="11.5"
              className={styles.ink}
            >
              {t.legend[kind]}
            </text>
          </g>
        ))}

        <text
          x={EX + CW / 2}
          y="96"
          textAnchor="middle"
          fontWeight="600"
          className={styles.ink}
        >
          {t.electron}
        </text>
        <text
          x={LX + CW / 2}
          y="96"
          textAnchor="middle"
          fontWeight="600"
          className={styles.ink}
        >
          {t.lynxtron}
        </text>

        <Container x={EX} y={160} w={CW} h={168} />
        <GroupTitle
          x={EX + 16}
          right={EX + CW - 16}
          y={182}
          title={t.mainProcess}
          note="Node.js"
        />
        <Box
          x={EB}
          y={192}
          w={EBW}
          kind="carry"
          title={t.nodeApis}
          note={t.eNodeApis}
        />
        <Box
          x={EB}
          y={256}
          w={EBW}
          kind="change"
          title="BrowserWindow"
          note={t.eWindowNote}
        />

        <Container x={EX} y={352} w={CW} h={232} />
        <GroupTitle
          x={EX + 16}
          right={EX + CW - 16}
          y={374}
          title={t.rendererProcess}
          note="Chromium"
        />
        <Box
          x={EB}
          y={384}
          w={EBW}
          kind="move"
          title={t.chromium}
          note={t.chromiumNote}
        />
        <Box
          x={EB}
          y={448}
          w={EBW}
          kind="move"
          title={t.pageJs}
          note={t.pageJsNote}
        />
        <Box
          x={EB}
          y={512}
          w={EBW}
          kind="carry"
          title={t.preload}
          note={t.ePreloadNote}
        />

        <Container x={LX} y={112} w={CW} h={472} />
        <GroupTitle
          x={LX + 16}
          right={LX + CW - 16}
          y={134}
          title={t.oneProcess}
        />

        <Container x={LX + 16} y={160} w={CW - 32} h={232} />
        <GroupTitle
          x={LX + 32}
          right={LX + CW - 32}
          y={182}
          title={t.mainThread}
          note={t.onePerApp}
        />
        <Box
          x={LB}
          y={192}
          w={LBW}
          kind="carry"
          title={t.nodeApis}
          note={t.lNodeApis}
        />
        <Box
          x={LB}
          y={256}
          w={LBW}
          kind="change"
          title="LynxWindow"
          note={t.lWindowNote}
        />

        <Container x={LX + 16} y={408} w={CW - 32} h={160} />
        <GroupTitle
          x={LX + 32}
          right={LX + CW - 32}
          y={430}
          title={t.backgroundThread}
        />
        <LynxSpan
          x={LB}
          w={LBW}
          label="Lynx"
          top={{ y: 320, title: t.lynxRendering, note: t.lynxRenderingNote }}
          bottom={{ y: 440, title: t.bts, note: t.btsNote }}
        />
        <Box
          x={LB}
          y={504}
          w={LBW}
          kind="carry"
          title={t.preload}
          note={t.lPreloadNote}
        />

        {arrows.map(({ d, kind }) => (
          <path
            key={d}
            d={d}
            className={`${styles[kind]} ${styles.arrow}`}
            markerEnd={`url(#${marker(kind)})`}
          />
        ))}
      </svg>
    </figure>
  );
}
