import {
  app,
  BrowserWindow,
  ipcMain,
  powerMonitor,
  screen,
  type Point,
  type Rectangle,
} from 'electron';
import { join } from 'node:path';
import { hostPorts } from '../../core/ports';
import { implement } from '../../core/protocol/contract';
import { createCompanionService } from '../../modules/companion';
import { companionContract } from '../../modules/companion/contract';
import { hasConsented, openAtLogin, setOpenAtLogin } from '../../modules/settings';
import { getTodoState, saveTodo } from '../../modules/todo';
import {
  companionCare,
  companionCareAction,
  companionContribution,
  companionContributionScope,
  companionLessons,
} from '../modules';
import { companionBounds, petWindowSize } from './companion-geometry';
import { checkWorkspaceSender } from './window';

export function createCompanionWindow(
  workspace: () => BrowserWindow | undefined,
  reveal: (owner: BrowserWindow) => void,
  quitting: () => boolean,
) {
  let window: BrowserWindow | undefined;
  let expanded = false;
  let frame: Rectangle | undefined;
  let ready = false;
  let closed = false;
  let drag: { cursor: Point; origin: Rectangle; timer?: NodeJS.Timeout } | undefined;
  const paused = new Set<'suspend' | 'lock'>();
  const service = createCompanionService({
    db: hostPorts().database(),
    now: Date.now,
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    lessons: (rangeStart, rangeEnd) => companionLessons({ rangeStart, rangeEnd }),
    todos: () => getTodoState().items,
    publish,
  });
  const stopService = service.start();
  const state = () => {
    const snapshot = service.snapshot(expanded, openAtLogin());
    return {
      ...snapshot,
      contributionScope: snapshot.visible ? companionContributionScope() : undefined,
    };
  };

  function publish() {
    if (ready && window && !window.isDestroyed())
      window.webContents.send('companion:update', state());
  }

  function area() {
    const anchor = service.store.position();
    return (
      anchor
        ? screen.getDisplayMatching({
            ...anchor,
            ...petWindowSize(service.prefs().size),
          })
        : screen.getPrimaryDisplay()
    ).workArea;
  }

  function layout() {
    if (!window || window.isDestroyed()) return;
    const prefs = service.prefs();
    frame = companionBounds(area(), service.store.position(), prefs.size, expanded);
    window.setBounds(frame);
    window.setAlwaysOnTop(prefs.alwaysOnTop);
    window.setOpacity(prefs.opacity / 100);
  }

  function setPanel(open: boolean) {
    if (!window || !ready) return;
    stopDrag(true);
    expanded = open;
    layout();
    window.setFocusable(open);
    if (open) {
      service.refresh();
      window.focus();
    } else {
      if (window.isFocused()) window.blur();
      window.showInactive();
    }
    publish();
  }

  function hide() {
    stopDrag(true);
    expanded = false;
    service.hide();
    window?.hide();
    publish();
  }

  function progressDrag() {
    if (!drag?.timer || !window?.isVisible()) return;
    const point = screen.getCursorScreenPoint();
    const anchor = {
      x: drag.origin.x + point.x - drag.cursor.x,
      y: drag.origin.y + point.y - drag.cursor.y,
    };
    const size = service.prefs().size;
    const monitor = screen.getDisplayNearestPoint(point).workArea;
    const bounds = companionBounds(monitor, anchor, size, false);
    if (frame?.x === bounds.x && frame.y === bounds.y) return;
    frame = bounds;
    window.setBounds(bounds);
  }

  function stopDrag(save: boolean) {
    if (!drag) return;
    if (drag.timer) {
      if (save) progressDrag();
      clearInterval(drag.timer);
      if (frame) service.store.setPosition({ x: frame.x, y: frame.y });
    }
    drag = undefined;
  }

  async function show(open = false) {
    if (closed || !hasConsented()) return false;
    if (!window) {
      const next = new BrowserWindow({
        ...companionBounds(area(), service.store.position(), service.prefs().size, false),
        title: 'Dela 桌面伙伴',
        frame: false,
        transparent: true,
        show: false,
        backgroundColor: '#00000000',
        resizable: false,
        hasShadow: false,
        focusable: false,
        skipTaskbar: true,
        maximizable: false,
        fullscreenable: false,
        minimizable: false,
        webPreferences: {
          preload: join(__dirname, '../preload/index.cjs'),
          additionalArguments: ['--dela-companion'],
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          partition: 'dela-companion',
        },
      });
      window = next;
      next.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) =>
        callback(false),
      );
      next.webContents.session.setPermissionCheckHandler(() => false);
      next.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      next.webContents.on('will-navigate', (event) => event.preventDefault());
      next.on('close', (event) => {
        if (closed || quitting()) return;
        event.preventDefault();
        hide();
      });
      next.on('closed', () => {
        stopDrag(false);
        window = undefined;
        ready = false;
        hide();
      });
      next.webContents.on('render-process-gone', () => {
        if (!next.isDestroyed()) next.destroy();
      });
      next.on('moved', () => {
        if (drag?.timer) return;
        const bounds = next.getBounds();
        if (bounds.x === frame?.x && bounds.y === frame?.y) return;
        const size = service.prefs().size;
        const compact = petWindowSize(size);
        const anchor = {
          x: bounds.x + bounds.width - compact.width,
          y: bounds.y + bounds.height - compact.height,
        };
        const monitor = screen.getDisplayMatching(bounds).workArea;
        const position = companionBounds(monitor, anchor, size, false);
        service.store.setPosition({ x: position.x, y: position.y });
        frame = bounds;
      });
      try {
        if (!app.isPackaged && process.env.DELA_DEV_URL)
          await next.loadURL('http://127.0.0.1:5173/companion.html');
        else await next.loadFile(join(__dirname, '../renderer/companion.html'));
        if (next.isDestroyed()) return false;
        ready = true;
      } catch (error) {
        if (!next.isDestroyed()) next.destroy();
        throw error;
      }
    }
    if (!ready) return false;
    const alreadyVisible = window.isVisible();
    if (!alreadyVisible) {
      expanded = false;
      window.setFocusable(false);
      layout();
      window.showInactive();
      service.show();
    }
    if (open) setPanel(true);
    return true;
  }

  const handlers = implement(companionContract, {
    state,
    contribution: () => companionContribution(),
    care: () => companionCare(),
    careAction: companionCareAction,
    panel: (open) => {
      setPanel(open);
      return state();
    },
    drag: (phase) => {
      if (phase === 'drop' || phase === 'cancel') {
        stopDrag(phase === 'drop');
      } else if (!expanded && window?.isVisible() && !paused.size) {
        if (phase === 'arm') {
          stopDrag(false);
          drag = { cursor: screen.getCursorScreenPoint(), origin: window.getBounds() };
        } else if (drag && !drag.timer) {
          drag.timer = setInterval(progressDrag, 33);
          progressDrag();
        }
      }
      return undefined;
    },
    hide: () => {
      hide();
      return undefined;
    },
    prefs: (patch) => {
      service.setPrefs(patch);
      layout();
      publish();
      return state();
    },
    resetPosition: () => {
      service.store.setPosition(null);
      layout();
      return state();
    },
    login: (enabled) => {
      setOpenAtLogin(enabled);
      return state();
    },
    navigate: (target) => {
      const owner = workspace();
      if (!owner || owner.isDestroyed()) throw new Error('请先打开 Dela 工作台');
      owner.webContents.send('window:companion-navigate', target);
      setPanel(false);
      reveal(owner);
      return undefined;
    },
    done: (id) => {
      const todo = getTodoState().items.find(
        (item) => item.id === id && item.source === 'personal',
      );
      if (!todo) throw new Error('此待办已移除，或需在来源中处理');
      if (todo.status !== 'done') saveTodo({ id, title: todo.title, completed: true });
      service.refresh();
      publish();
      return state();
    },
    notice: ({ key, action }) => {
      service.respond(key, action);
      publish();
      return state();
    },
    trial: () => {
      service.trial();
      publish();
      return state();
    },
  });
  const names = Object.keys(companionContract.procedures);
  for (const name of names) {
    ipcMain.handle(`companion:${name}`, (event, input: unknown) => {
      if (
        !window ||
        event.sender !== window.webContents ||
        event.senderFrame !== event.sender.mainFrame ||
        !event.senderFrame ||
        !hasConsented()
      )
        throw new Error('不允许的调用来源');
      return handlers.call(name, input);
    });
  }
  ipcMain.handle('window:companion-show', async (event) => {
    checkWorkspaceSender(event);
    return show(true);
  });

  function power(reason: 'suspend' | 'lock', sleeping: boolean) {
    if (sleeping) {
      stopDrag(false);
      paused.add(reason);
      service.suspend();
    } else {
      paused.delete(reason);
      if (!paused.size) service.resume();
    }
    publish();
  }
  const suspend = () => power('suspend', true);
  const resume = () => power('suspend', false);
  const lock = () => power('lock', true);
  const unlock = () => power('lock', false);
  powerMonitor
    .on('suspend', suspend)
    .on('resume', resume)
    .on('lock-screen', lock)
    .on('unlock-screen', unlock);
  screen
    .on('display-added', layout)
    .on('display-removed', layout)
    .on('display-metrics-changed', layout);
  return {
    show,
    hide,
    showOnLaunch: () => service.prefs().visibleOnLaunch && show(),
    stop() {
      closed = true;
      stopDrag(false);
      stopService();
      powerMonitor
        .off('suspend', suspend)
        .off('resume', resume)
        .off('lock-screen', lock)
        .off('unlock-screen', unlock);
      screen
        .off('display-added', layout)
        .off('display-removed', layout)
        .off('display-metrics-changed', layout);
      for (const name of names) ipcMain.removeHandler(`companion:${name}`);
      ipcMain.removeHandler('window:companion-show');
      window?.destroy();
    },
  };
}
