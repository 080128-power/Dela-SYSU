import { defineModule } from '../../app/module';
import { companionSchema } from './data/schema';

export { createCompanionService } from './main/service';

export const companionModule = defineModule({
  id: 'companion',
  schema: companionSchema,
});
