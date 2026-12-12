import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class AnalyzeFrameDto {
  @IsString({ message: 'Session ID must be a string' })
  @IsNotEmpty({ message: 'Session ID is required' })
  sessionId: string;

  @IsString({ message: 'Base64 image data must be a string' })
  @IsNotEmpty({ message: 'Base64 image data is required' })
  image: string;
}

export class DisqualifySessionDto {
  @IsString({ message: 'Session ID must be a string' })
  @IsNotEmpty({ message: 'Session ID is required' })
  sessionId: string;

  @IsString({ message: 'Reason must be a string' })
  @IsNotEmpty({ message: 'Reason is required' })
  reason: string;
}

export class AnalyzeDemoFrameDto {
  @IsString({ message: 'Base64 image data must be a string' })
  @IsNotEmpty({ message: 'Base64 image data is required' })
  image: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  trialToken?: string;
}
