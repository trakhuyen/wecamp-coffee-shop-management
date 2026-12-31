import { Router } from 'express';
import Joi from 'joi';
import ApiError from '../../utils/apiError.js';
import validateRequest from '../../middlewares/validate.js';
import { requireInventoryEdit } from '../../middlewares/requireAuth.js';
import { listAlertsQuerySchema, listItemsQuerySchema } from './item.schemas.js';
import {
  createItem,
  deleteItem,
  getItem,
  getItemAlerts,
  getItems,
  updateItem,
} from './item.controller.js';

const router = Router();

const idParamSchema = Joi.object({
  id: Joi.string().uuid().required(),
});

const createItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(150).required(),
  sku: Joi.string().trim().max(50).allow('', null).optional(),
  categoryId: Joi.string().uuid().required(),
  unitId: Joi.string().uuid().required(),
  defaultSupplierId: Joi.string().uuid().allow(null).optional(),
  initialStock: Joi.number().min(0).default(0),
  reorderLevel: Joi.number().min(0).default(0),
  unitCost: Joi.number().min(0).default(0),
});

const updateItemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(150),
  sku: Joi.string().trim().min(1).max(50),
  categoryId: Joi.string().uuid(),
  unitId: Joi.string().uuid(),
  defaultSupplierId: Joi.string().uuid().allow(null),
  reorderLevel: Joi.number().min(0),
  unitCost: Joi.number().min(0),
  currentStock: Joi.any().forbidden().messages({
    'any.unknown': 'currentStock cannot be updated directly; use /api/v1/movements',
  }),
});

function validate(schema, target = 'body') {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[target], {
      abortEarly: false,
      stripUnknown: target === 'query',
    });

    if (error) {
      const message = error.details.map((d) => d.message).join('; ');
      throw new ApiError(400, 'VALIDATION_ERROR', message);
    }

    if (target === 'query') {
      req.validatedQuery = value;
    } else if (target === 'body') {
      req.body = value;
    }

    next();
  };
}

router.get('/', validateRequest({ query: listItemsQuerySchema }), getItems);
router.get('/alerts', validateRequest({ query: listAlertsQuerySchema }), getItemAlerts);
router.get('/:id', validate(idParamSchema, 'params'), getItem);
router.post('/', requireInventoryEdit, validate(createItemSchema, 'body'), createItem);
router.put('/:id', requireInventoryEdit, validate(idParamSchema, 'params'), validate(updateItemSchema, 'body'), updateItem);
router.delete('/:id', requireInventoryEdit, validate(idParamSchema, 'params'), deleteItem);

export default router;
