// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import {
  ArrowLeftRight,
  Layers,
  Monitor,
  Smartphone,
  Terminal,
} from 'lucide-react';
import styles from './daemon-diagram.module.less';

export interface BlogDaemonArchitectureProps {
  locale?: 'en' | 'zh';
}

const labels = {
  en: {
    ariaTitle:
      'Human-agent collaboration architecture across short-lived CLI, persistent Daemon, and CDP',
    caption:
      'Short-lived CLI + Persistent Daemon + CDP: Human-Agent Collaboration & Parallel Calls',
    loop: 'Shared live view · Parallel calls without drops · State preserved across commands',
    hostAria: 'Computer running Agent and developer tools',
    hostZone: 'COMPUTER RUNNING AGENT & DEVELOPER · LOCAL HOST',
    humanTag: 'Human Developer · GUI',
    humanBadge: 'Co-debugging',
    humanTitle: 'DevTool Inspector Panel',
    humanDetailPrefix: 'Open the browser GUI via ',
    humanDetailSuffix: ' to observe the same live page alongside your agent',
    cliStackAria: 'A stack of short-lived agent-lynx CLI processes',
    agentTag: 'AI Agent · Short-lived',
    agentBadge: 'Parallel × N',
    agentTitle: 'agent-lynx CLI (run & exit)',
    agentDetail:
      'Each command exits right after finishing without repeating device handshakes',
    daemonSubtitle: 'Persistent daemon · Owns connections & cached state',
    state1: 'Long-lived device & protocol link',
    state2: 'Element snapshot ref cache',
    state3: 'Component tree & session state',
    bridgeDetail: 'DevTool protocol\nmultiplexed',
    deviceAria: 'Device or desktop target',
    deviceZone: 'DEVICE OR DESKTOP · TARGET',
    appTitle: 'Lynx Host App',
    appDetail: 'Client · Host app process (Android / iOS / Desktop)',
    sessionsLabel: 'Sessions · Running Lynx pages',
    session1: 'Session 1 · Main / Background VM',
    session2: 'Session 2',
    note: 'Device commands wake the local Daemon on demand: short-lived CLI calls can run in parallel, while CDP multiplexing lets the developer GUI and Agent share one device connection without kicking each other off.',
  },
  zh: {
    ariaTitle: '短命 CLI、长命 Daemon 与 CDP 的人机协同架构',
    caption: '短命 CLI + 长命 Daemon + CDP：人机协同与并行工具调用',
    loop: '人机同屏观察 · 并行调用不掉线 · 状态跨命令保持',
    hostAria: '运行 Agent 与开发者的电脑',
    hostZone: '运行 AGENT 与开发者的电脑 · LOCAL HOST',
    humanTag: '人类开发者 · GUI',
    humanBadge: '人机协同',
    humanTitle: 'DevTool Inspector 面板',
    humanDetailPrefix: '通过 ',
    humanDetailSuffix: ' 打开图形界面，与 Agent 同屏查看页面',
    cliStackAria: '一批叠放的短命 agent-lynx CLI 进程',
    agentTag: 'AI Agent · 短命进程',
    agentBadge: '并行 × N',
    agentTitle: 'agent-lynx CLI（随调随退）',
    agentDetail: '每条命令执行完即退出，无需重复建立设备握手',
    daemonSubtitle: '长命守护进程 · 统一维护连接与状态',
    state1: '设备与协议长连接',
    state2: '元素快照引用缓存',
    state3: '组件树与会话状态',
    bridgeDetail: 'DevTool 协议\n单连接复用',
    deviceAria: '设备或桌面',
    deviceZone: '设备或桌面 · TARGET',
    appTitle: 'Lynx 宿主 App',
    appDetail: 'Client · 宿主应用进程（Android / iOS / Desktop）',
    sessionsLabel: 'Sessions · 运行中的 Lynx 页面',
    session1: 'Session 1 · 主线程 / 后台 VM',
    session2: 'Session 2',
    note: '设备命令按需自动唤醒本地 Daemon：短命 CLI 支持并发发起工具调用，CDP 多路复用则让开发者 GUI 与 Agent 共享同一条设备连接，无需反复断连重连。',
  },
};

