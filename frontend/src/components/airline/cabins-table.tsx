// FLT-04 configured cabins, read-only (Member 2, Halla).
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, type CabinDetail } from "./flight-types";

export function CabinsTable({ cabins }: { cabins: CabinDetail[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Cabin</TableHead>
          <TableHead className="text-right">Price per seat</TableHead>
          <TableHead className="text-right">Seats (available / total)</TableHead>
          <TableHead className="text-right">Free bags</TableHead>
          <TableHead className="text-right">Max kg per bag</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cabins.map((cabin) => (
          <TableRow key={cabin.cabinClass}>
            <TableCell className="font-medium">{cabin.cabinClass}</TableCell>
            <TableCell className="text-right">{formatMoney(cabin.price)}</TableCell>
            <TableCell className="text-right">
              {cabin.availableSeats} / {cabin.totalSeats}
            </TableCell>
            <TableCell className="text-right">{cabin.freeBaggageCount}</TableCell>
            <TableCell className="text-right">{cabin.baggageMaxWeightKg} kg</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
