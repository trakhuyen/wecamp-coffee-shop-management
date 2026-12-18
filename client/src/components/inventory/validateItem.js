// Frontend validation for the Add / Edit item form. The API validates again;
// its field errors (VALIDATION_ERROR, DUPLICATE_SKU) are merged into the form too.
const isNum = (v) => v !== '' && !Number.isNaN(Number(v));

export default function validateItem(values, { isEdit } = {}) {
  const errors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Name is required';
  else if (name.length > 150) errors.name = 'Name must be 150 characters or fewer';

  const sku = values.sku.trim();
  if (sku.length > 50) errors.sku = 'SKU must be 50 characters or fewer';
  else if (sku && !/^[A-Za-z0-9._-]+$/.test(sku)) errors.sku = 'Use letters, numbers, dot, dash or underscore';

  if (!values.categoryId) errors.categoryId = 'Choose a category';
  if (!values.unitId) errors.unitId = 'Choose a unit';

  if (values.reorderLevel === '') errors.reorderLevel = 'Reorder level is required';
  else if (!isNum(values.reorderLevel) || Number(values.reorderLevel) < 0) errors.reorderLevel = 'Must be 0 or more';

  if (!isEdit && values.initialStock !== '' && (!isNum(values.initialStock) || Number(values.initialStock) < 0)) {
    errors.initialStock = 'Must be 0 or more';
  }
  if (values.unitCost !== '' && (!isNum(values.unitCost) || Number(values.unitCost) < 0)) errors.unitCost = 'Must be 0 or more';
  return errors;
}
