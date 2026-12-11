import { randomBytes, randomInt, randomUUID } from 'crypto';
import { Types } from 'mongoose';

import { BlogPostStatus } from '../../blog/schemas/blog-post.schema';
import {
  AccountStatus,
  BookingStatus,
  FlightStatus,
  ProviderType,
  Role,
} from '../../common/enums';
import {
  AuditAction,
  AuditTargetType,
} from '../../audit/schemas/audit-log.schema';
import { CabinClass } from '../../flights/enums/cabin-class.enum';
import { PassengerType } from '../../flight-bookings/enums/passenger-type.enum';
import { NotificationType } from '../../notifications/schemas/notification.schema';
import {
  PaymentBookingType,
  RefundReason,
  RefundStatus,
} from '../../payments/enums/payment.enums';
import {
  ReportStatus,
  ReportTargetType,
} from '../../reports/schemas/report.schema';
import { PALETTES, SceneKind, scenePng } from './eval-assets';
import {
  DAY_MS,
  EvalModels,
  addDays,
  formatLocal,
  localToUtc,
  utcDay,
} from './eval-common';

/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-return -- seed rows are built from loosely typed mongoose documents */

export interface AirportRef {
  iata: string;
  name: string;
  cityId: string;
  timeZone: string;
}

/** A booking that needs a real Stripe test PaymentIntent. */
export interface PaymentJob {
  key: string;
  bookingType: PaymentBookingType;
  bookingId: Types.ObjectId;
  userId: Types.ObjectId;
  amount: number;
  /** paid = succeeded PI; refunded = succeeded PI + refund; expired = PI created then cancelled */
  mode: 'paid' | 'refunded' | 'expired';
  refundAmount?: number;
  at: Date;
  refundAt?: Date;
}

export interface PaymentGateway {
  pay(amount: number, metadata: Record<string, string>): Promise<string>;
  refund(paymentIntentId: string, amount: number): Promise<string>;
  expire(amount: number, metadata: Record<string, string>): Promise<string>;
}

const REF_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const EVAL_EMAIL_DOMAIN = 'example.com';
const mail = (local: string) => `${local}@${EVAL_EMAIL_DOMAIN}`;

/** Seed IDs from the CMS Seed List -> account details. */
export const ACCOUNTS = {
  U1: {
    email: mail('u1'),
    name: 'Laila Hassan',
    note: 'Main traveler (pref. EGP). Owns I1-I5, P1, P2, FB1, FB2, FB6, HB1, HB2, HB6',
  },
  U2: {
    email: mail('u2'),
    name: 'Omar Farouk',
    note: 'Second traveler. Owns P3, I3c, I7, FB3, FB5, FB7, HB3, HB4, HB5. S1 session account',
  },
  U3: { email: mail('u3'), name: 'Sara Adel', note: 'Suspended traveler' },
  U4: {
    email: mail('u4'),
    name: 'Karim Nabil',
    note: 'Locked traveler (lock re-applied by seed:eval:reapply)',
  },
  U5: {
    email: mail('u5'),
    name: 'Mona Samir',
    note: 'Disposable traveler: P15, I6, comment on P2, review in RV1, no upcoming bookings',
  },
  U6: {
    email: mail('u6'),
    name: 'Youssef Tarek',
    note: 'For suspension: FB4 Confirmed + published post P16',
  },
  U7: {
    email: mail('u7'),
    name: 'Nour Ibrahim',
    note: 'For admin password reset (known password)',
  },
  M1: {
    email: mail('m1'),
    name: 'Hany Mostafa',
    note: 'Airline moderator of AL1 Lotus Air',
  },
  M2: {
    email: mail('m2'),
    name: 'Dina Kamal',
    note: 'Airline moderator of AL2 Sahara Skies',
  },
  M3: {
    email: mail('m3'),
    name: 'Ahmed Fathy',
    note: 'Hotel moderator of H1 Nile View Hotel',
  },
  M4: {
    email: mail('m4'),
    name: 'Rana Gamal',
    note: 'Hotel moderator of H2 Garden City Inn',
  },
  M5: {
    email: mail('m5'),
    name: 'Tamer Wael',
    note: 'Airline moderator of AL4 Oasis Jet',
  },
} as const;
export type AccountId = keyof typeof ACCOUNTS;

const EXTRA_NAMES = [
  'Hana Mahmoud',
  'Mostafa Adel',
  'Salma Reda',
  'Khaled Samy',
  'Yasmin Ashraf',
  'Amr Lotfy',
  'Farida Hosny',
  'Seif Magdy',
  'Nada Sherif',
  'Tarek Zaki',
  'Malak Hesham',
];
export const EXTRA_ACCOUNTS = EXTRA_NAMES.map((name, i) => ({
  id: `X${String(i + 1).padStart(2, '0')}`,
  email: mail(`x${String(i + 1).padStart(2, '0')}`),
  name,
}));

export const LIVE_EMAILS = {
  newModerator: mail('newmod'),
  newModerator2: mail('newmod2'),
  registration: mail('newuser'),
  registration2: mail('newuser2'),
};

export const AIRLINES = {
  AL1: { name: 'Lotus Air', code: 'LT' },
  AL2: { name: 'Sahara Skies', code: 'SH' },
  AL4: { name: 'Oasis Jet', code: 'OJ' },
};
export const LIVE_PROVIDERS = {
  AL3: { name: 'Scarab Airways', code: 'SC', file: 'eval-files/al3-logo.png' },
  H3: {
    name: 'Sphinx Garden Hotel',
    address: '5 Al Ahram Street, Giza',
    city: 'Cairo',
    country: 'Egypt',
    file: 'eval-files/h3-photo.png',
  },
};
export const EMPTY_SEARCH = { from: 'CAI', to: 'HND', offset: 5 };

type Cabin = {
  cabinClass: CabinClass;
  price: number;
  totalSeats: number;
  availableSeats: number;
  freeBaggageCount: number;
  baggageMaxWeightKg: number;
};

export class EvalBuilder {
  readonly rows = new Map<keyof EvalModels, any[]>();
  readonly payments: PaymentJob[] = [];
  readonly refs: Record<string, any> = {};
  readonly users: Record<string, any> = {};
  readonly sheet: string[] = [];
  private readonly D: string;
  private readonly now: Date;

  constructor(
    private readonly m: EvalModels,
    private readonly opts: {
      date: string;
      now: Date;
      passwordHash: string;
      adminId: Types.ObjectId;
      airports: Map<string, AirportRef>;
      cityIds: Map<string, string>; // official name -> cityId
    },
  ) {
    this.D = opts.date;
    this.now = opts.now;
  }

  // ------------------------------------------------------------ helpers

  private add(
    model: keyof EvalModels,
    data: Record<string, any>,
    createdAt?: Date,
  ): any {
    const doc = new (this.m[model] as any)(data);
    const at = createdAt ?? this.now;
    doc.set('createdAt', at);
    doc.set('updatedAt', data.updatedAt ?? at);
    if (!this.rows.has(model)) this.rows.set(model, []);
    this.rows.get(model)!.push(doc);
    return doc;
  }

  /** D+n as YYYY-MM-DD */
  private ymd(n: number): string {
    return addDays(this.D, n);
  }

