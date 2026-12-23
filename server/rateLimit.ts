interface Bucket {
  minuteTimestamps: number[];
  hourTimestamps: number[];
}

const buckets = new Map<string, Bucket>();

const ONE_MINUTE = 60 * 1000;
const ONE_HOUR = 60 * 60 * 1000;

export function checkRateLimit(userKey: string): {
  allowed: boolean;
  retryAfterSec?: number;
  message?: string;
  remainingHour: number;
  limitHour: number;
} {
  const limitMin = Math.max(1, Number(process.env['RATE_LIMIT_PER_MIN'] || 4));
  const limitHour = Math.max(4, Number(process.env['RATE_LIMIT_PER_HOUR'] || 20));
  const now = Date.now();

  if (buckets.size > 500) {
    for (const [key, entry] of buckets) {
      if (entry.hourTimestamps.every((t) => now - t >= ONE_HOUR)) {
        buckets.delete(key);
      }
    }
  }

  let bucket = buckets.get(userKey);
  if (!bucket) {
    bucket = { minuteTimestamps: [], hourTimestamps: [] };
    buckets.set(userKey, bucket);
  }

  bucket.minuteTimestamps = bucket.minuteTimestamps.filter((t) => now - t < ONE_MINUTE);
  bucket.hourTimestamps = bucket.hourTimestamps.filter((t) => now - t < ONE_HOUR);

  if (bucket.minuteTimestamps.length >= limitMin) {
    const oldest = bucket.minuteTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + ONE_MINUTE - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      message: `Rate limit reached (${limitMin} requests/minute) to protect free API quotas. Please retry in ${retryAfterSec}s.`,
      remainingHour: Math.max(0, limitHour - bucket.hourTimestamps.length),
      limitHour,
    };
  }

  if (bucket.hourTimestamps.length >= limitHour) {
    const oldest = bucket.hourTimestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + ONE_HOUR - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      message: `Hourly usage limit reached (${limitHour} requests/hour) to prevent free quota exhaustion. Please try again later.`,
      remainingHour: 0,
      limitHour,
    };
  }

  bucket.minuteTimestamps.push(now);
  bucket.hourTimestamps.push(now);

  return {
    allowed: true,
    remainingHour: Math.max(0, limitHour - bucket.hourTimestamps.length),
    limitHour,
  };
}
