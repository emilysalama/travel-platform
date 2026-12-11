import { BookingStatus } from '../common/enums';
import { FlightBookingsService } from './flight-bookings.service';

describe('FLT-23 e-ticket PDF', () => {
  it('builds a PDF named after the booking, with local airport times', async () => {
    const airportModel = {
      find: jest.fn(() => ({
        lean: () => ({
          exec: async () => [
            { iataCode: 'CAI', name: 'Cairo International Airport', timeZone: 'Africa/Cairo' },
            { iataCode: 'LXR', name: 'Luxor International Airport', timeZone: 'Africa/Cairo' },
          ],
        }),
      })),
    };
    const service = new FlightBookingsService(
      {} as any,
      {} as any,
      undefined,
      undefined,
      undefined,
      undefined,
      airportModel as any,
    );
    const user = { id: 'u1' } as any;
    jest.spyOn(service, 'getETicket').mockResolvedValue({
      ticketNumber: 'ETK-FB-ABC123',
      bookingReference: 'FB-ABC123',
      status: BookingStatus.CONFIRMED,
      issueDate: new Date('2026-12-11T10:00:00Z'),
    });
    jest.spyOn(service, 'getBookingById').mockResolvedValue({
      currency: 'EGP',
      fareTotal: 1000,
      baggageTotal: 0,
      totalAmount: 1000,
      segments: [
        {
          flightNumber: 'MN101',
          airlineName: 'Mnabil',
          cabinClass: 'Economy',
          departureAirport: 'CAI',
          arrivalAirport: 'LXR',
          departureTime: new Date('2026-12-16T06:00:00Z'),
          arrivalTime: new Date('2026-12-16T07:05:00Z'),
        },
      ],
      passengers: [{ fullName: 'Nour Adel', type: 'adult', extraBags: 0 }],
    } as any);

    const { filename, pdf } = await service.getETicketPdf('b1', user);

    expect(filename).toBe('e-ticket-FB-ABC123.pdf');
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toContain('Ticket number: ETK-FB-ABC123');
    expect(text).toContain('16 Dec 2026, 08:00 \\(Africa/Cairo\\)');
    expect(text).toContain('Nour Adel \\(adult\\)');
    expect(text).toContain('Total paid: 1,000.00 EGP');
  });
});
