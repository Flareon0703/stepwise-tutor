import type { ReactNode } from 'react';
import type { UpdateState } from '../types';

interface UpdatesPanelProps {
  version: string;
  state: UpdateState | null;
  onCheck: () => void;
  onInstall: () => void;
}

function updateStatusText(state: UpdateState | null, version: string): string {
  if (!state) return `StepWise ${version}. Ready for automatic updates.`;
  switch (state.status) {
    case 'disabled':
      if (state.reason === 'portable') {
        return `StepWise ${version}. The portable app cannot install updates itself. Use the Setup installer to get automatic updates.`;
      }
      if (state.reason === 'dev') {
        return `StepWise ${version}. Automatic updates are off in this development build.`;
      }
      return `StepWise ${version}. Automatic updates are not available in this build.`;
    case 'checking':
      return `StepWise ${version}. Checking for updates…`;
    case 'available':
      return `StepWise ${state.version || version} is available. Starting the download…`;
    case 'downloading':
      return `Downloading StepWise ${state.version || version}… ${state.percent ?? 0}%`;
    case 'downloaded':
      return `StepWise ${state.version || version} is ready to install. It installs when you restart.`;
    case 'up-to-date':
      return `StepWise ${version} is up to date.`;
    case 'error':
      return state.message || 'Could not check for updates. Try again later.';
    default:
      return `StepWise ${version}. Updates download in the background and install when you restart.`;
  }
}

function updateActionLabel(state: UpdateState): string {
  if (state.status === 'checking') return 'Checking…';
  if (state.status === 'available') return 'Starting download…';
  if (state.status === 'downloading') return `Downloading ${state.percent ?? 0}%`;
  return 'Check for updates';
}

export function UpdatesPanel({ version, state, onCheck, onInstall }: UpdatesPanelProps) {
  const text = updateStatusText(state, version);
  const busy =
    state?.status === 'checking' || state?.status === 'available' || state?.status === 'downloading';

  let action: ReactNode = null;
  if (state?.status === 'downloaded') {
    action = (
      <button type="button" className="btn btn-primary btn-compact" onClick={onInstall}>
        Restart and install
      </button>
    );
  } else if (state?.status !== 'disabled') {
    action =
      busy && state ? (
        <button type="button" className="btn btn-secondary btn-compact" disabled>
          {updateActionLabel(state)}
        </button>
      ) : (
        <button type="button" className="btn btn-secondary btn-compact" onClick={onCheck}>
          Check for updates
        </button>
      );
  }

  return (
    <div className="updates-panel">
      <div className="updates-panel-copy">
        <span className="field-label">App updates</span>
        <p className="updates-status" role="status">{text}</p>
      </div>
      {action}
    </div>
  );
}
