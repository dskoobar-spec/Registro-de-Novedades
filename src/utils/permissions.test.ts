import test from 'node:test';
import assert from 'node:assert/strict';
import { getRolePermissions } from './permissions.ts';

test('admin role has full editing permissions including site content, photos, users, and finance', () => {
  const p = getRolePermissions('admin');
  assert.equal(p.isReadOnly, false);
  assert.equal(p.canEditSiteContent, true);
  assert.equal(p.canManageUsers, true);
  assert.equal(p.canEditBitacora, true);
  assert.equal(p.canCreateVessel, true);
  assert.equal(p.canAnalyzeEmail, true);
  assert.equal(p.canEditExistingRecords, true);
  assert.equal(p.canDeleteRecords, true);
  assert.equal(p.canEditFinance, true);
  assert.equal(p.canManageVehicles, true);
});

test('user role can add vessels, bitacoras, emails, observations, and trips/fuel, but cannot edit existing records, delete, or edit site CMS/finance', () => {
  const p = getRolePermissions('user');
  assert.equal(p.isReadOnly, false);
  assert.equal(p.canEditBitacora, true);
  assert.equal(p.canCreateVessel, true);
  assert.equal(p.canAnalyzeEmail, true);
  assert.equal(p.canManageRequirements, true);
  assert.equal(p.canLogTripsAndFuel, true);
  assert.equal(p.canEditExistingRecords, false);
  assert.equal(p.canDeleteRecords, false);
  assert.equal(p.canEditSiteContent, false);
  assert.equal(p.canManageUsers, false);
  assert.equal(p.canEditFinance, false);
  assert.equal(p.canManageVehicles, false);
});

test('public role is strictly read-only across all capabilities', () => {
  const p = getRolePermissions('public');
  assert.equal(p.isReadOnly, true);
  assert.equal(p.canEditSiteContent, false);
  assert.equal(p.canManageUsers, false);
  assert.equal(p.canEditBitacora, false);
  assert.equal(p.canCreateVessel, false);
  assert.equal(p.canManageRequirements, false);
  assert.equal(p.canAnalyzeEmail, false);
  assert.equal(p.canLogTripsAndFuel, false);
  assert.equal(p.canManageVehicles, false);
  assert.equal(p.canEditExistingRecords, false);
  assert.equal(p.canDeleteRecords, false);
  assert.equal(p.canEditFinance, false);
});
