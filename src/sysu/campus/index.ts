import { defineModule } from '../../app/module';
import { registerCampusSourcePreset } from '../../modules/campus-assistant';

export const sysuCampusModule = defineModule({
  id: 'sysu-campus',
  register() {
    registerCampusSourcePreset('中山大学', {
      officialDomains: ['sysu.edu.cn'],
      serviceDomains: ['portal.sysu.edu.cn', 'xgxt.sysu.edu.cn'],
    });
  },
});
