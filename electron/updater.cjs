'use strict';

const CHECK_DELAY_MS = 6000;
const RECHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const ACTIVE_STATUSES = new Set(['checking', 'available', 'downloading', 'downloaded']);

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function friendlyUpdateError(error) {
  const raw = error && typeof error.message === 'string' ? error.message : '';
  if (/ERR_UPDATER_CHANNEL_FILE_NOT_FOUND|latest\.yml|404/i.test(raw)) {
    return 'The update file is missing from the latest release. Try again later.';
  }
  if (/ERR_UPDATER_INVALID_SIGNATURE/i.test(raw)) {
    return 'The update could not be checked for safety. Download the latest version from GitHub.';
  }
  if (/ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|net::|ERR_INTERNET_DISCONNECTED|network/i.test(raw)) {
    return 'Could not reach the update server. Check your internet connection.';
  }
  if (/ERR_UPDATER_LATEST_VERSION_NOT_FOUND|No published versions/i.test(raw)) {
    return 'No published version was found on GitHub. Try again later.';
  }
  return 'Could not check for updates. Try again later.';
}

/**
 * Checks GitHub Releases for a newer installed build, downloads it in the
 * background, and exposes the state to the screen. The portable .exe and
 * development builds cannot install updates, so they report a disabled state.
 */
class UpdateController {
  constructor({
    app,
    autoUpdater,
    isDev = false,
    isPortable = false,
    onState = () => {},
    checkDelayMs = CHECK_DELAY_MS,
    recheckIntervalMs = RECHECK_INTERVAL_MS,
  }) {
    this.autoUpdater = autoUpdater;
    this.isDev = isDev;
    this.isPortable = isPortable;
    this.onState = onState;
    this.checkDelayMs = checkDelayMs;
    this.recheckIntervalMs = recheckIntervalMs;
    this.currentVersion = app.getVersion();
    this.state = { status: 'idle', currentVersion: this.currentVersion };
    this.initialTimer = null;
    this.repeatTimer = null;
    this.bound = false;
    this.started = false;
  }

  getState() {
    return { ...this.state };
  }

  setState(patch) {
    this.state = { currentVersion: this.currentVersion, ...patch };
    try {
      this.onState(this.getState());
    } catch {
      // The window may already be closed while the app quits.
    }
  }

  start() {
    if (this.started) return;
    this.started = true;

    if (this.isDev) {
      this.setState({ status: 'disabled', reason: 'dev' });
      return;
    }
    if (this.isPortable) {
      this.setState({ status: 'disabled', reason: 'portable' });
      return;
    }
    if (!this.autoUpdater) {
      this.setState({ status: 'disabled', reason: 'unavailable' });
      return;
    }

    this.bind();
    this.autoUpdater.autoDownload = true;
    this.autoUpdater.autoInstallOnAppQuit = true;
    this.autoUpdater.allowPrerelease = false;
    this.autoUpdater.logger = { info() {}, warn() {}, error() {}, debug() {} };

    this.initialTimer = setTimeout(() => {
      void this.checkForUpdates();
    }, this.checkDelayMs);
    this.initialTimer.unref?.();

    this.repeatTimer = setInterval(() => {
      void this.checkForUpdates();
    }, this.recheckIntervalMs);
    this.repeatTimer.unref?.();
  }

  stop() {
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.repeatTimer) clearInterval(this.repeatTimer);
    this.initialTimer = null;
    this.repeatTimer = null;
  }

  bind() {
    if (this.bound) return;
    this.bound = true;
    const updater = this.autoUpdater;

    updater.on('checking-for-update', () => {
      this.setState({ status: 'checking' });
    });
    updater.on('update-available', (info) => {
      this.setState({ status: 'available', version: String(info?.version ?? '') });
    });
    updater.on('download-progress', (progress) => {
      this.setState({
        status: 'downloading',
        version: this.state.version || '',
        percent: clampPercent(progress?.percent),
      });
    });
    updater.on('update-downloaded', (info) => {
      this.setState({
        status: 'downloaded',
        version: String(info?.version ?? this.state.version ?? ''),
        percent: 100,
      });
    });
    updater.on('update-not-available', () => {
      this.setState({ status: 'up-to-date' });
    });
    updater.on('error', (error) => {
      this.setState({ status: 'error', message: friendlyUpdateError(error) });
    });
  }

  async checkForUpdates({ manual = false } = {}) {
    if (this.isDev || this.isPortable || !this.autoUpdater) return this.getState();
    if (ACTIVE_STATUSES.has(this.state.status)) return this.getState();

    if (manual) this.setState({ status: 'checking' });

    try {
      const result = await this.autoUpdater.checkForUpdates();
      if (result == null) {
        // The updater is not active in this build, so do not stay in "checking".
        this.setState({ status: 'disabled', reason: 'unavailable' });
        return this.getState();
      }
      // An auto-download can reject later; the error event carries the details.
      if (result.downloadPromise && typeof result.downloadPromise.catch === 'function') {
        result.downloadPromise.catch(() => undefined);
      }
    } catch (error) {
      if (this.state.status !== 'error') {
        this.setState({ status: 'error', message: friendlyUpdateError(error) });
      }
    }
    return this.getState();
  }

  quitAndInstall() {
    if (!this.autoUpdater || this.state.status !== 'downloaded') {
      throw new Error('No update is ready to install yet.');
    }
    this.autoUpdater.quitAndInstall(true, true);
    return { installing: true };
  }
}

module.exports = {
  UpdateController,
  friendlyUpdateError,
  clampPercent,
  CHECK_DELAY_MS,
  RECHECK_INTERVAL_MS,
};
