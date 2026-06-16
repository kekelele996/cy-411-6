import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Activity } from '../models/activity';
import { Goal } from '../models/goal';
import { User } from '../models/user';
import { GoalStatus } from '../constants/goal';
import { logTemplate } from '../utils/logger';

export type RankingSortBy = 'totalCarbon' | 'goalCompletionRate';

interface RankingRow {
  userId: number;
  username: string;
  region: string;
  avatar: string | null;
  totalCarbon: number;
  goalCompletionRate: number | null;
  goalAchieved: boolean;
}

@Injectable()
export class RankingService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Activity) private readonly activityRepo: Repository<Activity>,
    @InjectRepository(Goal) private readonly goalRepo: Repository<Goal>
  ) { }

  async list(region?: string, start?: string, end?: string, sortBy: RankingSortBy = 'totalCarbon') {
    logTemplate('info', 'RANKING_LIST_START', { sortBy });
    const users = await this.userRepo.find({ where: region ? { region } : {}, order: { username: 'ASC' } });
    const result = await Promise.all(
      users.map(async (user) => {
        const rows = await this.activityRepo.find({
          where: {
            userId: Number(user.id),
            ...(start && end ? { recordDate: Between(start, end) } : {})
          }
        });
        const total = rows.reduce((sum, row) => sum + Number(row.carbonValue), 0);

        const { goalCompletionRate, goalAchieved } = await this.calculateGoalStats(Number(user.id));

        return {
          userId: Number(user.id),
          username: user.username,
          region: user.region,
          avatar: user.avatar,
          totalCarbon: Number(total.toFixed(2)),
          goalCompletionRate,
          goalAchieved
        } as RankingRow;
      })
    );

    let sorted: RankingRow[];
    if (sortBy === 'goalCompletionRate') {
      sorted = result.sort((a, b) => {
        const rateA = a.goalCompletionRate ?? -1;
        const rateB = b.goalCompletionRate ?? -1;
        if (rateA !== rateB) return rateB - rateA;
        return a.totalCarbon - b.totalCarbon;
      });
    } else {
      sorted = result.sort((a, b) => a.totalCarbon - b.totalCarbon);
    }
    return sorted.map((item, index) => ({ ...item, rank: index + 1 }));
  }

  private async calculateGoalStats(userId: number): Promise<{ goalCompletionRate: number | null; goalAchieved: boolean }> {
    const goals = await this.goalRepo.find({ where: { userId } });
    if (goals.length === 0) {
      return { goalCompletionRate: null, goalAchieved: false };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const currentGoals = goals.filter((g) => {
      const start = new Date(g.startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(g.endDate);
      end.setHours(23, 59, 59, 999);
      return g.status === GoalStatus.ACTIVE && today >= start && today <= end;
    });

    if (currentGoals.length === 0) {
      return { goalCompletionRate: null, goalAchieved: false };
    }

    let totalRate = 0;
    let achievedCount = 0;
    let validGoalsCount = 0;

    for (const goal of currentGoals) {
      const targetValue = Number(goal.targetValue);
      const goalRows = await this.activityRepo.find({
        where: {
          userId,
          recordDate: Between(goal.startDate, goal.endDate)
        }
      });
      const goalCarbon = goalRows.reduce((sum, row) => sum + Number(row.carbonValue), 0);

      if (goalRows.length === 0) {
        continue;
      }

      validGoalsCount++;

      const achieved = goalCarbon <= targetValue;
      let rate: number;
      if (achieved) {
        rate = 100;
      } else if (targetValue === 0) {
        rate = 0;
      } else {
        rate = Number(((targetValue / goalCarbon) * 100).toFixed(1));
      }
      totalRate += rate;
      if (achieved) {
        achievedCount++;
      }
    }

    if (validGoalsCount === 0) {
      return { goalCompletionRate: null, goalAchieved: false };
    }

    const avgRate = Number((totalRate / validGoalsCount).toFixed(1));
    const goalAchieved = achievedCount === validGoalsCount;

    return { goalCompletionRate: avgRate, goalAchieved };
  }
}
