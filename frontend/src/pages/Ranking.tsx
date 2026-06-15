import { useEffect, useState } from 'react';
import { Avatar, Card, List, Segmented, Select, Space, Tag, Tooltip, Typography } from 'antd';
import { TrophyOutlined, CrownOutlined } from '@ant-design/icons';
import { fetchRanking, RankingSortBy } from '../api/ranking';
import { EmptyState } from '../components/common/EmptyState';
import { RankingItem } from '../types/entities';
import { formatCarbon } from '../utils/formatters';
import { useAuth } from '../hooks/useAuth';

export function Ranking() {
  const [region, setRegion] = useState<string | undefined>();
  const [sortBy, setSortBy] = useState<RankingSortBy>('totalCarbon');
  const [rows, setRows] = useState<RankingItem[]>([]);
  const { token } = useAuth();

  useEffect(() => {
    if (!token) return;
    void fetchRanking({ region, sortBy }).then(setRows);
  }, [region, sortBy, token]);

  const descriptionText = sortBy === 'totalCarbon' ? '排放越低排名越靠前。' : '目标完成率越高排名越靠前。';

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2}>排行榜</Typography.Title>
        <Typography.Text type="secondary">{descriptionText}</Typography.Text>
      </div>
      <Space>
        <Select
          allowClear
          placeholder="按地区筛选"
          value={region}
          onChange={setRegion}
          style={{ width: 220 }}
          options={['Shanghai', 'Hangzhou', 'Beijing'].map((value) => ({ value, label: value }))}
        />
        <Segmented
          value={sortBy}
          onChange={(val) => setSortBy(val as RankingSortBy)}
          options={[
            { label: '按总排放量', value: 'totalCarbon' },
            { label: '按目标完成率', value: 'goalCompletionRate' }
          ]}
        />
      </Space>
      <Card>
        {rows.length ? (
          <List
            dataSource={rows}
            renderItem={(item) => (
              <List.Item>
                <List.Item.Meta
                  avatar={<Avatar src={item.avatar || undefined}>{item.rank}</Avatar>}
                  title={
                    <Space>
                      <TrophyOutlined />
                      #{item.rank} {item.username}
                      {item.goalAchieved && (
                        <Tooltip title="减排目标已达成">
                          <Tag icon={<CrownOutlined />} color="gold" style={{ fontWeight: 600 }}>
                            目标达成
                          </Tag>
                        </Tooltip>
                      )}
                    </Space>
                  }
                  description={
                    item.goalCompletionRate !== null
                      ? `${item.region} · ${formatCarbon(item.totalCarbon)} · 完成率 ${item.goalCompletionRate}%`
                      : `${item.region} · ${formatCarbon(item.totalCarbon)}`
                  }
                />
              </List.Item>
            )}
          />
        ) : <EmptyState text="暂无排行榜数据" />}
      </Card>
    </Space>
  );
}
