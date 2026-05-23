import { Module } from '@nestjs/common';
import { ExamsService } from './exams.service';
import { ExamsController } from './exams.controller';
import { AuthModule } from '../auth/auth.module';
import { ProctorModule } from '../proctor/proctor.module';

@Module({
  imports: [AuthModule, ProctorModule],
  controllers: [ExamsController],
  providers: [ExamsService],
})
export class ExamsModule {}