export function BlogDaemonArchitecture({
  locale = 'en',
}: BlogDaemonArchitectureProps) {
  const copy = labels[locale];
  const markdown = (import.meta as ImportMeta & { env: { SSG_MD?: boolean } })
    .env.SSG_MD;
  if (markdown) {
    return (
      <section>
        <p>
          <strong>{copy.caption}</strong> ({copy.loop})
        </p>
        <ul>
          <li>
            <strong>{copy.humanTitle}:</strong> {copy.humanDetailPrefix}
            <code>agent-lynx inspect</code>
            {copy.humanDetailSuffix}
          </li>
          <li>
            <strong>{copy.agentTitle}:</strong> <code>get-console -w</code>,{' '}
            <code>tap @e15</code>, <code>evaluate</code> — {copy.agentDetail}
          </li>
          <li>
            <strong>agent-lynx daemon:</strong> {copy.daemonSubtitle} (
            <code>CDP / App</code>, <code>@e1 · @e15</code>,{' '}
            <code>@c1 · Session</code>)
          </li>
          <li>
            <strong>{copy.appTitle}:</strong> {copy.appDetail} ({copy.session1},{' '}
            {copy.session2})
          </li>
        </ul>
        <p>{copy.note}</p>
      </section>
    );
  }

  return (
    <figure className={styles.figure} aria-label={copy.ariaTitle}>
      <figcaption className={styles.caption}>
        <span>{copy.caption}</span>
        <span className={styles.loop}>{copy.loop}</span>
      </figcaption>
      <div className={styles.layout}>
        <section className={styles.host} aria-label={copy.hostAria}>
          <div className={styles.zoneLabel}>{copy.hostZone}</div>
          <div className={styles.hostFlow}>
            <div className={styles.callersCol}>
              <div className={styles.callerCard}>
                <div className={styles.actorRow}>
                  <span className={styles.actorTag}>
                    <Monitor
                      className={styles.icon}
                      size={13}
                      aria-hidden="true"
                    />
                    {copy.humanTag}
                  </span>
                  <span className={styles.badge}>{copy.humanBadge}</span>
                </div>
                <div className={styles.titleRow}>
                  <strong>{copy.humanTitle}</strong>
                </div>
                <span className={styles.detail}>
                  {copy.humanDetailPrefix}
                  <code>agent-lynx inspect</code>
                  {copy.humanDetailSuffix}
                </span>
              </div>

              <div
                className={styles.cliStackWrap}
                aria-label={copy.cliStackAria}
              >
                <div className={styles.cliStackBack2} aria-hidden="true" />
                <div className={styles.cliStackBack1} aria-hidden="true" />
                <div className={styles.cliStackFront}>
                  <div className={styles.actorRow}>
                    <span className={styles.actorTag}>
                      <Terminal
                        className={styles.icon}
                        size={13}
                        aria-hidden="true"
                      />
                      {copy.agentTag}
                    </span>
                    <span className={styles.badge}>{copy.agentBadge}</span>
                  </div>
                  <div className={styles.titleRow}>
                    <strong>{copy.agentTitle}</strong>
                  </div>
                  <div className={styles.cmdPills}>
                    <code>get-console -w</code>
                    <code>tap @e15</code>
                    <code>evaluate</code>
                  </div>
                  <span className={styles.detail}>{copy.agentDetail}</span>
                </div>
              </div>
            </div>

            <div className={styles.localConnectors} aria-hidden="true">
              <div className={styles.connItem}>
                <ArrowLeftRight size={19} />
                <span>WS</span>
              </div>
              <div className={styles.connItem}>
                <ArrowLeftRight size={19} />
                <span>HTTP/SSE</span>
              </div>
            </div>

            <div className={`${styles.node} ${styles.daemon}`}>
              <div className={styles.titleRow}>
                <Layers className={styles.icon} size={20} aria-hidden="true" />
                <strong>agent-lynx daemon</strong>
              </div>
              <span className={styles.detail}>{copy.daemonSubtitle}</span>
              <div className={styles.stateList}>
                <div className={styles.stateItem}>
                  <span>{copy.state1}</span>
                  <code>CDP / App</code>
                </div>
                <div className={styles.stateItem}>
                  <span>{copy.state2}</span>
                  <code>@e1 · @e15</code>
                </div>
                <div className={styles.stateItem}>
                  <span>{copy.state3}</span>
                  <code>@c1 · Session</code>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className={styles.bridge}>
          <ArrowLeftRight size={22} aria-hidden="true" />
          <strong>CDP</strong>
          <span>{copy.bridgeDetail}</span>
        </div>

        <section className={styles.device} aria-label={copy.deviceAria}>
          <div className={styles.zoneLabel}>{copy.deviceZone}</div>
          <div className={`${styles.node} ${styles.app}`}>
            <div className={styles.titleRow}>
              <Smartphone
                className={styles.icon}
                size={20}
                aria-hidden="true"
              />
              <strong>{copy.appTitle}</strong>
            </div>
            <span className={styles.detail}>{copy.appDetail}</span>
            <div className={styles.sessions}>
              <span>{copy.sessionsLabel}</span>
              <div>
                <span>{copy.session1}</span>
                <span>{copy.session2}</span>
              </div>
            </div>
          </div>
        </section>
      </div>
      <p className={styles.note}>{copy.note}</p>
    </figure>
  );
}
