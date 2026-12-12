import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Query, StreamableFile, UseGuards } from '@nestjs/common';
import { ProctorService } from './proctor.service';
import { AnalyzeFrameDto, DisqualifySessionDto, AnalyzeDemoFrameDto } from './dto/proctor.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { ReqUser, AuthenticatedUser } from '../auth/req-user.decorator';

@Controller('proctor')
export class ProctorController {
  constructor(private readonly proctorService: ProctorService) {}

  @Get('evidence/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async getEvidence(@Param('id') id: string, @Query('token') token: unknown) {
    const evidence = await this.proctorService.getStoredEvidence(id, token);
    return new StreamableFile(evidence.bytes, { type: evidence.contentType });
  }

  @Post('frame')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async analyzeFrame(@Body() dto: AnalyzeFrameDto, @ReqUser() user: AuthenticatedUser) {
    return this.proctorService.analyzeFrame(dto.sessionId, dto.image, user.sub);
  }

  @Post('demo')
  @HttpCode(HttpStatus.OK)
  async analyzeDemoFrame(@Body() dto: AnalyzeDemoFrameDto) {
    return this.proctorService.analyzeDemoFrame(dto.image, dto.trialToken);
  }

  @Get('demo/availability')
  @Header('Cache-Control', 'no-store')
  getDemoAvailability() {
    return this.proctorService.getDemoAvailability();
  }

  @Post('demo/trial')
  @HttpCode(HttpStatus.OK)
  startDemoTrial() {
    return this.proctorService.startDemoTrial();
  }

  @Post('disqualify')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.EDUCATOR)
  @HttpCode(HttpStatus.OK)
  async disqualifySession(@Body() dto: DisqualifySessionDto, @ReqUser() user: AuthenticatedUser) {
    return this.proctorService.disqualifySession(dto.sessionId, dto.reason, user.sub);
  }
}
