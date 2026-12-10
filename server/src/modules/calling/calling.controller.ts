import {
  Controller,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  Get,
} from '@nestjs/common';
import { CallingService } from './calling.service.js';
import { StartCallDto } from './dto/start-call.dto.js';
import { CreateLiveKitRoomDto, GetLiveKitTokenDto } from './dto/livekit.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('livekit')
@UseGuards(JwtAuthGuard)
export class CallingController {
  constructor(private readonly callingService: CallingService) {}

  /**
   * POST /livekit/create-room
   * Creates or reuses a LiveKit room based on conversation type.
   * Returns: { roomName, token, joinUrl }
   */
  @Post('create-room')
  createRoom(@Body() dto: CreateLiveKitRoomDto, @Request() req) {
    const userId = req.user?.userId || req.user?.id;
    const userName = req.user?.firstName
      ? `${req.user.firstName} ${req.user.lastName || ''}`.trim()
      : req.user?.name || userId;
    return this.callingService.createOrGetRoom(dto, userId, userName);
  }

  /**
   * POST /livekit/token
   * Generates a LiveKit token for an existing room.
   * Returns: { roomName, token, joinUrl }
   */
  @Post('token')
  getToken(@Body() dto: GetLiveKitTokenDto, @Request() req) {
    const userId = req.user?.userId || req.user?.id;
    const userName = req.user?.firstName
      ? `${req.user.firstName} ${req.user.lastName || ''}`.trim()
      : req.user?.name || userId;
    return this.callingService.getToken(dto.roomName, userId, userName);
  }

  /**
   * POST /livekit/end-room
   * Ends a room (closes meeting for all)
   */
  @Post('end-room')
  endRoom(@Body() dto: GetLiveKitTokenDto, @Request() req) {
    const userId = req.user?.userId || req.user?.id;
    const roles = req.user?.roles || (req.user?.role ? [req.user.role] : []);
    return this.callingService.endRoomByRoomName(dto.roomName, userId, roles);
  }
}

// ─── Legacy calling controller (kept for backward compat) ──────────────────────
@Controller('calling')
@UseGuards(JwtAuthGuard)
export class LegacyCallingController {
  constructor(private readonly callingService: CallingService) {}

  @Post('start')
  startCall(@Body() startCallDto: StartCallDto, @Request() req) {
    const userId = req.user?.userId || req.user?.id;
    return this.callingService.startCall(startCallDto, userId);
  }

  @Post('join/:id')
  joinCall(@Param('id') callId: string, @Request() req) {
    const userId = req.user?.userId || req.user?.id;
    return this.callingService.joinCall(callId, userId);
  }

  @Post('notify-incoming')
  notifyIncomingCall(
    @Body() body: { conversationId: string; callees: string[]; callType: string; callId?: string },
    @Request() req
  ) {
    const userId = req.user?.userId || req.user?.id;
    return this.callingService.notifyIncomingCall(body, userId);
  }
}
