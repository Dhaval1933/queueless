import { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { businessService } from '../services/business.service';
import { sendCreated, sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  AddStaffInput,
  AssignStaffQueuesInput,
  CreateBusinessInput,
  UpdateBusinessInput,
  UpdateOperatingHoursInput,
} from '../validations/business.validation';

const getSingleParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? '');

export const listPublicBusinesses = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const businesses = await businessService.listPublicBusinesses(search);
    sendSuccess(res, businesses);
  }
);

export const listMyBusinesses = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const businesses = await businessService.listUserBusinesses(req.user.id, req.user.role);
  sendSuccess(res, businesses);
});

export const getBusinessDetails = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const details = await businessService.getBusinessDetails(businessId);
    sendSuccess(res, details);
  }
);

export const createBusiness = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
  }
  const created = await businessService.createBusiness(
    req.user.id,
    req.body as CreateBusinessInput
  );
  sendCreated(res, created);
});

export const updateBusiness = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const businessId = getSingleParam(req.params.businessId);
  const updated = await businessService.updateBusiness(
    businessId,
    req.body as UpdateBusinessInput
  );
  sendSuccess(res, updated);
});

export const updateOperatingHours = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const { operatingHours } = req.body as UpdateOperatingHoursInput;
    const updated = await businessService.updateOperatingHours(businessId, operatingHours);
    sendSuccess(res, updated);
  }
);

export const listBusinessStaff = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const staff = await businessService.listBusinessStaff(businessId);
    sendSuccess(res, staff);
  }
);

export const addStaffMember = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const businessId = getSingleParam(req.params.businessId);
  const created = await businessService.addStaffMember(businessId, req.body as AddStaffInput);
  sendCreated(res, created);
});

export const assignStaffQueues = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const staffId = getSingleParam(req.params.staffId);
    const { assignedQueues } = req.body as AssignStaffQueuesInput;
    const updated = await businessService.assignStaffQueues(businessId, staffId, assignedQueues);
    sendSuccess(res, updated);
  }
);

export const removeStaffMember = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const businessId = getSingleParam(req.params.businessId);
    const staffId = getSingleParam(req.params.staffId);
    await businessService.removeStaffMember(businessId, staffId);
    sendSuccess(res, { message: 'Staff member removed from business' });
  }
);
