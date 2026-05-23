import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { StartSessionDto, SubmitAnswerDto } from './dto/session.dto';
import { AuthGuard } from '../auth/auth.guard';
import { ReqUser, AuthenticatedUser } from '../auth/req-user.decorator';

@Controller('sessions')
@UseGuards(AuthGuard)
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Post('start')
  async startSession(@Body() dto: StartSessionDto, @ReqUser() user: AuthenticatedUser) {
    return this.sessionsService.startSession(dto, user.sub);
  }

  @Post(':id/answers')
  @HttpCode(HttpStatus.OK)
  async submitAnswer(
    @Param('id') id: string,
    @Body() dto: SubmitAnswerDto,
    @ReqUser() user: AuthenticatedUser,
  ) {
    return this.sessionsService.submitAnswer(id, dto, user.sub);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  async submitSession(@Param('id') id: string, @ReqUser() user: AuthenticatedUser) {
    return this.sessionsService.submitSession(id, user.sub);
  }

  @Get(':id/status')
  async getSessionStatus(@Param('id') id: string, @ReqUser() user: AuthenticatedUser) {
    return this.sessionsService.getSessionStatus(id, user.sub);
  }
}
