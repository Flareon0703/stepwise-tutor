import type { UpdateState } from '../types';
import { IconSpark } from './Icons';

interface UpdateBannerProps {
  state: UpdateState;
  onInstall: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ state, onInstall, onDismiss }: UpdateBannerProps) {
  if (state.status !== 'available' && state.status !== 'downloading' && state.status !== 'downloaded') {
    return null;
  }

  const ready = state.status === 'downloaded';
  const versionLabel = state.version ? ` ${state.version}` : '';
  const percent = state.percent ?? 0;
  const meterWidth = state.status === 'downloading' ? percent : state.status === 'available' ? 6 : 100;

  return (
    <div className={`update-banner ${ready ? 'is-ready' : ''}`} role="status" aria-live="polite">
      <div className="update-banner-inner">
        <span className="update-banner-icon">
          {ready ? <IconSpark size={17} /> : <span className="spinner dark small" />}
        </span>
        <p className="update-banner-text">
          {ready ? (
            <>
              <strong>Update ready.</strong> StepWise{versionLabel} will install when you restart.
            </>
          ) : state.status === 'downloading' ? (
            <>
              Downloading StepWise{versionLabel}… <strong>{percent}%</strong>
            </>
          ) : (
            <>StepWise{versionLabel} is available. Starting the download…</>
          )}
        </p>
        {ready ? (
          <div className="update-banner-actions">
            <button type="button" className="btn btn-primary btn-compact" onClick={onInstall}>
              Restart and install
            </button>
            <button type="button" className="update-later" onClick={onDismiss}>
              Later
            </button>
          </div>
        ) : (
          <span className="update-meter" aria-hidden="true">
            <span className="update-meter-fill" style={{ width: `${meterWidth}%` }} />
          </span>
        )}
      </div>
    </div>
  );
}
