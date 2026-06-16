import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { RequireAuth } from '../middlewares/auth';
import { RankingService, RankingSortBy } from '../services/rankingService';
import { logTemplate } from '../utils/logger';

@Controller('ranking')
@UseGuards(RequireAuth)
export class RankingController {
  constructor(private readonly rankingService: RankingService) {}

  @Get()
  list(
    @Query('region') region?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('sortBy') sortBy?: RankingSortBy
  ) {
    logTemplate('info', 'RANKING_LIST_START', { sortBy });
    return this.rankingService.list(region, start, end, sortBy);
  }
}
