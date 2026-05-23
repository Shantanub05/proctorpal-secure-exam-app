import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Injectable, Logger } from '@nestjs/common';

interface AuthenticatedSocket extends Socket {
  user?: any;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
@Injectable()
export class ProctorGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ProctorGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: AuthenticatedSocket) {
    try {
      let token = client.handshake.auth?.token;
      if (!token) {
        const authHeader = client.handshake.headers?.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
          token = authHeader.substring(7);
        }
      }

      if (!token) {
        this.logger.warn(`Connection rejected: no token provided. Socket: ${client.id}`);
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET') || 'defaultsecretkey',
      });

      client.user = payload;
      this.logger.log(`Client connected: ${client.id} (User: ${payload.email}, Role: ${payload.role})`);
    } catch (err) {
      this.logger.warn(`Connection rejected: invalid token. Socket: ${client.id}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('joinSession')
  handleJoinSession(
    @MessageBody() data: { sessionId: string },
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    if (!data.sessionId) return;
    client.join(`session:${data.sessionId}`);
    this.logger.log(`Socket ${client.id} joined session room: session:${data.sessionId}`);
  }

  @SubscribeMessage('joinExam')
  handleJoinExam(
    @MessageBody() data: { examId: string },
    @ConnectedSocket() client: AuthenticatedSocket,
  ) {
    if (!data.examId) return;
    // Verify that the user is an educator
    if (client.user?.role !== 'EDUCATOR') {
      this.logger.warn(`Socket ${client.id} unauthorized join attempt for exam room`);
      return;
    }
    client.join(`exam:${data.examId}`);
    this.logger.log(`Educator ${client.user.email} joined exam room: exam:${data.examId}`);
  }

  // Helper methods to broadcast events from services
  sendViolationLog(examId: string, log: any) {
    if (this.server) {
      this.server.to(`exam:${examId}`).emit('violation', log);
      this.logger.log(`Emitted violation log to exam:${examId}`);
    }
  }

  sendDisqualification(sessionId: string, reason: string) {
    if (this.server) {
      this.server.to(`session:${sessionId}`).emit('disqualified', { reason });
      this.logger.log(`Emitted disqualification to session:${sessionId}`);
    }
  }
}
