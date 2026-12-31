// Unit tests mock the database, so they also skip the account lookup: every request is the owner.
// Usage: jest.unstable_mockModule("../../src/middlewares/requireAuth.js", ownerAuthMock);
const asOwner = (req, res, next) => {
  req.user = { id: "16000000-0000-4000-8000-000000000001", role: "OWNER", canEditInventory: true };
  next();
};

export default () => ({ default: asOwner, requireOwner: asOwner, requireInventoryEdit: asOwner, optionalAuth: asOwner });
