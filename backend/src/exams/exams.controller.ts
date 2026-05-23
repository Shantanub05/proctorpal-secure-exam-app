import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ExamsService } from './exams.service';
import { CreateExamDto } from './dto/exam.dto';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { ReqUser, AuthenticatedUser } from '../auth/req-user.decorator';

@Controller('exams')
@UseGuards(AuthGuard, RolesGuard)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Post()
  @Roles(Role.EDUCATOR)
  async createExam(@Body() dto: CreateExamDto, @ReqUser() user: AuthenticatedUser) {
    return this.examsService.createExam(dto, user.sub);
  }

  @Get()
  @Roles(Role.EDUCATOR)
  async getExams(@ReqUser() user: AuthenticatedUser) {
    return this.examsService.getExams(user.sub);
  }

  @Get(':id')
  async getExamById(@Param('id') id: string) {
    return this.examsService.getExamById(id);
  }

  @Get(':id/educator')
  @Roles(Role.EDUCATOR)
  async getExamDetailsForEducator(
    @Param('id') id: string,
    @ReqUser() user: AuthenticatedUser,
  ) {
    return this.examsService.getExamDetailsForEducator(id, user.sub);
  }

  @Get(':id/sessions')
  @Roles(Role.EDUCATOR)
  async getExamSessions(
    @Param('id') id: string,
    @ReqUser() user: AuthenticatedUser,
  ) {
    return this.examsService.getExamSessions(id, user.sub);
  }
}
