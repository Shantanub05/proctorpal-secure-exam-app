import { Module } from '@nestjs/common';
import { ProctorService } from './proctor.service';
import { ProctorController } from './proctor.controller';
import { ProctorGateway } from './proctor.gateway';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [ProctorController],
  providers: [ProctorService, ProctorGateway],
  exports: [ProctorService, ProctorGateway],
})
export class ProctorModule {}
