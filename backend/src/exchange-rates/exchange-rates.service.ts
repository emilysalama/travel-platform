import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { ExchangeRate } from './schemas/exchange-rate.schema';

export interface FxRatesResult {
  success: boolean;
  base: string;
  /** Rate date reported by the provider (ITN-18: shown to the user). */
  date: string;
  rates: Record<string, number>;
  /** True when the API failed and the last cached rates were used. */
  fromCache: boolean;
}

interface ProviderResponse {
  success?: boolean;
  date?: string;
  rates?: Record<string, number>;
}

export const DEFAULT_FXRATES_API_URL = 'https://api.fxratesapi.com/latest';

const isRate = (rate: unknown): rate is number =>
  typeof rate === 'number' && Number.isFinite(rate) && rate > 0;

/** Same UTC calendar day: rates are fetched at most once per day (ITN-18). */
const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

/**
 * ITN-18: exchange rates from FXRatesAPI, cached in MongoDB (one document per
 * base currency with its rate date). A base is fetched at most once per day,
 * for every supported currency at once. If the API is unavailable (no key,
 * network error, bad response, or FXRATES_API_URL pointing nowhere), the last
 * cached rates are used.
 */
@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger(ExchangeRatesService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectModel(ExchangeRate.name)
    private readonly rateModel: Model<ExchangeRate>,
    private readonly reference: ReferenceService,
  ) {}

  async getLatestRates(baseCurrency: string, currencies: string[]): Promise<FxRatesResult> {
    const base = baseCurrency.toUpperCase();
    const wanted = currencies.map((c) => c.toUpperCase());
    if (wanted.length === 0) {
      return { success: true, base, date: new Date().toISOString(), rates: {}, fromCache: false };
    }

    const cached = await this.rateModel.findOne({ base }).lean().exec();
    const cachedRates = cached ? this.toRecord(cached.rates) : {};
    const cacheHas = cached && wanted.every((c) => isRate(cachedRates[c]));

    if (cached && cacheHas && sameDay(new Date(cached.fetchedAt), new Date())) {
      return this.result(base, cached.date, cachedRates, wanted, false);
    }

    try {
      const fresh = await this.fetchFromProvider(base, wanted);
      await this.rateModel
        .updateOne(
          { base },
          { $set: { date: fresh.date, rates: fresh.rates, fetchedAt: new Date() } },
          { upsert: true },
        )
        .exec();
      return this.result(base, fresh.date, fresh.rates, wanted, false);
    } catch (error) {
      if (cached && cacheHas) {
        this.logger.warn(
          `FX API unavailable (${(error as Error).message}); using rates cached on ${cached.date}`,
        );
        return this.result(base, cached.date, cachedRates, wanted, true);
      }
      if (error instanceof BadGatewayException || error instanceof ServiceUnavailableException) {
        throw error;
      }
      throw new ServiceUnavailableException('Exchange rate provider is unavailable');
    }
  }

  private async fetchFromProvider(base: string, wanted: string[]) {
    const apiKey = this.config.get<string>('FXRATES_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException('Exchange rates are unavailable (no API key configured)');
    }
    // Fetch every supported currency once, so other requests today hit the cache.
    const supported = await this.reference.getCurrencies().catch(() => [] as string[]);
    const all = [...new Set([...supported, ...wanted])].filter((c) => c !== base);

    let url: URL;
    try {
      url = new URL(this.config.get<string>('FXRATES_API_URL') || DEFAULT_FXRATES_API_URL);
    } catch {
      throw new ServiceUnavailableException('Exchange rate provider URL is invalid');
    }
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('base', base);
    url.searchParams.set('currencies', all.join(','));
    url.searchParams.set('format', 'json');

    let response: Response;
    try {
      response = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
    } catch {
      throw new ServiceUnavailableException('Exchange rate provider is unavailable');
    }
    if (!response.ok) {
      throw new BadGatewayException('Exchange rate provider returned an error');
    }
    let data: ProviderResponse;
    try {
      data = (await response.json()) as ProviderResponse;
    } catch {
      throw new BadGatewayException('Invalid response from exchange rate provider');
    }
    if (data.success !== true || !data.rates || typeof data.rates !== 'object') {
      throw new BadGatewayException('Exchange rate provider returned invalid data');
    }
    for (const currency of wanted) {
      if (!isRate(data.rates[currency])) {
        throw new BadGatewayException(`Exchange rate unavailable for ${currency}`);
      }
    }
    const rates = Object.fromEntries(
      Object.entries(data.rates).filter(([code, rate]) => /^[A-Z]{3}$/.test(code) && isRate(rate)),
    );
    return { date: data.date ?? new Date().toISOString(), rates };
  }

  private toRecord(rates: unknown): Record<string, number> {
    if (rates instanceof Map) return Object.fromEntries(rates) as Record<string, number>;
    return { ...(rates as Record<string, number>) };
  }

  private result(
    base: string,
    date: string,
    rates: Record<string, number>,
    wanted: string[],
    fromCache: boolean,
  ): FxRatesResult {
    return {
      success: true,
      base,
      date,
      rates: Object.fromEntries(wanted.map((c) => [c, rates[c]])),
      fromCache,
    };
  }
}