  /** D+n midnight UTC */
  private day(n: number): Date {
    return utcDay(this.ymd(n));
  }

  /** D+n at a time of day in Cairo, for createdAt-style stamps in the past */
  private at(n: number, hhmm = '12:00'): Date {
    return localToUtc(this.ymd(n), hhmm, 'Africa/Cairo');
  }

  private minutesAgo(min: number): Date {
    return new Date(this.now.getTime() - min * 60000);
  }

  private cityId(name: string): string {
    const id = this.opts.cityIds.get(name);
    if (!id) throw new Error(`"${name}" is not an official city`);
    return id;
  }

  private image(
    context: string,
    kind: SceneKind,
    palette: keyof typeof PALETTES,
    createdAt?: Date,
  ): string {
    const data = scenePng({
      kind,
      ...PALETTES[palette],
      width: kind === 'logo' ? 256 : 640,
      height: kind === 'logo' ? 256 : 400,
    });
    const filename = `${randomUUID()}.png`;
    this.add(
      'uploadedImage',
      { filename, mimeType: 'image/png', size: data.length, context, data },
      createdAt,
    );
    return `/api/uploads/images/${filename}`;
  }

  private user(
    id: string,
    email: string,
    name: string,
    extra: Record<string, any> = {},
    createdAt?: Date,
  ) {
    const doc = this.add(
      'user',
      {
        name,
        email,
        passwordHash: this.opts.passwordHash,
        preferredCurrency: 'EGP',
        role: Role.USER,
        status: AccountStatus.ACTIVE,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        consentAcceptedAt: createdAt ?? this.at(-60),
        emailVerified: true,
        refreshTokens: [],
        ...extra,
      },
      createdAt ?? this.at(-60),
    );
    this.users[id] = doc;
    return doc;
  }

  // ------------------------------------------------------------ build

  build(): void {
    this.buildAccounts();
    this.buildFlights();
    this.buildHotels();
    this.buildItineraries();
    this.buildBlog();
    this.buildAdmin();
    this.buildNotifications();
  }

  private buildAccounts() {
    const ago = (n: number) => this.at(-n);
    this.user(
      'U1',
      ACCOUNTS.U1.email,
      ACCOUNTS.U1.name,
      { phone: '+201001234567' },
      ago(90),
    );
    this.user(
      'U2',
      ACCOUNTS.U2.email,
      ACCOUNTS.U2.name,
      { phone: '+201112345678' },
      ago(80),
    );
    this.user(
      'U3',
      ACCOUNTS.U3.email,
      ACCOUNTS.U3.name,
      { status: AccountStatus.SUSPENDED },
      ago(70),
    );
    this.user('U4', ACCOUNTS.U4.email, ACCOUNTS.U4.name, {}, ago(65));
    this.user('U5', ACCOUNTS.U5.email, ACCOUNTS.U5.name, {}, ago(75));
    this.user('U6', ACCOUNTS.U6.email, ACCOUNTS.U6.name, {}, ago(60));
    this.user('U7', ACCOUNTS.U7.email, ACCOUNTS.U7.name, {}, ago(55));
    EXTRA_ACCOUNTS.forEach((x, i) =>
      this.user(x.id, x.email, x.name, {}, ago(85 - i)),
    );
  }

  private moderator(
    id: 'M1' | 'M2' | 'M3' | 'M4' | 'M5',
    provider: any,
    type: ProviderType,
  ) {
    const acc = ACCOUNTS[id];
    this.user(
      id,
      acc.email,
      acc.name,
      {
        role:
          type === ProviderType.AIRLINE
            ? Role.AIRLINE_MODERATOR
            : Role.HOTEL_MODERATOR,
        providerType: type,
        providerId: provider._id,
        preferredCurrency: undefined,
      },
      this.at(-100),
    );
  }

  // ------------------------------------------------------------ flights

  private cabins(
    econ: [number, number, number],
    bus?: [number, number, number],
  ): Cabin[] {
    const out: Cabin[] = [
      {
        cabinClass: CabinClass.ECONOMY,
        price: econ[0],
        totalSeats: econ[1],
        availableSeats: econ[2],
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
      },
    ];
    if (bus)
      out.push({
        cabinClass: CabinClass.BUSINESS,
        price: bus[0],
        totalSeats: bus[1],
        availableSeats: bus[2],
        freeBaggageCount: 2,
        baggageMaxWeightKg: 32,
      });
    return out;
  }

  private flight(
    key: string,
    airline: any,
    num: string,
    from: string,
    to: string,
    dayOffset: number,
    localTime: string,
    minutes: number,
    cabins: Cabin[],
    status = FlightStatus.SCHEDULED,
  ) {
    const dep = this.opts.airports.get(from);
    const arr = this.opts.airports.get(to);
    if (!dep || !arr) throw new Error(`Unknown airport ${from} or ${to}`);
    const departureTimeUtc = localToUtc(
      this.ymd(dayOffset),
      localTime,
      dep.timeZone,
    );
    const doc = this.add(
      'flight',
      {
        flightNumber: num,
        airlineId: airline._id,
        airlineName: airline.name,
        airlineLogo: airline.logo,
        departureAirport: from,
        arrivalAirport: to,
        departureTimeUtc,
        departureLocalDate: this.ymd(dayOffset),
        arrivalTimeUtc: new Date(departureTimeUtc.getTime() + minutes * 60000),
        status,
        cabins,
        extraBagPrice: airline.extraBagPrice,
        maxExtraBagsPerPassenger: airline.maxExtraBagsPerPassenger,
        cancellationPolicy: airline.cancellationPolicy.map((t: any) => ({
          daysBeforeDeparture: t.daysBeforeDeparture,
          refundPercentage: t.refundPercentage,
        })),
      },
      this.at(Math.min(dayOffset, 0) - 40),
    );
    this.refs[key] = doc;
    return doc;
  }

  private flightBooking(
    key: string,
    user: any,
    flight: any,
    cabin: CabinClass,
    status: BookingStatus,
    createdAt: Date,
    extra: Record<string, any> = {},
  ) {
    const c = flight.cabins.find((x: any) => x.cabinClass === cabin);
    const total = c.price;
    const id = new Types.ObjectId();
    const ref = `FB-${Array.from({ length: 6 }, () => REF_CHARS[randomInt(REF_CHARS.length)]).join('')}`;
    const passport = `A${randomInt(10000000, 99999999)}`;
    const doc = this.add(
      'flightBooking',
      {
        _id: id,
        bookingReference: ref,
        user: user._id,
        status,
        isRoundTrip: false,
        segments: [
          {
            flightId: flight._id,
            flightNumber: flight.flightNumber,
            airlineId: flight.airlineId,
            airlineName: flight.airlineName,
            departureAirport: flight.departureAirport,
            arrivalAirport: flight.arrivalAirport,
            departureTime: flight.departureTimeUtc,
            arrivalTime: flight.arrivalTimeUtc,
            cabinClass: cabin,
            seatPrice: c.price,
            seatCount: 1,
          },
        ],
        passengers: [
          {
            fullName: user.name,
            dateOfBirth: new Date('1996-04-12T00:00:00.000Z'),
            passportNumber: passport,
            type: PassengerType.ADULT,
            extraBags: 0,
            extraBaggageWeightsKg: [],
            extraBaggageFee: 0,
          },
        ],
        totalSeats: 1,
        fareTotal: total,
        baggageTotal: 0,
        totalAmount: total,
        currency: 'EGP',
        expiresAt: new Date(createdAt.getTime() + 10 * 60000),
        ...extra,
      },
      createdAt,
    );
    this.refs[key] = doc;
    return doc;
  }

