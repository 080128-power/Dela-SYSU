import { defineModule } from '../../app/module';
import { implement } from '../../core/protocol/contract';
import { campusContract } from './contract';
import { campusSchema } from './data/schema';
import { createCampusRunner, registerCampusAgent } from './main/agent';
import {
  applyProposal,
  attachSource,
  checkMaterial,
  listCases,
  startCampusReminders,
  updateCase,
} from './main/cases';
import {
  addFile,
  addText,
  addUrl,
  getProfile,
  getSource,
  listSources,
  reviseSource,
  saveProfile,
} from './main/sources';

export { registerCampusSourcePreset } from './main/sources';

const runner = createCampusRunner();
export const campusAssistantModule = defineModule({
  id: 'campus-assistant',
  schema: campusSchema,
  register: registerCampusAgent,
  start() {
    const stop = startCampusReminders();
    return () => {
      stop();
      runner.cancel();
    };
  },
  ipc: implement(campusContract, {
    profile: getProfile,
    saveProfile,
    source: getSource,
    sources: listSources,
    addText,
    addUrl,
    addFile,
    reviseSource,
    cases: listCases,
    run: runner.run,
    cancel: runner.cancel,
    apply: applyProposal,
    update: updateCase,
    check: checkMaterial,
    attach: attachSource,
  }),
});
