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

@Injectable()
export class ExchangeRatesService {
  private readonly apiUrl = 'https://api.fxratesapi.com/latest';

  constructor(private readonly config: ConfigService) {}

  async getLatestRates(
    baseCurrency: string,
    currencies: string[],
  ): Promise<FxRatesResponse> {
    const apiKey = this.config.get<string>('FXRATES_API_KEY');

    if (!apiKey) {
      throw new InternalServerErrorException(
        'FXRatesAPI API key is not configured',
      );
    }

    if (currencies.length === 0) {
      return {
        success: true,
        base: baseCurrency,
        date: new Date().toISOString(),
        rates: {},
      };
    }

    const url = new URL(this.apiUrl);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('base', baseCurrency);
    url.searchParams.set('currencies', currencies.join(','));
    url.searchParams.set('format', 'json');

    let response: Response;

    try {
      response = await fetch(url.toString(), {
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Exchange rate provider is unavailable',
      );
    }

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

      if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
        throw new BadGatewayException(
          `Exchange rate unavailable for ${currency}`,
        );
      }
    }

    return data;
  }
}