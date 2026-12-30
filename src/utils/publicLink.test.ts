import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildPublicViewUrl, isPublicViewLocation } from './publicLink.ts';

describe('publicLink helpers', () => {
  it('detects ?vista=publica and aliases in query or hash', () => {
    assert.equal(isPublicViewLocation('?vista=publica'), true);
    assert.equal(isPublicViewLocation('?vista=PUBLICA&foo=bar'), true);
    assert.equal(isPublicViewLocation('?vista=public'), true);
    assert.equal(isPublicViewLocation('?public=1'), true);
    assert.equal(isPublicViewLocation('', '#vista-publica'), true);
    assert.equal(isPublicViewLocation('', '#publica'), true);
  });

  it('returns false for standard URLs without public parameter', () => {
    assert.equal(isPublicViewLocation(''), false);
    assert.equal(isPublicViewLocation('?vista=admin'), false);
    assert.equal(isPublicViewLocation('?public=0'), false);
    assert.equal(isPublicViewLocation('', '#inicio'), false);
  });

  it('builds a clean shareable public URL preserving origin and path', () => {
    assert.equal(
      buildPublicViewUrl('https://iss-ops.example.com/portal?foo=1#operaciones'),
      'https://iss-ops.example.com/portal?vista=publica'
    );
    assert.equal(
      buildPublicViewUrl('https://iss-ops.example.com/'),
      'https://iss-ops.example.com/?vista=publica'
    );
  });
});