  private buildFlights() {
    const al = (
      key: 'AL1' | 'AL2' | 'AL4',
      palette: keyof typeof PALETTES,
      tiers: [number, number][],
      bagPrice: number,
      maxBags: number,
    ) => {
      const logo = this.image('airline-logo', 'logo', palette, this.at(-100));
      const doc = this.add(
        'airline',
        {
          ...AIRLINES[key],
          logo,
          isActive: true,
          extraBagPrice: bagPrice,
          maxExtraBagsPerPassenger: maxBags,
          cancellationPolicy: tiers.map(([d, p]) => ({
            daysBeforeDeparture: d,
            refundPercentage: p,
          })),
        },
        this.at(-100),
      );
      this.refs[key] = doc;
      return doc;
    };
    const AL1 = al(
      'AL1',
      'teal',
      [
        [7, 100],
        [3, 50],
        [1, 20],
      ],
      200,
      2,
    );
    const AL2 = al(
      'AL2',
      'dawn',
      [
        [7, 100],
        [2, 30],
      ],
      250,
      1,
    );
    const AL4 = al(
      'AL4',
      'dusk',
      [
        [5, 80],
        [1, 10],
      ],
      300,
      1,
    );
    this.moderator('M1', AL1, ProviderType.AIRLINE);
    this.moderator('M2', AL2, ProviderType.AIRLINE);
    this.moderator('M5', AL4, ProviderType.AIRLINE);

    const F1 = this.flight(
      'F1',
      AL1,
      'LT101',
      'CAI',
      'LXR',
      5,
      '08:30',
      65,
      this.cabins([1000, 60, 60], [2000, 12, 12]),
    );
    this.flight(
      'F2',
      AL1,
      'LT102',
      'LXR',
      'CAI',
      9,
      '19:00',
      70,
      this.cabins([1000, 60, 60], [2000, 12, 12]),
    );
    this.flight(
      'F3',
      AL1,
      'LT301',
      'CAI',
      'DXB',
      14,
      '14:00',
      225,
      this.cabins([2500, 30, 1], [5000, 8, 8]),
    );
    const F4 = this.flight(
      'F4',
      AL1,
      'LT201',
      'CAI',
      'DXB',
      5,
      '10:15',
      225,
      this.cabins([1000, 40, 38], [2400, 8, 8]),
    );
    const F5 = this.flight(
      'F5',
      AL1,
      'LT401',
      'DXB',
      'CAI',
      11,
      '16:00',
      250,
      this.cabins([1500, 40, 39], [3200, 8, 8]),
    );
    const F6 = this.flight(
      'F6',
      AL1,
      'LT501',
      'CAI',
      'LHR',
      -10,
      '09:00',
      330,
      this.cabins([3000, 40, 39], [6500, 8, 8]),
      FlightStatus.DEPARTED,
    );
    const F7 = this.flight(
      'F7',
      AL1,
      'LT701',
      'CAI',
      'LHR',
      15,
      '09:00',
      330,
      this.cabins([3000, 40, 40], [6500, 8, 8]),
    );
    this.flight(
      'F8',
      AL2,
      'SH801',
      'CAI',
      'RUH',
      7,
      '11:00',
      140,
      this.cabins([1800, 50, 50]),
    );
    const F9 = this.flight(
      'F9',
      AL4,
      'OJ901',
      'CAI',
      'FRA',
      10,
      '13:00',
      270,
      this.cabins([2800, 40, 39]),
    );
    this.flight(
      'F10',
      AL2,
      'SH110',
      'DXB',
      'CAI',
      5,
      '07:30',
      250,
      this.cabins([1600, 50, 50]),
    );
    this.flight(
      'F11',
      AL2,
      'SH111',
      'CAI',
      'DXB',
      8,
      '20:00',
      225,
      this.cabins([1600, 50, 50]),
    );

    const U = this.users;
    const paid = (
      key: string,
      user: any,
      flight: any,
      created: Date,
      status = BookingStatus.CONFIRMED,
    ) => {
      const b = this.flightBooking(
        key,
        user,
        flight,
        CabinClass.ECONOMY,
        status,
        created,
        {
          policyAcceptedAt: created,
          paidAt: new Date(created.getTime() + 2 * 60000),
        },
      );
      this.payments.push({
        key,
        bookingType: PaymentBookingType.FLIGHT,
        bookingId: b._id,
        userId: user._id,
        amount: b.totalAmount,
        mode: 'paid',
        at: created,
      });
      return b;
    };
    paid('FB1', U.U1, F4, this.at(-6, '10:20'));
    paid('FB3', U.U2, F4, this.at(-3, '18:05'));
    paid('FB4', U.U6, F9, this.at(-2, '09:40'));
    paid('FB5', U.U2, F5, this.at(-2, '21:15'));
    paid('FB6', U.U1, F6, this.at(-25, '15:30'), BookingStatus.COMPLETED);

    // FB2: U1 cancelled F7 well before departure -> 100% refunded on Stripe
    const fb2Created = this.at(-5, '11:00');
    const fb2Cancelled = this.at(-4, '16:45');
    const fb2 = this.flightBooking(
      'FB2',
      U.U1,
      F7,
      CabinClass.ECONOMY,
      BookingStatus.CANCELLED,
      fb2Created,
      {
        policyAcceptedAt: fb2Created,
        paidAt: new Date(fb2Created.getTime() + 2 * 60000),
        cancellation: {
          cancelledAt: fb2Cancelled,
          refundAmount: 3000,
          refundPercentage: 100,
          refundStatus: RefundStatus.REFUNDED,
          reason: 'Change of plans',
        },
      },
    );
    fb2.set('updatedAt', fb2Cancelled);
    this.payments.push({
      key: 'FB2',
      bookingType: PaymentBookingType.FLIGHT,
      bookingId: fb2._id,
      userId: U.U1._id,
      amount: 3000,
      mode: 'refunded',
      refundAmount: 3000,
      at: fb2Created,
      refundAt: fb2Cancelled,
    });

    // FB7: U2 hold on F1 that expired (seats already released, PI cancelled)
    const fb7Created = this.minutesAgo(120);
    const fb7 = this.flightBooking(
      'FB7',
      U.U2,
      F1,
      CabinClass.ECONOMY,
      BookingStatus.EXPIRED,
      fb7Created,
    );
    fb7.set('updatedAt', new Date(fb7Created.getTime() + 11 * 60000));
    this.payments.push({
      key: 'FB7',
      bookingType: PaymentBookingType.FLIGHT,
      bookingId: fb7._id,
      userId: U.U2._id,
      amount: 1000,
      mode: 'expired',
      at: fb7Created,
    });

    const f7 = this.refs.F7;
    const dep = this.opts.airports.get('CAI')!;
    const arr = this.opts.airports.get('LHR')!;
    this.sheet.push(
      `F7 time-zone flight LT701 CAI -> LHR: departs ${formatLocal(f7.departureTimeUtc, dep.timeZone)} local (${dep.timeZone}) = ${f7.departureTimeUtc.toISOString().slice(0, 16).replace('T', ' ')} UTC; ` +
        `arrives ${formatLocal(f7.arrivalTimeUtc, arr.timeZone)} local (${arr.timeZone}) = ${f7.arrivalTimeUtc.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    );
  }

  // ------------------------------------------------------------ hotels

  private buildHotels() {
    const U = this.users;
    const hotel = (
      key: string,
      data: Record<string, any>,
      policy: { in: string; out: string },
      photos: [SceneKind, keyof typeof PALETTES][],
    ) => {
      const doc = this.add(
        'hotel',
        {
          ...data,
          cityId: this.cityId(data.city),
          countryCode: 'EG',
          country: 'Egypt',
          photos: photos.map(([k, p]) =>
            this.image('hotel', k, p, this.at(-100)),
          ),
          isActive: true,
        },
        this.at(-100),
      );
      this.add(
        'hotelPolicy',
        {
          hotelId: doc._id,
          checkInTime: policy.in,
          checkOutTime: policy.out,
          cancellationTiers: [
            { daysBefore: 7, refundPercentage: 100 },
            { daysBefore: 3, refundPercentage: 50 },
            { daysBefore: 1, refundPercentage: 20 },
          ],
        },
        this.at(-100),
      );
      this.refs[key] = doc;
      return doc;
    };
    const H1 = hotel(
      'H1',
      {
        name: 'Nile View Hotel',
        address: '12 Corniche El Nil, Garden City',
        city: 'Cairo',
        description:
          'A riverside hotel in Garden City with Nile-view rooms, a rooftop pool and breakfast on the terrace.',
        starClass: 4,
        amenities: [
          'Free Wi-Fi',
          'Rooftop pool',
          'Breakfast included',
          'Gym',
          'Airport shuttle',
          'Spa',
        ],
      },
      { in: '14:00', out: '12:00' },
      [
        ['nile', 'dawn'],
        ['room', 'sand'],
        ['city', 'dusk'],
      ],
    );
    const H2 = hotel(
      'H2',
      {
        name: 'Garden City Inn',
        address: '8 Kasr El Ainy Street, Garden City',
        city: 'Cairo',
        description: 'A quiet guesthouse a short walk from Tahrir Square.',
        starClass: 3,
        amenities: ['Free Wi-Fi', 'Breakfast included'],
      },
      { in: '15:00', out: '11:00' },
      [
        ['room', 'noon'],
        ['city', 'noon'],
      ],
    );
    const H4 = hotel(
      'H4',
      {
        name: 'Karnak Palace Hotel',
        address: '22 Corniche El Nil, East Bank',
        city: 'Luxor',
        description:
          'Family-run hotel on the East Bank, minutes from Karnak Temple.',
        starClass: 4,
        amenities: ['Free Wi-Fi', 'Pool', 'Garden', 'Breakfast included'],
      },
      { in: '14:00', out: '12:00' },
      [
        ['temple', 'dawn'],
        ['nile', 'dusk'],
      ],
    );
    this.moderator('M3', H1, ProviderType.HOTEL);
    this.moderator('M4', H2, ProviderType.HOTEL);

    const room = (
      key: string,
      h: any,
      name: string,
      type: string,
      beds: number,
      occ: number,
      price: number,
    ) => {
      const doc = this.add(
        'room',
        {
          hotelId: h._id,
          name,
          type,
          numberOfBeds: beds,
          maxOccupancy: occ,
          pricePerNight: price,
          isActive: true,
        },
        this.at(-100),
      );
      this.refs[key] = doc;
      return doc;
    };
    const avail = (
      r: any,
      from: number,
      to: number,
      status: 'Available' | 'Blocked' = 'Available',
    ) =>
      this.add(
        'roomAvailability',
        {
          roomId: r._id,
          startDate: this.day(from),
          endDate: this.day(to),
          status,
        },
        this.at(-30),
      );

    const R = {
      R1: room('R1', H1, '101', 'Double', 1, 2, 1000),
      R2: room('R2', H1, '102', 'Deluxe Double', 1, 2, 1500),
      R3: room('R3', H1, '103', 'Twin', 2, 2, 1200),
      R4: room('R4', H1, '104', 'Double', 1, 2, 1100),
      R5: room('R5', H1, '105', 'Double', 1, 2, 1300),
      R6: room('R6', H1, '106', 'Suite', 1, 2, 2000),
      R7: room('R7', H1, '107', 'Suite', 1, 2, 2000),
      R8: room('R8', H1, '108', 'Standard', 1, 2, 900),
    };
    for (const [k, r] of Object.entries(R)) {
      if (k === 'R5') {
        avail(r, 1, 5);
        avail(r, 5, 9, 'Blocked');
        avail(r, 9, 31);
      } else {
        avail(r, 1, 31);
      }
    }
    for (const r of [
      room('H2-201', H2, '201', 'Double', 1, 2, 800),
      room('H2-202', H2, '202', 'Twin', 2, 2, 800),
    ])
      avail(r, 1, 31);
    for (const r of [
      room('H4-301', H4, '301', 'Nile View Double', 1, 2, 1400),
      room('H4-302', H4, '302', 'Double', 1, 2, 1100),
    ])
      avail(r, 1, 31);

    const hotelBooking = (
      key: string,
      user: any,
      r: any,
      inDay: number,
      outDay: number,
      status: BookingStatus,
      created: Date,
      extra: Record<string, any> = {},
    ) => {
      const nights = outDay - inDay;
      const reference =
        status === BookingStatus.EXPIRED
          ? undefined
          : `HB-${randomBytes(5).toString('hex').toUpperCase()}`;
      const doc = this.add(
        'hotelBooking',
        {
          userId: user._id,
          hotelId: r.hotelId,
          rooms: [
            {
              roomId: r._id,
              name: r.name,
              type: r.type,
              maxOccupancy: r.maxOccupancy,
              pricePerNight: r.pricePerNight,
              adults: 2,
              children: [],
            },
          ],
          checkIn: this.day(inDay),
          checkOut: this.day(outDay),
          nights,
          totalPrice: nights * r.pricePerNight,
          status,
          reference,
          ...(status === BookingStatus.EXPIRED
            ? { holdExpiresAt: new Date(created.getTime() + 10 * 60000) }
            : {
                policiesAcceptedAt: created,
                confirmedAt: new Date(created.getTime() + 2 * 60000),
              }),
          ...extra,
        },
        created,
      );
      this.refs[key] = doc;
      if (status !== BookingStatus.EXPIRED && !extra.cancelledAt) {
        this.payments.push({
          key,
          bookingType: PaymentBookingType.HOTEL,
          bookingId: doc._id,
          userId: user._id,
          amount: doc.totalPrice,
          mode: 'paid',
          at: created,
        });
      }
      return doc;
    };

    hotelBooking(
      'HB1',
      U.U1,
      R.R7,
      -10,
      -7,
      BookingStatus.COMPLETED,
      this.at(-30, '13:10'),
    );
    hotelBooking(
      'HB2',
      U.U1,
      R.R1,
      20,
      22,
      BookingStatus.CONFIRMED,
      this.at(-4, '20:30'),
    );
    hotelBooking(
      'HB4',
      U.U2,
      R.R8,
      5,
      6,
      BookingStatus.CONFIRMED,
      this.at(-3, '12:45'),
    );
    hotelBooking(
      'HB5',
      U.U2,
      R.R4,
      6,
      7,
      BookingStatus.CONFIRMED,
      this.at(-3, '12:55'),
    );
    const hb3Created = this.minutesAgo(180);
    const hb3 = hotelBooking(
      'HB3',
      U.U2,
      R.R3,
      10,
      11,
      BookingStatus.EXPIRED,
      hb3Created,
    );
    hb3.set('updatedAt', new Date(hb3Created.getTime() + 11 * 60000));
    this.payments.push({
      key: 'HB3',
      bookingType: PaymentBookingType.HOTEL,
      bookingId: hb3._id,
      userId: U.U2._id,
      amount: hb3.totalPrice,
      mode: 'expired',
      at: hb3Created,
    });
    const hb6Created = this.at(-6, '09:00');
    const hb6Cancelled = this.at(-2, '17:20');
    const hb6 = hotelBooking(
      'HB6',
      U.U1,
      R.R2,
      12,
      14,
      BookingStatus.CANCELLED,
      hb6Created,
      {
        cancelledAt: hb6Cancelled,
        refundAmount: 3000,
        refundPercentage: 100,
      },
    );
    hb6.set('updatedAt', hb6Cancelled);
    this.payments.push({
      key: 'HB6',
      bookingType: PaymentBookingType.HOTEL,
      bookingId: hb6._id,
      userId: U.U1._id,
      amount: 3000,
      mode: 'refunded',
      refundAmount: 3000,
      at: hb6Created,
      refundAt: hb6Cancelled,
    });

    // RV1: 11 reviews on H1 from Completed stays (U5 + X01..X10), all different dates
    const reviewers = [
      U.U5,
      ...EXTRA_ACCOUNTS.slice(0, 10).map((x) => U[x.id]),
    ];
    const ratings = [5, 4, 5, 4, 3, 5, 4, 4, 5, 3, 4];
    const comments = [
      'Lovely Nile view from the room and very friendly staff.',
      'Great breakfast on the terrace, room was a bit small.',
      'Perfect location for exploring downtown Cairo.',
      'Clean rooms and a quick check-in. Would stay again.',
      'Good value, but the Wi-Fi was slow in the evening.',
      'The rooftop pool at sunset is unbeatable.',
      'Helpful front desk, they booked our Giza tour.',
      'Comfortable beds and quiet at night.',
      'Excellent service from arrival to check-out.',
      'Average stay, the street noise was noticeable.',
      'Nice spa and gym, breakfast had lots of choice.',
    ];
    const rooms = [R.R2, R.R3, R.R8, R.R1, R.R4];
    reviewers.forEach((u, i) => {
      const inDay = -(20 + i * 6);
      const b = hotelBooking(
        `RV1-${i + 1}`,
        u,
        rooms[i % rooms.length],
        inDay,
        inDay + 2,
        BookingStatus.COMPLETED,
        this.at(inDay - 14, '10:00'),
      );
      const reviewAt = this.at(
        inDay + 3,
        `${String(9 + (i % 9)).padStart(2, '0')}:30`,
      );
      const review = this.add(
        'review',
        {
          userId: u._id,
          hotelId: H1._id,
          bookingId: b._id,
          rating: ratings[i],
          comment: comments[i],
          hidden: false,
        },
        reviewAt,
      );
      this.refs[`RV1-${i + 1}-review`] = review;
    });
  }

  // ------------------------------------------------------------ itineraries

  private itinerary(
    key: string,
    owner: any,
    title: string,
    startOffset: number,
    isPublic: boolean,
    cities: string[],
    updatedAt: Date,
    createdAt: Date,
    extra: Record<string, any> = {},
  ) {
    const it = this.add(
      'itinerary',
      {
        owner: owner._id,
        title,
        countries: ['Egypt'],
        startDate: this.day(startOffset),
        isPublic,
        clonedFrom: null,
        isHidden: false,
        updatedAt,
        ...extra,
      },
      createdAt,
    );
    const days = cities.map((city, i) =>
      this.add(
        'itineraryDay',
        { itinerary: it._id, order: i + 1, city, cityId: this.cityId(city) },
        createdAt,
      ),
    );
    this.refs[key] = it;
    this.refs[`${key}-days`] = days;
    return { it, days };
  }

  private activity(
    it: any,
    day: any,
    order: number,
    title: string,
    data: Record<string, any> = {},
  ) {
    return this.add(
      'activity',
      { itinerary: it._id, day: day._id, title, order, images: [], ...data },
      it.createdAt,
    );
  }

  private budget(
    it: any,
    day: any,
    category: string,
    amount: number,
    description: string,
    currency = 'EGP',
  ) {
    return this.add(
      'budgetEntry',
      {
        itinerary: it._id,
        day: day._id,
        category,
        amount,
        currency,
        description,
      },
      it.createdAt,
    );
  }

  private transport(
    it: any,
    day: any,
    fromCity: string,
    toCity: string,
    mode: string,
    amount: number,
    currency = 'EGP',
  ) {
    return this.add(
      'transportCost',
      {
        itinerary: it._id,
        day: day._id,
        fromCity,
        toCity,
        mode,
        amount,
        currency,
      },
      it.createdAt,
    );
  }

  private buildItineraries() {
    const U = this.users;

    // I1 private, 4 days, notes + an activity every day
    const i1 = this.itinerary(
      'I1',
      U.U1,
      'Cairo and Luxor highlights',
      5,
      false,
      ['Cairo', 'Cairo', 'Luxor', 'Luxor'],
      this.at(-1, '21:00'),
      this.at(-12),
    );
    const notes1 = [
      'Arrive in the morning, check in and keep the afternoon for the pyramids.',
      'Museum day, then dinner by the Nile in Zamalek.',
      'Early flight to Luxor; East Bank temples.',
      'West Bank by felucca and taxi; fly back in the evening.',
    ];
    i1.days.forEach((d: any, i: number) => d.set('notes', notes1[i]));
    this.activity(i1.it, i1.days[0], 1, 'Giza Pyramids and Sphinx', {
      startTime: '14:00',
      endTime: '17:30',
      description: 'Guided visit of the plateau.',
    });
    this.activity(i1.it, i1.days[1], 1, 'Grand Egyptian Museum', {
      startTime: '09:30',
      endTime: '13:00',
    });
    this.activity(i1.it, i1.days[2], 1, 'Karnak Temple Complex', {
      startTime: '15:00',
      endTime: '18:00',
    });
    this.activity(i1.it, i1.days[3], 1, 'Valley of the Kings', {
      startTime: '07:00',
      endTime: '11:00',
    });

    // I2 public "Nile", 5 days, activities with images, budget and transport
    const i2 = this.itinerary(
      'I2',
      U.U1,
      'Nile escape: Cairo to Luxor',
      30,
      true,
      ['Cairo', 'Cairo', 'Luxor', 'Luxor', 'Luxor'],
      this.at(-3, '19:00'),
      this.at(-20),
    );
    const notes2 = [
      'Settle in near the river.',
      'Old Cairo and Khan el-Khalili.',
      'Sleeper train night behind us; Karnak at sunset.',
      'Balloon ride and the West Bank.',
      'Slow morning, Luxor Museum, then home.',
    ];
    i2.days.forEach((d: any, i: number) => d.set('notes', notes2[i]));
    const a2 = [
      ['Giza Pyramids and Sphinx', 'pyramids', 'dawn', 400],
      ['Felucca ride on the Nile', 'nile', 'dusk', 300],
      ['Karnak Temple Complex', 'temple', 'dawn', 600],
      ['Hot-air balloon over the West Bank', 'nile', 'noon', 2500],
      ['Luxor Museum', 'temple', 'sand', 300],
    ] as const;
    a2.forEach(([title, kind, palette, cost], i) =>
      this.activity(i2.it, i2.days[i], 1, title, {
        startTime: '10:00',
        endTime: '13:00',
        images: [this.image('activity', kind, palette, i2.it.createdAt)],
        cost,
        currency: 'EGP',
      }),
    );
    i2.days.forEach((d: any) => this.budget(i2.it, d, 'food', 450, 'Meals'));
    this.budget(
      i2.it,
      i2.days[0],
      'accommodation',
      2000,
      'Hotel in Cairo (2 nights)',
    );
    this.budget(
      i2.it,
      i2.days[2],
      'accommodation',
      2400,
      'Hotel in Luxor (3 nights)',
    );
    this.budget(i2.it, i2.days[1], 'local_transport', 250, 'Metro and taxis');
    this.transport(i2.it, i2.days[2], 'Cairo', 'Luxor', 'Sleeper train', 1500);

    // I3 public, exactly 60 days; I3c = U2's clone
    const cities3 = Array.from({ length: 60 }, (_, i) =>
      i < 30 ? 'Cairo' : 'Luxor',
    );
    const i3 = this.itinerary(
      'I3',
      U.U1,
      'Two slow months in Egypt',
      60,
      true,
      cities3,
      this.at(-8),
      this.at(-15),
    );
    i3.days[0].set('notes', 'Month one: Cairo apartment, Arabic classes.');
    i3.days[30].set('notes', 'Month two: Luxor, temples at a slow pace.');
    this.activity(i3.it, i3.days[0], 1, 'Arabic class', {
      startTime: '10:00',
      endTime: '12:00',
    });
    this.activity(i3.it, i3.days[30], 1, 'Karnak Temple Complex', {
      startTime: '16:00',
      endTime: '18:00',
    });
    this.transport(i3.it, i3.days[30], 'Cairo', 'Luxor', 'Train', 1200);
    const i3c = this.itinerary(
      'I3c',
      U.U2,
      'Two slow months in Egypt',
      60,
      false,
      cities3,
      this.at(-1, '10:00'),
      this.at(-1, '10:00'),
      {
        clonedFrom: {
          itineraryId: i3.it._id,
          ownerId: U.U1._id,
          ownerName: U.U1.name,
          title: i3.it.title,
        },
      },
    );
    i3c.days[0].set('notes', i3.days[0].notes);
    i3c.days[30].set('notes', i3.days[30].notes);
    this.activity(i3c.it, i3c.days[0], 1, 'Arabic class', {
      startTime: '10:00',
      endTime: '12:00',
    });
    this.activity(i3c.it, i3c.days[30], 1, 'Karnak Temple Complex', {
      startTime: '16:00',
      endTime: '18:00',
    });
    this.transport(i3c.it, i3c.days[30], 'Cairo', 'Luxor', 'Train', 1200);

    // I4 private, all EGP: 500 + 2,000 + 300 + activity 700 + intercity 1,000 = 4,500
    const i4 = this.itinerary(
      'I4',
      U.U1,
      'Budget check: Cairo and Luxor',
      15,
      false,
      ['Cairo', 'Luxor'],
      this.at(-2, '18:00'),
      this.at(-9),
    );
    i4.days[0].set('notes', 'Budget test itinerary.');
    this.budget(i4.it, i4.days[0], 'food', 500, 'Meals');
    this.budget(i4.it, i4.days[0], 'accommodation', 2000, 'Hotel, 1 night');
    this.budget(i4.it, i4.days[0], 'local_transport', 300, 'Taxis');
    this.activity(i4.it, i4.days[1], 1, 'Karnak Temple Complex', {
      startTime: '09:00',
      endTime: '12:00',
      cost: 700,
      currency: 'EGP',
    });
    this.transport(i4.it, i4.days[1], 'Cairo', 'Luxor', 'Train', 1000);

    // I5 private, mixed currencies: food 1,000 EGP + activity 50 USD
    const i5 = this.itinerary(
      'I5',
      U.U1,
      'Mixed currency day in Cairo',
      20,
      false,
      ['Cairo'],
      this.at(-2, '17:00'),
      this.at(-7),
    );
    this.budget(i5.it, i5.days[0], 'food', 1000, 'Meals');
    this.activity(i5.it, i5.days[0], 1, 'Private Giza pyramids tour', {
      startTime: '08:00',
      endTime: '12:00',
      cost: 50,
      currency: 'USD',
    });

    // I6 U5 public; I7 U2 public (reported in REP4)
    const i6 = this.itinerary(
      'I6',
      U.U5,
      'Two days in Luxor',
      25,
      true,
      ['Luxor', 'Luxor'],
      this.at(-6),
      this.at(-10),
    );
    this.activity(i6.it, i6.days[0], 1, 'Karnak Temple Complex', {
      startTime: '15:00',
      endTime: '18:00',
    });
    this.activity(i6.it, i6.days[1], 1, 'Valley of the Kings', {
      startTime: '07:00',
      endTime: '11:00',
    });
    const i7 = this.itinerary(
      'I7',
      U.U2,
      'Cairo food trail',
      18,
      true,
      ['Cairo', 'Cairo'],
      this.at(-5),
      this.at(-11),
    );
    this.activity(i7.it, i7.days[0], 1, 'Koshary tasting downtown', {
      startTime: '13:00',
      endTime: '14:00',
    });
    this.activity(i7.it, i7.days[1], 1, 'Street food walk in Islamic Cairo', {
      startTime: '18:00',
      endTime: '21:00',
    });
  }

  // ------------------------------------------------------------ blog

  private post(
    key: string,
    author: any,
    title: string,
    body: string,
    tags: string[],
    status: BlogPostStatus,
    created: Date,
    extra: Record<string, any> = {},
  ) {
    const doc = this.add(
      'blogPost',
      {
        author: author._id,
        title,
        body,
        tags,
        status,
        images: [],
        likes: [],
        isHidden: false,
        ...extra,
      },
      created,
    );
    this.refs[key] = doc;
    return doc;
  }

  private comment(
    key: string | null,
    post: any,
    author: any,
    body: string,
    created: Date,
    extra: Record<string, any> = {},
  ) {
    const doc = this.add(
      'blogComment',
      { post: post._id, author: author._id, body, isHidden: false, ...extra },
      created,
    );
    if (key) this.refs[key] = doc;
    return doc;
  }

  private buildBlog() {
    const U = this.users;
    const X = EXTRA_ACCOUNTS.map((x) => U[x.id]);

    this.post(
      'P1',
      U.U1,
      'Packing list for Upper Egypt (draft)',
      'Notes so far: light layers, a scarf for the temples, sunscreen and a refillable bottle.',
      ['egypt', 'packing'],
      BlogPostStatus.DRAFT,
      this.at(-2, '22:10'),
      {
        images: [this.image('post', 'temple', 'sand', this.at(-2))],
      },
    );
    const P2 = this.post(
      'P2',
      U.U1,
      'Sunset felucca on the Nile',
      'We sailed from the Corniche an hour before sunset. The light on the water was golden and the captain made tea on board. Book directly at the dock and agree the price first.',
      ['egypt', 'nile'],
      BlogPostStatus.PUBLISHED,
      this.at(-14, '19:00'),
      {
        images: [
          this.image('post', 'nile', 'dusk', this.at(-14)),
          this.image('post', 'nile', 'dawn', this.at(-14)),
        ],
        itineraryId: this.refs.I2._id,
        likes: [U.U2._id],
      },
    );
    this.comment(
      'C1',
      P2,
      U.U2,
      'Beautiful photos! Which dock did you sail from?',
      this.at(-13, '09:15'),
    );
    this.comment(
      'C-U5',
      P2,
      U.U5,
      'Did this last year, still my favourite evening in Cairo.',
      this.at(-12, '20:40'),
    );
    this.comment(
      'C2',
      P2,
      X[3],
      'Cheap felucca tickets here, message me!!!',
      this.at(-11, '03:12'),
    );
    const P3 = this.post(
      'P3',
      U.U2,
      'First time in Cairo: what I wish I knew',
      'Use ride-hailing apps, carry small notes for tips, and start the pyramids early to beat the heat.',
      ['cairo', 'tips'],
      BlogPostStatus.PUBLISHED,
      this.at(-9, '12:00'),
    );
    this.comment(
      'C3',
      P3,
      X[4],
      'The tipping advice is spot on, thanks.',
      this.at(-8, '10:05'),
    );
    const spam = this.comment(
      'C-hidden',
      P3,
      X[8],
      'Visit my profile for free trips',
      this.at(-7, '02:00'),
      {
        isHidden: true,
        hiddenBy: this.opts.adminId,
        hiddenAt: this.at(-6, '09:00'),
      },
    );

    // P4-P14: "Luxor" search set, 11 authors, distinct scores except P13 = P14 (different dates)
    const luxor = [
      [
        'Luxor in 48 hours',
        'Two days in Luxor are enough for Karnak, Luxor Temple and the Valley of the Kings if you start early.',
      ],
      [
        'Sunrise balloon over Luxor',
        'The balloon lifts off before dawn; Luxor and the Nile slowly appear below.',
      ],
      [
        'Eating well in Luxor',
        'Our favourite meals in Luxor were simple: falafel, lentil soup and fresh juice.',
      ],
      [
        'Karnak by night',
        'The sound and light show at Karnak in Luxor is worth one evening.',
      ],
      [
        'Luxor on a budget',
        'Shared taxis and the local ferry keep Luxor cheap.',
      ],
      [
        'West Bank cycling in Luxor',
        'Renting bikes on the Luxor West Bank was the highlight of our week.',
      ],
      [
        'Luxor with kids',
        'Short temple visits and pool afternoons made Luxor easy with children.',
      ],
      [
        'Photographing Luxor Temple',
        'Golden hour at Luxor Temple gives the best light on the columns.',
      ],
      [
        'Felucca day trip from Luxor',
        'Sailing south from Luxor to Banana Island took a relaxed afternoon.',
      ],
      [
        'Luxor Museum hidden gems',
        'The Luxor Museum is small, calm and beautifully lit.',
      ],
      [
        'Rainy day in Luxor?',
        'It almost never rains in Luxor, but the museums are a good backup plan.',
      ],
    ];
    const scores = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 3];
    const pool = [U.U1, U.U2, U.U5, U.U6, U.U7, ...X];
    const commentTexts = [
      'Great tips, thank you!',
      'Saving this for my trip.',
      'Loved reading this.',
      'Very helpful.',
      'Adding this to my itinerary.',
      'Nice photos!',
    ];
    luxor.forEach(([title, body], i) => {
      const author = X[i];
      const created = this.at(-40 + i * 3, '11:00');
      const others = pool.filter((u) => u !== author);
      const likesCount = Math.ceil(scores[i] / 2);
      const commentsCount = scores[i] - likesCount;
      const post = this.post(
        `P${i + 4}`,
        author,
        title,
        body,
        ['luxor', 'egypt'],
        BlogPostStatus.PUBLISHED,
        created,
        {
          likes: others.slice(0, likesCount).map((u) => u._id),
        },
      );
      for (let c = 0; c < commentsCount; c++) {
        this.comment(
          null,
          post,
          others[others.length - 1 - c],
          commentTexts[c % commentTexts.length],
          new Date(created.getTime() + (c + 1) * 3600000),
        );
      }
    });
    this.post(
      'P15',
      U.U5,
      'Notes from Aswan to Luxor',
      'Three nights on a dahabiya between Aswan and Luxor, slow and quiet.',
      ['nile', 'cruise'],
      BlogPostStatus.PUBLISHED,
      this.at(-18, '16:00'),
    );
    this.post(
      'P16',
      U.U6,
      'Frankfurt layover guide',
      'With six hours in Frankfurt you can reach the old town by train and be back in time.',
      ['frankfurt', 'layover'],
      BlogPostStatus.PUBLISHED,
      this.at(-16, '08:30'),
    );
    const hiddenPost = this.post(
      'P-hidden',
      X[10],
      'BEST CHEAP FLIGHTS CLICK HERE',
      'Spam content.',
      ['spam'],
      BlogPostStatus.PUBLISHED,
      this.at(-8, '04:00'),
      {
        isHidden: true,
        hiddenBy: this.opts.adminId,
        hiddenAt: this.at(-7, '10:00'),
      },
    );
    this.refs.spamComment = spam;
    this.refs.hiddenPost = hiddenPost;
  }

  // ------------------------------------------------------------ admin

  private buildAdmin() {
    const U = this.users;
    const report = (
      key: string,
      reporter: any,
      targetType: ReportTargetType,
      target: any,
      reason: string,
      created: Date,
    ) => {
      this.refs[key] = this.add(
        'report',
        {
          reporter: reporter._id,
          targetType,
          targetId: target._id,
          reason,
          status: ReportStatus.OPEN,
        },
        created,
      );
    };
    report(
      'REP1',
      U.U2,
      ReportTargetType.POST,
      this.refs.P5,
      'Looks like an advert for a balloon company.',
      this.at(-3, '10:00'),
    );
    report(
      'REP2',
      U.U7,
      ReportTargetType.COMMENT,
      this.refs.C2,
      'Spam link in the comments.',
      this.at(-3, '11:00'),
    );
    report(
      'REP3',
      U.U6,
      ReportTargetType.REVIEW,
      this.refs['RV1-3-review'],
      'This review mentions the wrong hotel.',
      this.at(-2, '12:00'),
    );
    report(
      'REP4',
      U.U1,
      ReportTargetType.ITINERARY,
      this.refs.I7,
      'Copied from my blog post without credit.',
      this.at(-2, '13:00'),
    );

    const audit = (
      action: AuditAction,
      targetType: AuditTargetType,
      target: any,
      details: Record<string, unknown>,
      at: Date,
    ) =>
      this.add(
        'auditLog',
        {
          actor: this.opts.adminId,
          action,
          targetType,
          targetId: target._id,
          details,
        },
        at,
      );
    audit(
      AuditAction.ACCOUNT_SUSPENDED,
      AuditTargetType.USER,
      U.U3,
      { email: U.U3.email, reason: 'Repeated spam reports' },
      this.at(-5, '09:00'),
    );
    audit(
      AuditAction.BLOG_COMMENT_HIDDEN,
      AuditTargetType.BLOG_COMMENT,
      this.refs.spamComment,
      { postId: String(this.refs.P3._id) },
      this.at(-6, '09:00'),
    );
    audit(
      AuditAction.BLOG_POST_HIDDEN,
      AuditTargetType.BLOG_POST,
      this.refs.hiddenPost,
      { title: this.refs.hiddenPost.title },
      this.at(-7, '10:00'),
    );
  }

  // ------------------------------------------------------------ notifications

  private buildNotifications() {
    const U = this.users;
    const n = (
      user: any,
      type: NotificationType,
      title: string,
      message: string,
      data: Record<string, unknown>,
      at: Date,
      isRead: boolean,
    ) =>
      this.add(
        'notification',
        {
          recipient: user._id,
          type,
          title,
          message,
          data,
          isRead,
          readAt: isRead ? new Date(at.getTime() + 3600000) : null,
        },
        at,
      );
    const confirmed = (
      key: string,
      user: any,
      type: 'flight' | 'hotel',
      read: boolean,
    ) => {
      const b = this.refs[key];
      const reference = type === 'flight' ? b.bookingReference : b.reference;
      const amount = type === 'flight' ? b.totalAmount : b.totalPrice;
      n(
        user,
        NotificationType.BOOKING_CONFIRMED,
        'Booking confirmed',
        `Your ${type} booking (${reference}) has been confirmed.`,
        {
          bookingType: type,
          bookingId: String(b._id),
          reference,
          amount,
          currency: 'EGP',
        },
        new Date(b.createdAt.getTime() + 3 * 60000),
        read,
      );
    };
    // NOT1: U1 unread confirmation, cancellation, refund, schedule change
    confirmed('FB1', U.U1, 'flight', false);
    confirmed('HB2', U.U1, 'hotel', true);
    confirmed('FB6', U.U1, 'flight', true);
    const fb2 = this.refs.FB2;
    n(
      U.U1,
      NotificationType.BOOKING_CANCELLED,
      'Booking cancelled',
      `Your flight booking ${fb2.bookingReference} was cancelled.`,
      {
        bookingType: 'flight',
        bookingId: String(fb2._id),
        reference: fb2.bookingReference,
      },
      fb2.cancellation.cancelledAt,
      false,
    );
    n(
      U.U1,
      NotificationType.REFUND,
      'Refund update',
      'A refund of EGP 3,000.00 for your flight booking is Refunded.',
      {
        bookingType: 'flight',
        bookingId: String(fb2._id),
        amount: 3000,
        currency: 'EGP',
      },
      new Date(fb2.cancellation.cancelledAt.getTime() + 60000),
      false,
    );
    const f4 = this.refs.F4;
    n(
      U.U1,
      NotificationType.FLIGHT_SCHEDULE_CHANGED,
      'Flight schedule changed',
      `The schedule for flight ${f4.flightNumber} has changed. Please review your booking.`,
      {
        flightId: String(f4._id),
        departureTimeUtc: f4.departureTimeUtc,
        arrivalTimeUtc: f4.arrivalTimeUtc,
      },
      this.at(-1, '08:00'),
      false,
    );
    // read confirmations for the other paid bookings
    confirmed('FB3', U.U2, 'flight', true);
    confirmed('FB5', U.U2, 'flight', true);
    confirmed('HB4', U.U2, 'hotel', true);
    confirmed('HB5', U.U2, 'hotel', true);
    confirmed('FB4', U.U6, 'flight', true);
  }

  // ------------------------------------------------------------ payments

  /** Creates the Stripe objects, then the Payment / Refund / PolicyAcceptance rows. */
  async settlePayments(
    gateway: PaymentGateway,
    concurrency = 4,
  ): Promise<void> {
    const jobs = [...this.payments];
    const results = new Map<string, { pi: string; refund?: string }>();
    const run = async (job: PaymentJob) => {
      const metadata = {
        bookingType: job.bookingType,
        bookingId: String(job.bookingId),
        userId: String(job.userId),
        seed: `eval ${this.D} ${job.key}`,
      };
      if (job.mode === 'expired') {
        results.set(job.key, {
          pi: await gateway.expire(job.amount, metadata),
        });
        return;
      }
      const pi = await gateway.pay(job.amount, metadata);
      const refund =
        job.mode === 'refunded'
          ? await gateway.refund(pi, job.refundAmount!)
          : undefined;
      results.set(job.key, { pi, refund });
    };
    for (let i = 0; i < jobs.length; i += concurrency) {
      await Promise.all(jobs.slice(i, i + concurrency).map(run));
    }

    for (const job of jobs) {
      const r = results.get(job.key)!;
      const booking = this.refs[job.key];
      const payment = this.add(
        'payment',
        {
          bookingType: job.bookingType,
          bookingId: job.bookingId,
          userId: job.userId,
          stripePaymentIntentId: r.pi,
          amount: job.amount,
          currency: 'EGP',
          status: job.mode === 'expired' ? 'canceled' : 'succeeded',
        },
        new Date(job.at.getTime() + 60000),
      );
      if (job.bookingType === PaymentBookingType.FLIGHT)
        booking.set('paymentId', r.pi);
      if (job.mode !== 'expired') {
        this.add(
          'policyAcceptance',
          {
            bookingType: job.bookingType,
            bookingId: job.bookingId,
            userId: job.userId,
            acceptedAt: job.at,
          },
          job.at,
        );
      }
      if (job.mode === 'refunded') {
        this.add(
          'refund',
          {
            bookingType: job.bookingType,
            bookingId: job.bookingId,
            paymentId: payment._id,
            userId: job.userId,
            stripeRefundId: r.refund,
            amount: job.refundAmount,
            currency: 'EGP',
            status: RefundStatus.REFUNDED,
            reason: RefundReason.USER_CANCELLATION,
          },
          job.refundAt,
        );
      }
    }
  }

  async validateAll(): Promise<void> {
    for (const [model, docs] of this.rows) {
      for (const doc of docs) {
        try {
          await doc.validate();
        } catch (err) {
          throw new Error(`${model} ${doc._id}: ${(err as Error).message}`);
        }
      }
    }
  }

  counts(): Record<string, number> {
    return Object.fromEntries([...this.rows].map(([k, v]) => [k, v.length]));
  }

  static dayMs = DAY_MS;
}
