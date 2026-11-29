import { writeFileSync } from 'node:fs';
import { defineModule } from '../../app/module';
import { hostPorts } from '../../core/ports';
import { implement } from '../../core/protocol/contract';
import { memoryContract } from './contract';
import { memorySchema } from './data/schema';
import {
  getMemoryAccess,
  listMemories,
  memoryDetails,
  memoryExport,
  removeMemory,
  reviewMemory,
  saveMemory,
  setMemoryAccess,
} from './main/store';

export {
  assertNoCredentials,
  getMemoryAccess,
  profileFacts,
  proposeMemory,
  retrieveMemories,
} from './main/store';

export const memoryModule = defineModule({
  id: 'memory',
  schema: memorySchema,
  ipc: implement(memoryContract, {
    list: listMemories,
    details: memoryDetails,
    save: saveMemory,
    review: reviewMemory,
    remove: removeMemory,
    getAccess: getMemoryAccess,
    setAccess: setMemoryAccess,
    async exportData() {
      const path = await hostPorts().desktop.pickSavePath(null, {
        title: '导出记忆',
        defaultPath: 'Dela-记忆.json',
        extension: 'json',
      });
      if (!path) return null;
      writeFileSync(path, JSON.stringify(memoryExport(), null, 2) + '\n', { mode: 0o600 });
      return path;
    },
  }),
});
