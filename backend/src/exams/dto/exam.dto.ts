import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Min, ValidateNested, ArrayMinSize, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateQuestionDto {
  @IsString({ message: 'Question text must be a string' })
  @IsNotEmpty({ message: 'Question text is required' })
  questionText: string;

  @IsArray({ message: 'Options must be an array of strings' })
  @IsString({ each: true, message: 'Each option must be a string' })
  @ArrayMinSize(2, { message: 'A question must have at least 2 options' })
  options: string[];

  @IsInt({ message: 'Correct option index must be an integer' })
  @Min(0, { message: 'Correct option index cannot be negative' })
  correctOption: number;
}

export class CreateExamDto {
  @IsString({ message: 'Exam title must be a string' })
  @IsNotEmpty({ message: 'Exam title is required' })
  title: string;

  @IsString({ message: 'Exam description must be a string' })
  @IsOptional()
  description?: string;

  @IsInt({ message: 'Exam duration must be an integer' })
  @Min(1, { message: 'Exam duration must be at least 1 minute' })
  duration: number;

  @IsArray({ message: 'Questions must be an array' })
  @ValidateNested({ each: true })
  @Type(() => CreateQuestionDto)
  @ArrayMinSize(1, { message: 'An exam must have at least 1 question' })
  questions: CreateQuestionDto[];
}
