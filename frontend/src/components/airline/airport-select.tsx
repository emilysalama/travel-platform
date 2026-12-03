"use client";
// GEN-12 / FLT-02 shared airport picker (Member 2, Halla). STUB: final props, placeholder body.
// The implementation lists the airports from useAirports() as
// "CAI — Cairo International Airport, Cairo, Egypt" and filters as the user types.
// Works with react-hook-form:
//   <Controller name="departureAirport" control={control} render={({ field, fieldState }) => (
//     <AirportSelect id="departureAirport" value={field.value} onChange={field.onChange}
//       onBlur={field.onBlur} invalid={!!fieldState.error} />
//   )} />

export interface AirportSelectProps {
  /** Selected airport's IATA code (e.g. "CAI"), or null when nothing is selected. */
  value: string | null;
  /** Called with the chosen IATA code, or null when the selection is cleared. */
  onChange: (iataCode: string | null) => void;
  onBlur?: () => void;
  /** Pair with <Label htmlFor={id}>. */
  id?: string;
  name?: string;
  /** Defaults to "Select an airport". */
  placeholder?: string;
  /** e.g. airports locked once a flight has a booking (FLT-05). */
  disabled?: boolean;
  /** IATA codes to leave out, e.g. the airport picked at the other end of the flight. */
  excludeCodes?: string[];
  /** Marks the field invalid (aria-invalid), e.g. from react-hook-form's fieldState.error. */
  invalid?: boolean;
  /** id of the element describing the field, e.g. its error message. */
  "aria-describedby"?: string;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- stub: props are final, body comes in the implementation PR
export function AirportSelect(props: AirportSelectProps) {
  // Placeholder until GEN-12 implementation.
  return null;
}
