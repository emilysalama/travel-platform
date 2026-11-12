import { IsIn } from 'class-validator';

export class ResolveReportDto {
  @IsIn(['dismiss', 'hide', 'delete'])
  action: 'dismiss' | 'hide' | 'delete';
}
