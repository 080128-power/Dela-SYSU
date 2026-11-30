import { Medal } from 'lucide-react';
import { Badge } from '../../../ui/badge';
import type { CommunityAuthor, OwnAchievement } from '../author-contract';

function AchievementBadges({
  achievement,
}: {
  achievement: NonNullable<CommunityAuthor['achievement']>;
}) {
  return (
    <>
      <Badge dot={false} size="2xs" tone="accent">
        Lv.{achievement.level} {achievement.title}
      </Badge>
      {achievement.badges.map((badge) => (
        <Badge key={badge.id} dot={false} size="2xs" tone="neutral">
          <Medal className="size-3 shrink-0" aria-hidden="true" />
          {badge.label}
        </Badge>
      ))}
    </>
  );
}

export function AuthorLine({ author }: { author: CommunityAuthor }) {
  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-medium wrap-anywhere">{author.nickname}</span>
      {author.achievement && <AchievementBadges achievement={author.achievement} />}
    </span>
  );
}

export function AchievementProgress({ achievement }: { achievement: OwnAchievement }) {
  const { experience, nextLevelExperience: next } = achievement;
  return (
    <section className="grid gap-2 rounded-card border border-line p-3" aria-label="我的社区成就">
      <h3 className="text-sm font-semibold">我的社区成就</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        <AchievementBadges achievement={achievement} />
      </div>
      <p className="text-sm text-ink-2">
        {experience} XP · {next === null ? '已达到最高等级' : `升级需再获 ${next - experience} XP`}
      </p>
      <p className="text-xs text-ink-3">
        资料帖 +10，每道同学的问题首次回答 +5，回答被采纳再 +15。删除内容或取消采纳后会重新计算。
      </p>
    </section>
  );
}
