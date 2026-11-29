import { contextBridge, ipcRenderer, webUtils } from 'electron';
// 版本号在构建时内联，升版后需重新构建。
import { version } from '../../../package.json';
import type { DelaApi } from './api';
import { workspaceBridge } from './bridge';
import { on } from './lib';
import type { Bridge } from '../../core/protocol/contract';
import { windowApi } from './window';

if (process.argv.includes('--dela-companion')) {
  contextBridge.exposeInMainWorld('delaCompanion', {
    queryEvents: [],
    invoke: (channel, input) =>
      channel.startsWith('companion:')
        ? ipcRenderer.invoke(channel, input)
        : Promise.reject(new Error('该操作无法从桌面伙伴执行')),
    subscribe: (channel, listener) => {
      if (channel !== 'companion:update') throw new Error('未登记的伙伴事件');
      return on(channel, listener);
    },
  } satisfies Bridge);
} else
  contextBridge.exposeInMainWorld('dela', {
    platform: process.platform,
    pathForFile: (file: File) => webUtils.getPathForFile(file),
    bridge: workspaceBridge(),
    version,
    updatedOnLaunch: process.argv.includes('--dela-updated'),
    window: windowApi,
  } satisfies DelaApi);
