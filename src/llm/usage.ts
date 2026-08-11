interface UsageRecord {
  provider: string;
  model: string;
  tokens: number;
  timestamp: Date;
}

const usageRecords: UsageRecord[] = [];

export function trackUsage(provider: string, model: string, tokens: number): void {
  usageRecords.push({
    provider,
    model,
    tokens,
    timestamp: new Date(),
  });
}

export function getUsageStats() {
  const now = new Date();
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const last30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const recentRecords = usageRecords.filter((r) => r.timestamp >= last24h);
  const weeklyRecords = usageRecords.filter((r) => r.timestamp >= last7d);
  const monthlyRecords = usageRecords.filter((r) => r.timestamp >= last30d);

  const costPer1kTokens: Record<string, number> = {
    "gpt-5.4": 0.03,
    "gpt-5.4-mini": 0.01,
    "gpt-5.5": 0.06,
    "gpt-5.4-pro": 0.1,
    "gpt-4o": 0.025,
    "gpt-4o-mini": 0.01,
    "claude-3-5-sonnet-20241022": 0.03,
    "claude-3-haiku-20240307": 0.0025,
    "gemini-pro": 0.025,
    "gemini-1.5-flash": 0.01,
  };

  const calculateCost = (records: UsageRecord[]) => {
    return records.reduce((total, r) => {
      const rate = costPer1kTokens[r.model] || 0.03;
      return total + (r.tokens / 1000) * rate;
    }, 0);
  };

  const byModel: Record<string, { calls: number; tokens: number }> = {};
  monthlyRecords.forEach((r) => {
    if (!byModel[r.model]) {
      byModel[r.model] = { calls: 0, tokens: 0 };
    }
    byModel[r.model].calls += 1;
    byModel[r.model].tokens += r.tokens;
  });

  const byProvider: Record<string, { calls: number; tokens: number; cost: number }> = {};
  monthlyRecords.forEach((r) => {
    if (!byProvider[r.provider]) {
      byProvider[r.provider] = { calls: 0, tokens: 0, cost: 0 };
    }
    byProvider[r.provider].calls += 1;
    byProvider[r.provider].tokens += r.tokens;
    byProvider[r.provider].cost += (r.tokens / 1000) * (costPer1kTokens[r.model] || 0.03);
  });

  return {
    daily: {
      calls: recentRecords.length,
      tokens: recentRecords.reduce((sum, r) => sum + r.tokens, 0),
      cost: calculateCost(recentRecords),
    },
    weekly: {
      calls: weeklyRecords.length,
      tokens: weeklyRecords.reduce((sum, r) => sum + r.tokens, 0),
      cost: calculateCost(weeklyRecords),
    },
    monthly: {
      calls: monthlyRecords.length,
      tokens: monthlyRecords.reduce((sum, r) => sum + r.tokens, 0),
      cost: calculateCost(monthlyRecords),
    },
    byModel,
    byProvider,
  };
}
