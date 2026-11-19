import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface FxRatesResponse {
  success: boolean;
  base: string;
  date: string;
  rates: Record<string, number>;
}

interface CachedRates {
  data: FxRatesResponse;
  fetchedAt: number;
}

@Injectable()
export class ExchangeRatesService {
  private readonly apiUrl = 'https://api.fxratesapi.com/latest';
  private readonly cacheTtl = 24 * 60 * 60 * 1000;

  private readonly ratesCache = new Map<string, CachedRates>();

  constructor(private readonly config: ConfigService) {}

  async getLatestRates(
    baseCurrency: string,
    currencies: string[],
  ): Promise<FxRatesResponse> {
    if (currencies.length === 0) {
      return {
        success: true,
        base: baseCurrency,
        date: new Date().toISOString(),
        rates: {},
      };
    }

    const cached = this.ratesCache.get(baseCurrency);
    const now = Date.now();

    const hasRequestedRates = (rates: Record<string, number>) =>
      currencies.every(
        (currency) =>
          typeof rates[currency] === 'number' &&
          Number.isFinite(rates[currency]) &&
          rates[currency] > 0,
      );

    const selectRequestedRates = (rates: Record<string, number>) =>
      Object.fromEntries(
        currencies.map((currency) => [currency, rates[currency]]),
      );

    // Return cached rates if they are less than 24 hours old
    // and contain all requested currencies.
    if (
      cached &&
      now - cached.fetchedAt < this.cacheTtl &&
      hasRequestedRates(cached.data.rates)
    ) {
      return {
        ...cached.data,
        rates: selectRequestedRates(cached.data.rates),
      };
    }

    const apiKey = this.config.get<string>('FXRATES_API_KEY');

    if (!apiKey) {
      if (cached && hasRequestedRates(cached.data.rates)) {
        return {
          ...cached.data,
          rates: selectRequestedRates(cached.data.rates),
        };
      }

      throw new InternalServerErrorException(
        'FXRatesAPI API key is not configured',
      );
    }

    const url = new URL(this.apiUrl);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('base', baseCurrency);
    url.searchParams.set('currencies', currencies.join(','));
    url.searchParams.set('format', 'json');

    try {
      const response = await fetch(url.toString(), {
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new BadGatewayException(
          'Exchange rate provider returned an error',
        );
      }

      let data: FxRatesResponse;

      try {
        data = (await response.json()) as FxRatesResponse;
      } catch {
        throw new BadGatewayException(
          'Invalid response from exchange rate provider',
        );
      }

      if (
        data.success !== true ||
        !data.rates ||
        typeof data.rates !== 'object'
      ) {
        throw new BadGatewayException(
          'Exchange rate provider returned invalid data',
        );
      }

      for (const currency of currencies) {
        const rate = data.rates[currency];

        if (
          typeof rate !== 'number' ||
          !Number.isFinite(rate) ||
          rate <= 0
        ) {
          throw new BadGatewayException(
            `Exchange rate unavailable for ${currency}`,
          );
        }
      }

      // Cache only rates fetched in this request.
      // Older rates must not receive a refreshed timestamp.
      const updatedData: FxRatesResponse = {
        ...data,
        rates: data.rates,
      };

      this.ratesCache.set(baseCurrency, {
        data: updatedData,
        fetchedAt: Date.now(),
      });

      return {
        ...updatedData,
        rates: selectRequestedRates(updatedData.rates),
      };
    } catch (error) {
      // Reuse cached rates if the provider fails and
      // the cache contains all requested currencies.
      if (cached && hasRequestedRates(cached.data.rates)) {
        return {
          ...cached.data,
          rates: selectRequestedRates(cached.data.rates),
        };
      }

      if (
        error instanceof BadGatewayException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      throw new ServiceUnavailableException(
        'Exchange rate provider is unavailable',
      );
    }
  }
}