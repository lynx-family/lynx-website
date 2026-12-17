import { useEffect, useRef } from 'react';
import { useLang } from '@rspress/core/runtime';
import { getVideoMaskTop } from './video-mask';
import showcaseStyles from '../showcase/index.module.less';
import styles from './index.module.less';
// Original inline logo images from https://www.retouchpics.com/ and
// https://hypic.capcut.com/, the product's Chinese and English brands.
import brandAssets from './brand-assets.json';

const brands = {
  zh: {
    ...brandAssets.retouchPics,
    name: '醒图',
    href: 'https://www.retouchpics.com/',
    siteLabel: '醒图官网',
    demoLabel: '醒图专业版产品演示',
  },
  en: {
    ...brandAssets.hypic,
    name: 'Hypic',
    href: 'https://hypic.capcut.com/',
    siteLabel: 'Hypic official website',
    demoLabel: 'Hypic desktop product demo',
  },
};

const demoVideo =
  'https://lf-lynx.tiktok-cdns.com/obj/lynx-artifacts-oss-sg/lynx-website/assets/lynxtron/showcase-h264-1920-2f875067.mp4';

export const LynxtronShowcase = () => {
  const isZh = useLang() === 'zh';
  const brand = isZh ? brands.zh : brands.en;
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let frame = 0;
    let animation = 0;
    const update = (time: number) => {
      video.parentElement?.style.setProperty(
        '--video-mask-top',
        `${getVideoMaskTop(time)}%`,
      );
    };
    const sync = () => update(video.currentTime);
    // Follow decoded frames, not a separate CSS animation clock: buffering,
    // seeking and loop restarts must keep the mask aligned with the video.
    if (typeof video.requestVideoFrameCallback === 'function') {
      const tick: VideoFrameRequestCallback = (_, metadata) => {
        update(metadata.mediaTime);
        frame = video.requestVideoFrameCallback(tick);
      };
      frame = video.requestVideoFrameCallback(tick);
    } else {
      const tick = () => {
        sync();
        animation = requestAnimationFrame(tick);
      };
      animation = requestAnimationFrame(tick);
    }
    sync();
    video.addEventListener('seeked', sync);
    return () => {
      if (frame) video.cancelVideoFrameCallback(frame);
      if (animation) cancelAnimationFrame(animation);
      video.removeEventListener('seeked', sync);
    };
  }, []);

  return (
    <section
      className={`${showcaseStyles['show-case-frame']} ${styles.section}`}
    >
      <h2 className={showcaseStyles['section-title']}>
        <span className={showcaseStyles['title-line-sub']}>
          {isZh ? '信赖之选' : 'Trusted by'}
        </span>
        <a
          className={styles.brand}
          href={brand.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={brand.siteLabel}
        >
          <img
            className={styles.mark}
            src={brand.mark}
            alt=""
            draggable={false}
          />
          <img
            className={styles.wordmark}
            src={brand.wordmark}
            alt={brand.name}
            draggable={false}
          />
        </a>
      </h2>
      <div className={styles.videoStage}>
        <video
          ref={videoRef}
          className={styles.video}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={brand.demoLabel}
        >
          <source src={demoVideo} type="video/mp4" />
          {isZh
            ? '您的浏览器不支持视频播放。'
            : 'Your browser does not support video playback.'}
        </video>
      </div>
    </section>
  );
};
