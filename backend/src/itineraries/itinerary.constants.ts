export const ITINERARY_TITLE_MAX = 100;
export const ITINERARY_COUNTRY_MAX = 100;
export const ITINERARY_COUNTRIES_MAX = 20;
export const DAYS_MAX = 60; // ITN-05: at most 60 days
export const CITY_MAX = 100;
export const DAY_NOTES_MAX = 1000;
export const ACTIVITY_TITLE_MAX = 100;
export const ACTIVITY_DESCRIPTION_MAX = 1000;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/; // HH:mm
export const BUDGET_DESCRIPTION_MAX = 200;
export const TRANSPORT_MODE_MAX = 50;
export const MAX_AMOUNT = 1_000_000_000;

export enum BudgetCategory {
  FOOD = 'food',
  ACCOMMODATION = 'accommodation',
  LOCAL_TRANSPORT = 'local_transport',
  ACTIVITIES = 'activities',
}