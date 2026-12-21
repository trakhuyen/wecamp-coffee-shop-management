import { listAlertsQuerySchema } from '../../src/modules/items/item.schemas.js';
import { evaluateRestockAlert } from '../../src/modules/movements/movement.service.js';

describe('Restock alert trigger & alerts query unit tests', () => {
  describe('evaluateRestockAlert(stockAfter, reorderLevel)', () => {
    it('returns OUT and alertTriggered=true when stockAfter is 0', () => {
      expect(evaluateRestockAlert(0, 5)).toEqual({
        stockStatus: 'OUT',
        alertTriggered: true,
      });
      expect(evaluateRestockAlert(0, 0)).toEqual({
        stockStatus: 'OUT',
        alertTriggered: true,
      });
    });

    it('returns LOW and alertTriggered=true when 0 < stockAfter <= reorderLevel', () => {
      expect(evaluateRestockAlert(2, 3)).toEqual({
        stockStatus: 'LOW',
        alertTriggered: true,
      });
      expect(evaluateRestockAlert(2.5, 2.5)).toEqual({
        stockStatus: 'LOW',
        alertTriggered: true,
      });
    });

    it('returns OK and alertTriggered=false when stockAfter > reorderLevel', () => {
      expect(evaluateRestockAlert(3.001, 3)).toEqual({
        stockStatus: 'OK',
        alertTriggered: false,
      });
      expect(evaluateRestockAlert(22, 3)).toEqual({
        stockStatus: 'OK',
        alertTriggered: false,
      });
    });
  });

  describe('listAlertsQuerySchema', () => {
    it('accepts empty query and normalizes LOW/OUT status to uppercase', () => {
      expect(listAlertsQuerySchema.validate({}).error).toBeUndefined();

      const lowRes = listAlertsQuerySchema.validate({ status: 'low' });
      expect(lowRes.error).toBeUndefined();
      expect(lowRes.value).toEqual({ status: 'LOW' });

      const outRes = listAlertsQuerySchema.validate({ status: 'OUT' });
      expect(outRes.error).toBeUndefined();
      expect(outRes.value).toEqual({ status: 'OUT' });
    });

    it('rejects OK or invalid status values', () => {
      expect(listAlertsQuerySchema.validate({ status: 'OK' }).error).toBeDefined();
      expect(listAlertsQuerySchema.validate({ status: 'INVALID' }).error).toBeDefined();
    });
  });
});
