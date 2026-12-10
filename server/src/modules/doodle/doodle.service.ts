import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DoodleCanvas } from './doodle.schema.js';

@Injectable()
export class DoodleService {
  private readonly logger = new Logger(DoodleService.name);

  constructor(
    @InjectModel(DoodleCanvas.name)
    private doodleModel: Model<DoodleCanvas>,
  ) {}

  /**
   * Create a new blank doodle canvas linked to a message.
   */
  async createCanvas(
    messageId: string,
    conversationId: string,
    strokes: any[] = [],
    width = 400,
    height = 300,
  ): Promise<DoodleCanvas> {
    const contributors = Array.from(
      new Set(strokes.map((s) => s.userId).filter(Boolean)),
    ).map((id) => new Types.ObjectId(id as string));

    const canvas = new this.doodleModel({
      messageId: new Types.ObjectId(messageId),
      conversationId: new Types.ObjectId(conversationId),
      canvasWidth: width,
      canvasHeight: height,
      strokes: strokes.map((s) => ({
        ...s,
        userId: new Types.ObjectId(s.userId),
        timestamp: new Date(),
      })),
      contributors,
    });
    return canvas.save();
  }

  /**
   * Get a canvas by its ID.
   */
  async getCanvas(canvasId: string): Promise<DoodleCanvas> {
    const canvas = await this.doodleModel.findById(canvasId).lean();
    if (!canvas) throw new NotFoundException('Doodle canvas not found');
    return canvas;
  }

  /**
   * Get a canvas by its linked message ID.
   */
  async getCanvasByMessageId(messageId: string): Promise<DoodleCanvas | null> {
    return this.doodleModel
      .findOne({ messageId: new Types.ObjectId(messageId) })
      .lean();
  }

  /**
   * Append a stroke atomically using $push.
   */
  async addStroke(
    canvasId: string,
    stroke: {
      strokeId: string;
      userId: string;
      points: Array<{ x: number; y: number; pressure?: number }>;
      color: string;
      width: number;
      tool: 'pen' | 'eraser';
    },
  ): Promise<DoodleCanvas | null> {
    const userId = new Types.ObjectId(stroke.userId);

    const updated = await this.doodleModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(canvasId),
        // Cap at 500 strokes
        'strokes.499': { $exists: false },
      },
      {
        $push: {
          strokes: {
            strokeId: stroke.strokeId,
            userId,
            points: stroke.points,
            color: stroke.color,
            width: stroke.width,
            tool: stroke.tool,
            glow: (stroke as any).glow,
            timestamp: new Date(),
          },
        },
        $addToSet: { contributors: userId },
        $set: { updatedAt: new Date() },
      },
      { new: true },
    );

    if (!updated) {
      // Check if canvas exists (might be full)
      const existing = await this.doodleModel.findById(canvasId);
      if (!existing) throw new NotFoundException('Doodle canvas not found');
      if (existing.strokes.length >= 500) {
        this.logger.warn(`Canvas ${canvasId} is full (500 strokes)`);
        return null; // Indicates canvas full
      }
    }

    return updated;
  }

  /**
   * Remove the last stroke by a specific user (undo).
   */
  async undoStroke(
    canvasId: string,
    strokeId: string,
    userId: string,
  ): Promise<DoodleCanvas> {
    const updated = await this.doodleModel.findByIdAndUpdate(
      canvasId,
      {
        $pull: {
          strokes: {
            strokeId,
            userId: new Types.ObjectId(userId),
          },
        },
        $set: { updatedAt: new Date() },
      },
      { new: true },
    );

    if (!updated) throw new NotFoundException('Doodle canvas not found');
    return updated;
  }

  /**
   * Clear all strokes by a specific user.
   */
  async clearUserStrokes(
    canvasId: string,
    userId: string,
  ): Promise<DoodleCanvas> {
    const updated = await this.doodleModel.findByIdAndUpdate(
      canvasId,
      {
        $pull: {
          strokes: { userId: new Types.ObjectId(userId) },
        },
        $set: { updatedAt: new Date() },
      },
      { new: true },
    );

    if (!updated) throw new NotFoundException('Doodle canvas not found');
    return updated;
  }
}
