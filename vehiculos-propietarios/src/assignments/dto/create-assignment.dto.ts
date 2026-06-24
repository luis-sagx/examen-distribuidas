import { ArrayMinSize, ArrayUnique, IsArray, IsString } from 'class-validator';

export class CreateAssignmentDto {
  @IsString()
  userId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsString({ each: true })
  vehicleIds!: string[];
}
