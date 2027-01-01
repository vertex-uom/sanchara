import { Injectable } from '@nestjs/common';
import type { DayFacts } from './kpi-math.js';

export type ReportRoomType = { id: string; name: string };

// Where report figures come from: units available, nights sold and room
// revenue per room type per day. Reports, KPIs and the Overview only use this.
export abstract class ReportSource {
  abstract roomTypes(propertyId: string): Promise<ReportRoomType[]>;
  // Facts for every room type with units, for each day from `from` to `to` inclusive.
  abstract facts(
    propertyId: string,
    from: string,
    to: string,
  ): Promise<DayFacts[]>;
}

// TODO(reservations, rooms): replace with a source that reads units (rooms
// module) and checked-in nights and room revenue (reservations module). Until
// those exist a property has no rooms and no stays, so reports are empty.
@Injectable()
export class EmptyReportSource extends ReportSource {
  roomTypes(): Promise<ReportRoomType[]> {
    return Promise.resolve([]);
  }

  facts(): Promise<DayFacts[]> {
    return Promise.resolve([]);
  }
}
