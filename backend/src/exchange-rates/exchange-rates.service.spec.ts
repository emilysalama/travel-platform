import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Model } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { DEFAULT_FXRATES_API_URL, ExchangeRatesService } from './exchange-rates.service';
import { ExchangeRate } from './schemas/exchange-rate.schema';

describe('ExchangeRatesService (ITN-18: rates cached in the database)', () => {
  let env: Record<string, string | undefined>;
  let stored: any;
  let rateModel: any;
  let service: ExchangeRatesService;
  let fetchMock: jest.Mock;
  const realFetch = global.fetch;

  const ok = (rates: Record<string, number>, date = '2026-12-11T00:00:00.000Z') => ({
    ok: true,
    json: async () => ({ success: true, date, rates }),
  });

  beforeEach(() => {
    env = { FXRATES_API_KEY: 'key' };
    stored = null;
    rateModel = {
      findOne: jest.fn(() => ({ lean: () => ({ exec: async () => stored }) })),
      updateOne: jest.fn((_f: any, update: any) => ({
        exec: async () => {
          stored = { base: 'EGP', ...update.$set };
        },
      })),
    };
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
    service = new ExchangeRatesService(
      { get: (k: string) => env[k] } as unknown as ConfigService,
      rateModel as Model<ExchangeRate>,
      { getCurrencies: async () => ['EGP', 'EUR', 'USD'] } as unknown as ReferenceService,
    );
  });

  afterAll(() => {
    global.fetch = realFetch;
  });

  it('fetches every supported currency once, stores it with the rate date and returns what was asked', async () => {
    fetchMock.mockResolvedValue(ok({ USD: 0.02, EUR: 0.019 }));
    const result = await service.getLatestRates('EGP', ['USD']);

    expect(result).toEqual({
      success: true,
      base: 'EGP',
      date: '2026-12-11T00:00:00.000Z',
      rates: { USD: 0.02 },
      fromCache: false,
    });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(DEFAULT_FXRATES_API_URL);
    expect(url.searchParams.get('base')).toBe('EGP');
    expect(url.searchParams.get('currencies')).toBe('EUR,USD');
    expect(rateModel.updateOne.mock.calls[0][0]).toEqual({ base: 'EGP' });
    expect(rateModel.updateOne.mock.calls[0][2]).toEqual({ upsert: true });
    expect(stored.rates).toEqual({ USD: 0.02, EUR: 0.019 });
  });

  it('uses today’s cached rates without calling the API', async () => {
    stored = { base: 'EGP', date: '2026-12-11', rates: new Map([['USD', 0.02]]), fetchedAt: new Date() };
    const result = await service.getLatestRates('EGP', ['USD']);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ date: '2026-12-11', rates: { USD: 0.02 }, fromCache: false });
  });

  it('refetches when the cached rates are from an earlier day', async () => {
    stored = { base: 'EGP', date: '2026-12-01', rates: { USD: 0.03 }, fetchedAt: new Date('2026-12-01') };
    fetchMock.mockResolvedValue(ok({ USD: 0.02 }));
    const result = await service.getLatestRates('EGP', ['USD']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.rates.USD).toBe(0.02);
  });

  it('falls back to the last cached rates when the API is unavailable (FXRATES_API_URL pointing nowhere)', async () => {
    env.FXRATES_API_URL = 'https://fx.invalid/latest';
    stored = { base: 'EGP', date: '2026-12-01', rates: { USD: 0.03 }, fetchedAt: new Date('2026-12-01') };
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    const result = await service.getLatestRates('EGP', ['USD']);
    expect(new URL(fetchMock.mock.calls[0][0]).host).toBe('fx.invalid');
    expect(result).toMatchObject({ date: '2026-12-01', rates: { USD: 0.03 }, fromCache: true });
  });

  it('falls back to the cache when no API key is configured', async () => {
    env.FXRATES_API_KEY = undefined;
    stored = { base: 'EGP', date: '2026-12-01', rates: { USD: 0.03 }, fetchedAt: new Date('2026-12-01') };
    const result = await service.getLatestRates('EGP', ['USD']);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.fromCache).toBe(true);
  });

  it('answers 503 when the API fails and nothing usable is cached', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    await expect(service.getLatestRates('EGP', ['USD'])).rejects.toThrow();
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(service.getLatestRates('EGP', ['USD'])).rejects.toThrow(ServiceUnavailableException);
  });

  it('returns no rates and does not call the API when nothing needs converting', async () => {
    const result = await service.getLatestRates('EGP', []);
    expect(result.rates).toEqual({});
    expect(rateModel.findOne).not.toHaveBeenCalled();
  });
});
