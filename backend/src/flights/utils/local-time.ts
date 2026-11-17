import { BadRequestException } from '@nestjs/common';

interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function wallTimeToUtcMilliseconds(value: WallTime): number {
  const date = new Date(0);
  date.setUTCFullYear(value.year, value.month - 1, value.day);
  date.setUTCHours(value.hour, value.minute, 0, 0);

  if (
    date.getUTCFullYear() !== value.year ||
    date.getUTCMonth() !== value.month - 1 ||
    date.getUTCDate() !== value.day ||
    date.getUTCHours() !== value.hour ||
    date.getUTCMinutes() !== value.minute
  ) {
    throw new BadRequestException('Local date/time is not a valid calendar time');
  }

  return date.getTime();
}

function formatWallTime(date: Date, formatter: Intl.DateTimeFormat): WallTime {
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;

  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
  };
}

function sameWallTime(left: WallTime, right: WallTime): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute
  );
}

/**
 * Convert a local airport wall time to UTC. Nonexistent and repeated local
 * times at daylight-saving transitions are rejected instead of guessed.
 */
export function localAirportTimeToUtc(
  localDateTime: string,
  timeZone: string,
): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(
    localDateTime,
  );
  if (!match) {
    throw new BadRequestException('Local date/time must use YYYY-MM-DDTHH:mm');
  }

  const wallTime: WallTime = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4]),
    minute: Number(match[5]),
  };
  const wallMilliseconds = wallTimeToUtcMilliseconds(wallTime);

  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    throw new BadRequestException(`Airport has an invalid IANA time zone: ${timeZone}`);
  }

  // Collect the offsets around the requested wall time. Sampling both sides
  // of a transition lets us detect gaps and overlaps without a new dependency.
  const offsets = new Set<number>();
  for (let hours = -48; hours <= 48; hours += 3) {
    const probe = new Date(wallMilliseconds + hours * 60 * 60 * 1000);
    const displayed = formatWallTime(probe, formatter);
    offsets.add(wallTimeToUtcMilliseconds(displayed) - probe.getTime());
  }

  const candidates = [...offsets]
    .map((offset) => new Date(wallMilliseconds - offset))
    .filter((candidate) => sameWallTime(formatWallTime(candidate, formatter), wallTime));

  if (candidates.length === 0) {
    throw new BadRequestException(
      `Local date/time ${localDateTime} does not exist in ${timeZone}`,
    );
  }
  if (candidates.length > 1) {
    throw new BadRequestException(
      `Local date/time ${localDateTime} is ambiguous in ${timeZone}`,
    );
  }

  return candidates[0];
}
