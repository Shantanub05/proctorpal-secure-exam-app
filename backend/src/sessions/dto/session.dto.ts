import { IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

export class StartSessionDto {
  @IsString({ message: 'Exam ID must be a string' })
  @IsNotEmpty({ message: 'Exam ID is required' })
  examId: string;
}

export class SubmitAnswerDto {
  @IsString({ message: 'Question ID must be a string' })
  @IsNotEmpty({ message: 'Question ID is required' })
  questionId: string;

  @IsInt({ message: 'Selected option index must be an integer' })
  @Min(0, { message: 'Selected option index cannot be negative' })
  selectedOption: number;
}
