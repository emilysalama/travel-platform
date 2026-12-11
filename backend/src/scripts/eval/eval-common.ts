import mongoose from 'mongoose';
import { setServers } from 'node:dns';

import { Airline, AirlineSchema } from '../../airlines/schemas/airline.schema';
import { AuditLog, AuditLogSchema } from '../../audit/schemas/audit-log.schema';
import {
  BlogComment,
  BlogCommentSchema,
} from '../../blog/schemas/blog-comment.schema';
import { BlogPost, BlogPostSchema } from '../../blog/schemas/blog-post.schema';
import {
  ExchangeRate,
  ExchangeRateSchema,
} from '../../exchange-rates/schemas/exchange-rate.schema';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../../flight-bookings/schemas/flight-booking.schema';
import { Flight, FlightSchema } from '../../flights/schemas/flight.schema';
import {
  HotelBooking,
  HotelBookingSchema,
} from '../../hotel-bookings/schemas/hotel-booking.schema';
import {
  HotelPolicy,
  HotelPolicySchema,
} from '../../hotels/schemas/hotel-policy.schema';
import { Hotel, HotelSchema } from '../../hotels/schemas/hotel.schema';
import {
  RoomAvailability,
  RoomAvailabilitySchema,
} from '../../hotels/schemas/room-availability.schema';
import { Room, RoomSchema } from '../../hotels/schemas/room.schema';
import {
  Activity,
  ActivitySchema,
} from '../../itineraries/schemas/activity.schema';
import {
  BudgetEntry,
  BudgetEntrySchema,
} from '../../itineraries/schemas/budget-entry.schema';
import {
  ItineraryDay,
  ItineraryDaySchema,
} from '../../itineraries/schemas/itinerary-day.schema';
import {
  Itinerary,
  ItinerarySchema,
} from '../../itineraries/schemas/itinerary.schema';
import {
  TransportCost,
  TransportCostSchema,
} from '../../itineraries/schemas/transport-cost.schema';
import {
  Notification,
  NotificationSchema,
} from '../../notifications/schemas/notification.schema';
import { Payment, PaymentSchema } from '../../payments/schemas/payment.schema';
import {
  PolicyAcceptance,
  PolicyAcceptanceSchema,
} from '../../payments/schemas/policy-acceptance.schema';
import { Refund, RefundSchema } from '../../payments/schemas/refund.schema';
import { Airport, AirportSchema } from '../../reference/schemas/airport.schema';
import {
  Attraction,
  AttractionSchema,
} from '../../reference/schemas/attraction.schema';
import { City, CitySchema } from '../../reference/schemas/city.schema';
import { Country, CountrySchema } from '../../reference/schemas/country.schema';
import { Report, ReportSchema } from '../../reports/schemas/report.schema';
import { Review, ReviewSchema } from '../../reviews/schemas/review.schema';
import {
  UploadedImage,
  UploadedImageSchema,
} from '../../uploads/schemas/uploaded-image.schema';
import { User, UserSchema } from '../../users/schemas/user.schema';

const modelOf = (
  name: string,
  schema: mongoose.Schema<any>,
): mongoose.Model<any> =>
  (mongoose.models[name] as mongoose.Model<any> | undefined) ??
  mongoose.model<any>(name, schema);

/** Every model the evaluation seed writes, registered under the app's model names. */
export function evalModels() {
  return {
    user: modelOf(User.name, UserSchema),
    airline: modelOf(Airline.name, AirlineSchema),
    flight: modelOf(Flight.name, FlightSchema),
    flightBooking: modelOf(FlightBooking.name, FlightBookingSchema),
    hotel: modelOf(Hotel.name, HotelSchema),
    hotelPolicy: modelOf(HotelPolicy.name, HotelPolicySchema),
    room: modelOf(Room.name, RoomSchema),
    roomAvailability: modelOf(RoomAvailability.name, RoomAvailabilitySchema),
    hotelBooking: modelOf(HotelBooking.name, HotelBookingSchema),
    review: modelOf(Review.name, ReviewSchema),
    payment: modelOf(Payment.name, PaymentSchema),
    refund: modelOf(Refund.name, RefundSchema),
    policyAcceptance: modelOf(PolicyAcceptance.name, PolicyAcceptanceSchema),
    itinerary: modelOf(Itinerary.name, ItinerarySchema),
    itineraryDay: modelOf(ItineraryDay.name, ItineraryDaySchema),
    activity: modelOf(Activity.name, ActivitySchema),
    budgetEntry: modelOf(BudgetEntry.name, BudgetEntrySchema),
    transportCost: modelOf(TransportCost.name, TransportCostSchema),
    blogPost: modelOf(BlogPost.name, BlogPostSchema),
    blogComment: modelOf(BlogComment.name, BlogCommentSchema),
    report: modelOf(Report.name, ReportSchema),
    auditLog: modelOf(AuditLog.name, AuditLogSchema),
    notification: modelOf(Notification.name, NotificationSchema),
    exchangeRate: modelOf(ExchangeRate.name, ExchangeRateSchema),
    uploadedImage: modelOf(UploadedImage.name, UploadedImageSchema),
  };
}
export type EvalModels = ReturnType<typeof evalModels>;

