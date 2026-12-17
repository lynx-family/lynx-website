import { useLang } from '@rspress/core/runtime';
import styles from './index.module.less';
import { TutorialShowcase } from '../../tutorial-tabs';
import { TrustedBy } from '../trusted-by';
import tiktokLogoBlack from './tiktok-logo-black.svg';
import tiktokLogoWhite from './tiktok-logo-white.svg';
import capcutLogoBlack from './capcut-logo-black.svg';
import capcutLogoWhite from './capcut-logo-white.svg';

const sectionSubtitle = {
  en: 'Powering native experiences for billions',
  zh: '服务数十亿用户的跨端框架',
} as const;

const tryTitle = {
  en: 'Now, try it yourself',
  zh: '现在，轮到你了',
} as const;

const trySubtitle = {
  en: 'Build in minutes with our hands-on tutorials.',
  zh: '跟随教程，几分钟上手',
} as const;

export const ShowCase = ({
  showMarquee = false,
}: {
  showMarquee?: boolean;
}) => {
  const lang = useLang() as 'en' | 'zh';

  return (
    <div className={styles['show-case-frame']}>
      {/* Act 1: Credibility */}
      <div className={styles['section-title']}>
        <span className={`${styles['title-line']} ${styles['title-line-sub']}`}>
          {lang === 'zh' ? '信赖之选' : 'Trusted by'}
        </span>
        <span className={styles['title-line']}>
          <a
            href="https://www.tiktok.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src={tiktokLogoBlack}
              alt="TikTok"
              className={`${styles['tiktok-logo']} ${styles['logo-light']}`}
            />
            <img
              src={tiktokLogoWhite}
              alt="TikTok"
              className={`${styles['tiktok-logo']} ${styles['logo-dark']}`}
            />
          </a>

          <a
            href="https://www.capcut.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src={capcutLogoBlack}
              alt="CapCut"
              className={`${styles['capcut-logo']} ${styles['logo-light']}`}
            />
            <img
              src={capcutLogoWhite}
              alt="CapCut"
              className={`${styles['capcut-logo']} ${styles['logo-dark']}`}
            />
          </a>
        </span>
      </div>
      <p className={styles['section-subtitle']}>{sectionSubtitle[lang]}</p>
      {showMarquee && <TrustedBy />}

      {/* Act 2: Invitation */}
      <div className={styles['try-section']}>
        <div className={styles['try-title']}>{tryTitle[lang]}</div>
        <p className={styles['try-subtitle']}>{trySubtitle[lang]}</p>
      </div>
      <TutorialShowcase className={styles.tutorials} />
    </div>
  );
};
