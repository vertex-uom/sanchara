import { IsString, Matches } from 'class-validator';

export class ChangePlanDto {
  // The plan's code, as GET /subscription lists it ("STANDARD").
  @IsString({ message: 'Choose a plan.' })
  @Matches(/^[A-Z0-9_]{1,32}$/, { message: 'Choose a plan.' })
  planId: string;
}