/** Collections that hold the official reference datasets; never wiped. */
export function referenceCollectionNames(): string[] {
  return [
    modelOf(Country.name, CountrySchema),
    modelOf(City.name, CitySchema),
    modelOf(Airport.name, AirportSchema),
    modelOf(Attraction.name, AttractionSchema),
  ].map((m) => m.collection.collectionName);
}

/** The database name inside a MongoDB URI (path segment after the host). */
export function dbNameFromUri(uri: string): string {
  const match = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/.exec(uri);
  return match ? decodeURIComponent(match[1]) : '';
}

export function assertEvalDbName(name: string): void {
  if (!name || !name.toLowerCase().includes('eval')) {
    throw new Error(
      `Refusing to run: database "${name || '(none)'}" is not an evaluation database. ` +
        'Point MONGODB_URI in backend/.env at a database whose name contains "eval" (e.g. travel-platform-eval).',
    );
  }
}

export async function connectEvalDb(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI is missing or invalid in backend/.env.');
  }
  assertEvalDbName(dbNameFromUri(uri));
  setServers(['8.8.8.8', '8.8.4.4']);
  await mongoose.connect(uri);
  assertEvalDbName(mongoose.connection.db?.databaseName ?? '');
}

// ---------------------------------------------------------------- dates

export const DAY_MS = 24 * 60 * 60 * 1000;
export const YMD = /^\d{4}-\d{2}-\d{2}$/;

export function addDays(ymd: string, n: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00.000Z`) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** Midnight UTC of a YYYY-MM-DD date (how hotel and itinerary dates are stored). */
export function utcDay(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** Minutes the zone is ahead of UTC at that instant. */
export function tzOffsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

/** A local wall-clock time at an airport, as a UTC instant. */
export function localToUtc(ymd: string, hhmm: string, timeZone: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const naive = Date.parse(`${ymd}T00:00:00.000Z`) + (h * 60 + m) * 60000;
  let utc = naive - tzOffsetMinutes(new Date(naive), timeZone) * 60000;
  utc = naive - tzOffsetMinutes(new Date(utc), timeZone) * 60000;
  return new Date(utc);
}

/** "YYYY-MM-DD HH:mm" in a zone. */
export function formatLocal(at: Date, timeZone: string): string {
  const shifted = new Date(
    at.getTime() + tzOffsetMinutes(at, timeZone) * 60000,
  );
  return shifted.toISOString().slice(0, 16).replace('T', ' ');
}

export function todayIn(timeZone: string, now = new Date()): string {
  return formatLocal(now, timeZone).slice(0, 10);
}

// ---------------------------------------------------------------- FX

export const FALLBACK_RATES: Record<string, Record<string, number>> = {
  // Only used when the FX API cannot be reached while seeding (the console says so).
  EGP: {
    USD: 0.02044,
    EUR: 0.01755,
    GBP: 0.01532,
    AED: 0.07507,
    SAR: 0.07665,
    JPY: 3.06,
  },
  USD: {
    EGP: 48.92,
    EUR: 0.8586,
    GBP: 0.7495,
    AED: 3.6725,
    SAR: 3.75,
    JPY: 149.7,
  },
};

/**
 * FX1: fetch today's rates for bases EGP and USD from the same provider the app uses
 * and store them the way ExchangeRatesService caches them (one doc per base).
 */
export async function refreshFxCache(
  m: EvalModels,
  currencies: string[],
  opts: { offline?: boolean } = {},
): Promise<string[]> {
  const notes: string[] = [];
  const apiKey = process.env.FXRATES_API_KEY;
  for (const base of ['EGP', 'USD']) {
    const wanted = currencies.filter((c) => c !== base);
    let date = new Date().toISOString();
    let rates: Record<string, number> | null = null;
    if (!opts.offline && apiKey) {
      try {
        const url = new URL(
          process.env.FXRATES_API_URL || 'https://api.fxratesapi.com/latest',
        );
        url.searchParams.set('api_key', apiKey);
        url.searchParams.set('base', base);
        url.searchParams.set('currencies', wanted.join(','));
        url.searchParams.set('format', 'json');
        const res = await fetch(url.toString(), {
          signal: AbortSignal.timeout(10000),
        });
        const data = (await res.json()) as {
          success?: boolean;
          date?: string;
          rates?: Record<string, number>;
        };
        if (res.ok && data.success === true && data.rates) {
          rates = Object.fromEntries(
            Object.entries(data.rates).filter(
              ([c, r]) =>
                /^[A-Z]{3}$/.test(c) && typeof r === 'number' && r > 0,
            ),
          );
          date = data.date ?? date;
        }
      } catch {
        rates = null;
      }
    }
    if (!rates || wanted.some((c) => !rates![c])) {
      const existing = (await m.exchangeRate
        .findOne({ base })
        .lean()
        .exec()) as { date?: string } | null;
      if (existing) {
        notes.push(
          `FX ${base}: API not reachable - kept the rates already cached (${String(existing.date).slice(0, 10)})`,
        );
        continue;
      }
      rates = { ...FALLBACK_RATES[base], ...(rates ?? {}) };
      notes.push(
        `FX ${base}: API not reachable (or FXRATES_API_KEY/FXRATES_API_URL not set) - stored fallback rates instead`,
      );
    } else {
      notes.push(`FX ${base}: live rates of ${date.slice(0, 10)} cached`);
    }
    await m.exchangeRate.updateOne(
      { base },
      { $set: { date, rates, fetchedAt: new Date() } },
      { upsert: true },
    );
  }
  return notes;
}
