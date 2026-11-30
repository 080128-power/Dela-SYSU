import { MessageCircle, MessageSquare } from 'lucide-react';
import { defineView } from '../../../app/module';
import { CommunityView } from './CommunityView';
import { QaView } from './QaView';

export const sysuCommunityView = defineView({
  notices: { 'sysu-qa': { label: '校园答疑', icon: MessageSquare } },
  pages: {
    community: { component: CommunityView, nav: { label: '逸友区', icon: MessageCircle } },
    qa: { component: QaView, nav: { label: '校园答疑', icon: MessageSquare } },
  },
});
