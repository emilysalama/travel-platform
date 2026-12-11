import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { countriesOf, toItineraryView } from './utils/itinerary-view';

const invalidFields = async (cls: any, body: object) =>
  (await validate(plainToInstance(cls, body) as object)).map((e) => e.property);

const validCreate = { title: 'Trip', countries: ['Italy', 'France'], startDate: '2026-12-20' };

describe('ITN-01 multiple countries', () => {
  describe('countriesOf / toItineraryView', () => {
    it('uses countries when present', () => {
      expect(countriesOf({ countries: ['Italy', 'France'], country: 'Spain' })).toEqual(['Italy', 'France']);
    });

    it('falls back to the legacy single country', () => {
      expect(countriesOf({ country: 'Egypt' })).toEqual(['Egypt']);
      expect(countriesOf({ countries: [], country: 'Egypt' })).toEqual(['Egypt']);
    });

    it('returns an empty list when neither is set', () => {
      expect(countriesOf({})).toEqual([]);
    });

    it('responses have countries and never the legacy country', () => {
      const view = toItineraryView({ _id: '1', title: 'Old trip', country: 'Egypt' });
      expect(view).toEqual({ _id: '1', title: 'Old trip', countries: ['Egypt'] });
      expect(view).not.toHaveProperty('country');
    });
  });

  describe('CreateItineraryDto', () => {
    it('accepts one or more countries', async () => {
      expect(await invalidFields(CreateItineraryDto, validCreate)).toEqual([]);
      expect(await invalidFields(CreateItineraryDto, { ...validCreate, countries: ['Egypt'] })).toEqual([]);
    });

    it.each([
      ['missing', undefined],
      ['empty', []],
      ['duplicates (case-insensitive)', ['Italy', 'italy']],
      ['a blank name', ['Italy', '   ']],
      ['not an array', 'Italy'],
    ])('rejects countries that are %s', async (_label, countries) => {
      expect(await invalidFields(CreateItineraryDto, { ...validCreate, countries })).toContain('countries');
    });
  });

  describe('UpdateItineraryDto', () => {
    it('allows leaving countries out', async () => {
      expect(await invalidFields(UpdateItineraryDto, { title: 'Renamed' })).toEqual([]);
    });

    it('rejects an empty list or duplicates when countries is sent', async () => {
      expect(await invalidFields(UpdateItineraryDto, { countries: [] })).toContain('countries');
      expect(await invalidFields(UpdateItineraryDto, { countries: ['Egypt', 'Egypt'] })).toContain('countries');
    });
  });
});