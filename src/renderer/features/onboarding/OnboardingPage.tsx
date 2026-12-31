import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { SupportLine } from '../../components/SupportLine';
import { chooseVaultFolder } from '../../hooks/useVault';
import { appShell } from '../../app/shell';

interface Props {
  onDone: () => void;
}

/** First launch: what Paroh is, where the journal will live, and the privacy line, then straight into the app. */
export function OnboardingPage({ onDone }: Props) {
  const [path, setPath] = useState('');
  const mobile = window.paroh.platform === 'mobile';
  const shell = appShell();
  const device = shell === 'ios' ? 'iPhone' : mobile ? 'phone' : 'computer';

  useEffect(() => {
    void window.paroh.vault.info().then((info) => setPath(info.path));
  }, []);

  async function choose() {
    const next = await chooseVaultFolder();
    if (next) setPath(next);
  }

  async function finish() {
    await window.paroh.settings.completeOnboarding();
    onDone();
  }

  return (
    <main className="onboarding">
      <div className="onboarding-card">
        <div className="onboarding-brand">
          <BrandMark size={44} />
          <span className="brand-name">Paroh</span>
        </div>
        <h1 className="onboarding-title">
          A quiet place to write, <span className="italic-accent">that stays yours.</span>
        </h1>
        <p>Every day becomes one plain Markdown file {shell === 'web' ? 'kept in this browser' : `in a folder on this ${device}`}. There is no account and no cloud. If you stop using Paroh, your journal is still right there.</p>
        <section className="onboarding-step" aria-labelledby="onb-folder">
          <h2 className="card-title" id="onb-folder">
            Where should your journal live?
          </h2>
          <code className="vault-path-full">{shell === 'web' ? 'This browser' : path || '…'}</code>
          {mobile ? (
            <p className="small muted">
              {shell === 'web'
                ? 'It’s kept in this browser on this device only. Clearing this site’s data deletes it, so for years of writing use the desktop or phone app.'
                : shell === 'ios'
                  ? 'You can find it in the Files app under On My iPhone › Paroh, to copy or sync to your computer.'
                  : 'It’s in this phone’s Documents folder, so a sync app such as Syncthing can share it with your computer.'}
            </p>
          ) : (
            <div className="settings-actions">
              <button className="btn" onClick={() => void choose()}>
                Choose another folder
              </button>
            </div>
          )}
        </section>
        <SupportLine />
        <button className="btn btn-primary onboarding-start" onClick={() => void finish()} disabled={!path}>
          Start writing
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </main>
  );
}
