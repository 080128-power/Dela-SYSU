import { defineModule } from '../../app/module';
import { implement } from '../../core/protocol/contract';
import { automationContract } from './contract';
import { automationSchema } from './data/schema';
import { createAutomationService } from './main/service';

const { start, ...handlers } = createAutomationService();

export const automationModule = defineModule({
  id: 'automation',
  schema: automationSchema,
  ipc: implement(automationContract, handlers),
  start,
});
