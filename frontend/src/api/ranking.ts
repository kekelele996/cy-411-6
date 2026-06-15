import { RankingItem } from '../types/entities';
import { request } from '../utils/request';

export type RankingSortBy = 'totalCarbon' | 'goalCompletionRate';

export function fetchRanking(params?: { region?: string; start?: string; end?: string; sortBy?: RankingSortBy }): Promise<RankingItem[]> {
  return request.get('/ranking', { params });
}
