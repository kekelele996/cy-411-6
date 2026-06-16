import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RankingService } from './rankingService';
import { User } from '../models/user';
import { Activity } from '../models/activity';
import { Goal } from '../models/goal';
import { GoalStatus } from '../constants/goal';

describe('RankingService', () => {
  let service: RankingService;
  let userRepo: Repository<User>;
  let activityRepo: Repository<Activity>;
  let goalRepo: Repository<Goal>;

  const today = new Date();
  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  const TODAY = formatDate(today);
  const MONTH_START = formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
  const MONTH_END = formatDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
  const NEXT_MONTH_START = formatDate(new Date(today.getFullYear(), today.getMonth() + 1, 1));
  const NEXT_MONTH_END = formatDate(new Date(today.getFullYear(), today.getMonth() + 2, 0));
  const LAST_MONTH_START = formatDate(new Date(today.getFullYear(), today.getMonth() - 1, 1));
  const LAST_MONTH_END = formatDate(new Date(today.getFullYear(), today.getMonth(), 0));

  const mockUser = (id: number, username: string, region = 'Shanghai'): User => ({
    id,
    username,
    region,
    email: `${username}@test.com`,
    passwordHash: 'hash',
    avatar: null,
    createdAt: new Date(),
    activities: [],
    goals: [],
    roles: []
  } as User);

  const mockActivity = (id: number, userId: number, carbonValue: string, recordDate: string): Activity => ({
    id,
    userId,
    category: 'transport' as any,
    subType: 'metro',
    amount: '10',
    unit: 'km',
    carbonValue,
    recordDate,
    factorId: null,
    note: null,
    user: {} as User,
    factor: null
  } as Activity);

  const mockGoal = (id: number, userId: number, title: string, targetValue: string, startDate: string, endDate: string, status: GoalStatus = GoalStatus.ACTIVE): Goal => ({
    id,
    userId,
    title,
    targetValue,
    periodType: 'month',
    startDate,
    endDate,
    status,
    user: {} as User
  } as Goal);

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RankingService,
        {
          provide: getRepositoryToken(User),
          useClass: Repository
        },
        {
          provide: getRepositoryToken(Activity),
          useClass: Repository
        },
        {
          provide: getRepositoryToken(Goal),
          useClass: Repository
        }
      ]
    }).compile();

    service = module.get<RankingService>(RankingService);
    userRepo = module.get<Repository<User>>(getRepositoryToken(User));
    activityRepo = module.get<Repository<Activity>>(getRepositoryToken(Activity));
    goalRepo = module.get<Repository<Goal>>(getRepositoryToken(Goal));
  });

  describe('list() - 排行榜目标完成率计算测试', () => {
    describe('场景1：用户没有任何目标', () => {
      it('应该返回 goalCompletionRate=null, goalAchieved=false', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(1, 'user-no-goals')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([]);

        const result = await service.list();

        expect(result).toHaveLength(1);
        expect(result[0].goalCompletionRate).toBeNull();
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景2：用户只有未来目标（还没开始）', () => {
      it('应该返回 goalCompletionRate=null, goalAchieved=false（未来目标不计入）', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(2, 'user-future-goals')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(1, 2, '下月目标', '100', NEXT_MONTH_START, NEXT_MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeNull();
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景3：用户只有已过期目标', () => {
      it('应该返回 goalCompletionRate=null, goalAchieved=false（过期目标不计入）', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(3, 'user-expired-goals')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(2, 3, '上月目标', '100', LAST_MONTH_START, LAST_MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeNull();
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景4：用户有当前active目标覆盖今天，但窗口内无排放记录', () => {
      it('应该返回 goalCompletionRate=null, goalAchieved=false（零排放无记录不直接算100%）', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(4, 'user-no-activity')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(3, 4, '本月目标', '100', MONTH_START, MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeNull();
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景5：用户有当前active目标，周期内有排放，排放未达成（排放>目标）', () => {
      it('应该计算完成率 < 100%，goalAchieved=false', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(5, 'user-not-achieved')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([
            mockActivity(1, 5, '80.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(1, 5, '80.00', TODAY)
          ]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(4, 5, '本月目标', '50', MONTH_START, MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeCloseTo(62.5, 0.1);
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景6：用户有当前active目标，周期内有排放，排放刚好达标（排放<=目标）', () => {
      it('应该返回完成率 100%，goalAchieved=true', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(6, 'user-achieved')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([
            mockActivity(2, 6, '30.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(2, 6, '30.00', TODAY)
          ]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(5, 6, '本月目标', '50', MONTH_START, MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBe(100);
        expect(result[0].goalAchieved).toBe(true);
      });
    });

    describe('场景7：用户有多个当前active目标，全部达成', () => {
      it('应该返回平均完成率 100%，goalAchieved=true', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(7, 'user-multi-achieved')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([
            mockActivity(3, 7, '20.00', TODAY),
            mockActivity(4, 7, '5.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(3, 7, '20.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(4, 7, '5.00', TODAY)
          ]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(6, 7, '月目标A', '30', MONTH_START, MONTH_END),
          mockGoal(7, 7, '月目标B', '10', MONTH_START, MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBe(100);
        expect(result[0].goalAchieved).toBe(true);
      });
    });

    describe('场景8：用户有多个当前active目标，部分达成部分未达成', () => {
      it('应该返回平均完成率，goalAchieved=false', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(8, 'user-partial')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([
            mockActivity(5, 8, '20.00', TODAY),
            mockActivity(6, 8, '80.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(5, 8, '20.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(6, 8, '80.00', TODAY)
          ]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(8, 8, '达成目标', '30', MONTH_START, MONTH_END),
          mockGoal(9, 8, '未达成目标', '50', MONTH_START, MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeCloseTo(81.3, 0.1);
        expect(result[0].goalAchieved).toBe(false);
      });
    });

    describe('场景9：用户有当前active目标 + 未来目标混合', () => {
      it('应该只计算当前active目标，忽略未来目标', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(9, 'user-mixed')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([
            mockActivity(7, 9, '30.00', TODAY)
          ])
          .mockResolvedValueOnce([
            mockActivity(7, 9, '30.00', TODAY)
          ]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(10, 9, '本月目标(当前)', '50', MONTH_START, MONTH_END),
          mockGoal(11, 9, '下月目标(未来)', '100', NEXT_MONTH_START, NEXT_MONTH_END)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBe(100);
        expect(result[0].goalAchieved).toBe(true);
      });
    });

    describe('场景10：按目标完成率排序 - 无目标用户排末尾', () => {
      it('无目标用户应该排在有完成率排序的末尾', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([
          mockUser(10, 'user-no-goal'),
          mockUser(11, 'user-low-rate'),
          mockUser(12, 'user-high-rate')
        ]);

        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([mockActivity(8, 11, '80.00', TODAY)])
          .mockResolvedValueOnce([mockActivity(8, 11, '80.00', TODAY)])
          .mockResolvedValueOnce([mockActivity(9, 12, '10.00', TODAY)])
          .mockResolvedValueOnce([mockActivity(9, 12, '10.00', TODAY)]);

        jest.spyOn(goalRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            mockGoal(12, 11, '目标', '50', MONTH_START, MONTH_END)
          ])
          .mockResolvedValueOnce([
            mockGoal(13, 12, '目标', '100', MONTH_START, MONTH_END)
          ]);

        const result = await service.list(undefined, undefined, undefined, 'goalCompletionRate');

        expect(result).toHaveLength(3);
        expect(result[0].username).toBe('user-high-rate');
        expect(result[0].goalAchieved).toBe(true);
        expect(result[1].username).toBe('user-low-rate');
        expect(result[1].goalAchieved).toBe(false);
        expect(result[2].username).toBe('user-no-goal');
        expect(result[2].goalCompletionRate).toBeNull();
        expect(result[2].goalAchieved).toBe(false);
      });
    });

    describe('场景11：目标状态非active不计入', () => {
      it('pending状态目标不计入完成率计算', async () => {
        jest.spyOn(userRepo, 'find').mockResolvedValueOnce([mockUser(13, 'user-pending-goal')]);
        jest.spyOn(activityRepo, 'find')
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([]);
        jest.spyOn(goalRepo, 'find').mockResolvedValueOnce([
          mockGoal(14, 13, '待开始目标', '50', MONTH_START, MONTH_END, GoalStatus.PENDING)
        ]);

        const result = await service.list();

        expect(result[0].goalCompletionRate).toBeNull();
        expect(result[0].goalAchieved).toBe(false);
      });
    });
  });
});
