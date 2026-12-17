'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { UpdateController, friendlyUpdateError, clampPercent } = require('../electron/updater.cjs');

class FakeUpdater extends EventEmitter {
  constructor() {
    super();
    this.autoDownload = false;
    this.autoInstallOnAppQuit = false;
    this.allowPrerelease = true;
    this.logger = console;
    this.calls = [];
    this.quitCalls = [];
    this.checkResult = { isUpdateAvailable: false };
    this.checkError = null;
  }

  async checkForUpdates() {
    this.calls.push('checkForUpdates');
    if (this.checkError) throw this.checkError;
    return this.checkResult;
  }

  quitAndInstall(...args) {
    this.quitCalls.push(args);
  }
}

function makeApp(version = '1.0.2') {
  return { getVersion: () => version };
}

test('updates are disabled in development and in the portable build', () => {
  for (const options of [
    { isDev: true, expected: 'dev' },
    { isPortable: true, expected: 'portable' },
  ]) {
    const states = [];
    const updater = new FakeUpdater();
    const controller = new UpdateController({
      app: makeApp(),
      autoUpdater: updater,
      isDev: Boolean(options.isDev),
      isPortable: Boolean(options.isPortable),
      onState: (state) => states.push(state),
    });
    controller.start();
    assert.deepEqual(controller.getState(), {
      status: 'disabled',
      currentVersion: '1.0.2',
      reason: options.expected,
    });
    assert.equal(states.length, 1);
    assert.equal(updater.calls.length, 0);
  }
});

test('the installed build configures updates and reports each stage', () => {
  const states = [];
  const updater = new FakeUpdater();
  const controller = new UpdateController({
    app: makeApp(),
    autoUpdater: updater,
    onState: (state) => states.push(state),
  });
  controller.start();
  controller.stop();

  assert.equal(updater.autoDownload, true);
  assert.equal(updater.autoInstallOnAppQuit, true);
  assert.equal(updater.allowPrerelease, false);
  assert.equal(controller.getState().status, 'idle');

  updater.emit('checking-for-update');
  assert.equal(controller.getState().status, 'checking');
  updater.emit('update-available', { version: '1.0.3' });
  assert.deepEqual(controller.getState(), { status: 'available', currentVersion: '1.0.2', version: '1.0.3' });
  updater.emit('download-progress', { percent: 42.6 });
  assert.deepEqual(controller.getState(), {
    status: 'downloading',
    currentVersion: '1.0.2',
    version: '1.0.3',
    percent: 43,
  });
  updater.emit('update-downloaded', { version: '1.0.3' });
  assert.deepEqual(controller.getState(), {
    status: 'downloaded',
    currentVersion: '1.0.2',
    version: '1.0.3',
    percent: 100,
  });

  assert.deepEqual(controller.quitAndInstall(), { installing: true });
  assert.deepEqual(updater.quitCalls, [[true, true]]);
  assert.ok(states.length >= 4);

  updater.emit('update-not-available');
  assert.equal(controller.getState().status, 'up-to-date');
  assert.equal(controller.getState().version, undefined);
});

test('install is refused until an update has downloaded', () => {
  const updater = new FakeUpdater();
  const controller = new UpdateController({ app: makeApp(), autoUpdater: updater });
  controller.start();
  controller.stop();
  assert.throws(() => controller.quitAndInstall(), /No update is ready to install yet/);

  updater.emit('update-downloaded', { version: '1.0.3' });
  controller.quitAndInstall();
  assert.deepEqual(updater.quitCalls, [[true, true]]);
});

test('checks handle errors, auto-download failures and active states', async () => {
  const updater = new FakeUpdater();
  const controller = new UpdateController({ app: makeApp(), autoUpdater: updater });
  controller.start();
  controller.stop();

  // A failed auto-download is reported through the error event and must not reject.
  updater.checkResult = {
    isUpdateAvailable: true,
    downloadPromise: Promise.reject(new Error('download failed')),
  };
  const first = await controller.checkForUpdates({ manual: true });
  assert.equal(first.status, 'checking');
  assert.equal(updater.calls.length, 1);
  await new Promise((resolve) => setImmediate(resolve));

  updater.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED'));
  assert.equal(controller.getState().status, 'error');
  assert.match(controller.getState().message, /internet connection/);

  updater.checkError = new Error('404 latest.yml not found');
  const failed = await controller.checkForUpdates({ manual: true });
  assert.equal(failed.status, 'error');
  assert.match(failed.message, /missing from the latest release/);
  assert.equal(updater.calls.length, 2);

  updater.checkError = null;
  updater.emit('update-downloaded', { version: '1.0.3' });
  const busy = await controller.checkForUpdates({ manual: true });
  assert.equal(busy.status, 'downloaded');
  assert.equal(updater.calls.length, 2);
});

test('an inactive updater leaves the checking state', async () => {
  const updater = new FakeUpdater();
  updater.checkResult = null;
  const controller = new UpdateController({ app: makeApp(), autoUpdater: updater });
  controller.start();
  controller.stop();

  const state = await controller.checkForUpdates({ manual: true });
  assert.deepEqual(state, { status: 'disabled', currentVersion: '1.0.2', reason: 'unavailable' });
});

test('helpers clamp progress and map errors to simple messages', () => {
  assert.equal(clampPercent(undefined), 0);
  assert.equal(clampPercent(-4), 0);
  assert.equal(clampPercent(150), 100);
  assert.equal(clampPercent(33.4), 33);
  assert.match(friendlyUpdateError(new Error('ERR_UPDATER_INVALID_SIGNATURE')), /safety/);
  assert.match(friendlyUpdateError(new Error('ERR_UPDATER_LATEST_VERSION_NOT_FOUND')), /published version/);
  assert.match(friendlyUpdateError(new Error('something odd')), /Try again later/);
});
