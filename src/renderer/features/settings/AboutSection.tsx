import { ExternalLink, FolderGit2, Globe } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '../../components/BrandMark';

/*
 * Settings → About: what Paroh is, which version this is, and who made it. The links are plain https
 * links: on the desktop the main process opens them in the system browser, and on the phone Capacitor
 * hands any address outside the app to the browser too.
 */

const AUTHOR = {
  name: 'K S Pankaj',
  initials: 'KP',
  line: 'Built Paroh as a calm home for your days.',
};

/** lucide no longer ships brand logos, so GitHub's and LinkedIn's marks are drawn here. */
function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

const LINKS: { label: string; href: string; icon: ReactNode }[] = [
  { label: 'Portfolio', href: 'https://pankqx.github.io/pankqx/', icon: <Globe size={16} strokeWidth={1.9} aria-hidden="true" /> },
  { label: 'GitHub', href: 'https://github.com/pankqx', icon: <GitHubIcon /> },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/pankqx/', icon: <LinkedInIcon /> },
];

const REPO = 'https://github.com/pankqx/Paroh';

export function AboutSection({ version }: { version?: string }) {
  return (
    <section className="card settings-section about" aria-labelledby="set-about">
      <h2 className="card-title" id="set-about">
        About
      </h2>
      <div className="about-app">
        <BrandMark size={44} />
        <div className="about-app-text">
          <p className="about-app-name">Paroh {version && <span className="about-version">v{version}</span>}</p>
          <p className="small muted">An offline-first journal. Your files, your folder, your pace.</p>
        </div>
        <a className="about-repo" href={REPO} target="_blank" rel="noreferrer">
          <FolderGit2 size={16} strokeWidth={1.9} aria-hidden="true" />
          Source on GitHub
          <ExternalLink size={13} strokeWidth={2} aria-hidden="true" />
        </a>
      </div>

      <div className="about-author">
        <div className="about-avatar" aria-hidden="true">
          {AUTHOR.initials}
        </div>
        <div className="about-author-text">
          <p className="about-made">Made by</p>
          <p className="about-name" id="about-author-name">
            {AUTHOR.name}
          </p>
          <p className="about-line">{AUTHOR.line}</p>
          <ul className="about-links">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a className="about-link" href={l.href} target="_blank" rel="noreferrer">
                  {l.icon}
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
