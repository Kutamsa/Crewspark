import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Offer, OfferDocument } from '../../database/schemas/offer.schema.js';
import {
  Course,
  CourseDocument,
} from '../../database/schemas/course.schema.js';
import {
  Order,
  OrderDocument,
  OrderStatus,
} from '../../database/schemas/order.schema.js';

@Injectable()
export class OffersService {
  constructor(
    @InjectModel(Offer.name) private offerModel: Model<OfferDocument>,
    @InjectModel(Course.name) private courseModel: Model<CourseDocument>,
    @InjectModel(Order.name) private orderModel: Model<OrderDocument>,
  ) {}

  async create(data: any, userId?: string, role?: string) {
    const rolesArr = role ? (Array.isArray(role) ? role : [role]) : [];
    if (
      userId &&
      rolesArr.includes('TEACHER') &&
      !rolesArr.includes('ADMIN') &&
      !rolesArr.includes('SUPER_ADMIN')
    ) {
      data.createdBy = userId;
      if (data.applicableTo === 'ALL') {
        throw new BadRequestException(
          'Teachers can only create offers for specific courses they created, not ALL courses.',
        );
      }
      if (data.courseFilters && Array.isArray(data.courseFilters)) {
        const count = await this.courseModel.countDocuments({
          _id: { $in: data.courseFilters },
          instructor: new Types.ObjectId(userId) as any,
        });
        if (count !== data.courseFilters.length) {
          throw new BadRequestException(
            'You can only create offers for courses you created.',
          );
        }
      }
    } else if (userId) {
      data.createdBy = userId;
    }
    const offer = new this.offerModel(data);
    return offer.save();
  }

  async findAll(userId?: string, role?: string) {
    const filter: any = {};
    const rolesArr = role ? (Array.isArray(role) ? role : [role]) : [];
    if (
      userId &&
      rolesArr.includes('TEACHER') &&
      !rolesArr.includes('ADMIN') &&
      !rolesArr.includes('SUPER_ADMIN')
    ) {
      filter.createdBy = userId;
    }
    return this.offerModel
      .find(filter)
      .populate('courseFilters')
      .sort({ createdAt: -1 })
      .exec();
  }

  async findActive() {
    const now = new Date();
    return this.offerModel
      .find({
        isActive: true,
        $or: [{ expiryDate: null }, { expiryDate: { $gt: now } }],
      })
      .exec();
  }

  async findByPage(page: string) {
    const now = new Date();
    return this.offerModel
      .find({
        targetPage: page,
        isActive: true,
        $or: [{ expiryDate: null }, { expiryDate: { $gt: now } }],
      })
      .exec();
  }

  async findOne(id: string) {
    if (!Types.ObjectId.isValid(id))
      throw new BadRequestException('Invalid ID');
    const offer = await this.offerModel
      .findById(id)
      .populate('courseFilters')
      .exec();
    if (!offer) throw new NotFoundException('Offer not found');
    return offer;
  }

  async update(id: string, data: any, userId?: string, role?: string) {
    if (!Types.ObjectId.isValid(id))
      throw new BadRequestException('Invalid ID');

    const offer = await this.offerModel.findById(id);
    if (!offer) throw new NotFoundException('Offer not found');

    const rolesArr = role ? (Array.isArray(role) ? role : [role]) : [];
    if (
      userId &&
      rolesArr.includes('TEACHER') &&
      !rolesArr.includes('ADMIN') &&
      !rolesArr.includes('SUPER_ADMIN')
    ) {
      if (offer.createdBy?.toString() !== userId) {
        throw new BadRequestException('Unauthorized to update this offer');
      }
      if (data.applicableTo === 'ALL') {
        throw new BadRequestException(
          'Teachers can only create offers for specific courses they created, not ALL courses.',
        );
      }
      if (data.courseFilters && Array.isArray(data.courseFilters)) {
        const count = await this.courseModel.countDocuments({
          _id: { $in: data.courseFilters },
          instructor: new Types.ObjectId(userId) as any,
        });
        if (count !== data.courseFilters.length) {
          throw new BadRequestException(
            'You can only update offers to point to courses you created.',
          );
        }
      }
    }

    return this.offerModel.findByIdAndUpdate(id, data, { new: true }).exec();
  }

  async delete(id: string, userId?: string, role?: string) {
    if (!Types.ObjectId.isValid(id))
      throw new BadRequestException('Invalid ID');

    const offer = await this.offerModel.findById(id);
    if (!offer) throw new NotFoundException('Offer not found');

    const rolesArr = role ? (Array.isArray(role) ? role : [role]) : [];
    if (
      userId &&
      rolesArr.includes('TEACHER') &&
      !rolesArr.includes('ADMIN') &&
      !rolesArr.includes('SUPER_ADMIN')
    ) {
      if (offer.createdBy?.toString() !== userId) {
        throw new BadRequestException('Unauthorized to delete this offer');
      }
    }

    return this.offerModel.findByIdAndDelete(id).exec();
  }

  async createOfferOrder(userId: string, offerId: string) {
    const offer = await this.offerModel.findById(offerId);
    if (!offer || !offer.isActive)
      throw new BadRequestException('Offer not active');

    // Check constraints
    if (offer.maxStudents !== null && offer.claimedCount >= offer.maxStudents) {
      throw new BadRequestException('Offer limit reached');
    }
    const now = new Date();
    if (offer.expiryDate && now > offer.expiryDate) {
      throw new BadRequestException('Offer expired');
    }

    // Determine courses
    let courses;
    if (offer.applicableTo === 'ALL') {
      courses = await this.courseModel.find({ status: 'PUBLISHED' });
    } else {
      courses = await this.courseModel.find({
        _id: { $in: offer.courseFilters },
        status: 'PUBLISHED',
      });
    }

    if (courses.length === 0)
      throw new BadRequestException('No courses applicable for this offer');

    // The user says "all courses for only 1 rupee"
    const finalPrice = offer.offerPrice;

    const orderItems = courses.map((course) => ({
      courseId: course._id,
      price: finalPrice / courses.length, // Distribute the 1 rupee across items if needed, or just set total amount
      title: course.title,
    }));

    const order = new this.orderModel({
      userId: new Types.ObjectId(userId),
      items: orderItems,
      amount: finalPrice,
      currency: 'INR',
      status: OrderStatus.PENDING,
      metadata: {
        linkedOffer: offerId,
        offerName: offer.name,
      },
    });

    return order.save();
  }
}
