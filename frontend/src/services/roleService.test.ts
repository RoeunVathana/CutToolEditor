import { describe, expect, it } from 'vitest';
import { getRolePermissions } from './roleService';

describe('Role-Based Permissions Matrix (Spec Section 5)', () => {
  it('grants Owner full permissions including project deletion and Admin access', () => {
    const perms = getRolePermissions('owner');
    expect(perms.canCreateProject).toBe(true);
    expect(perms.canEditDesign).toBe(true);
    expect(perms.canDeleteProject).toBe(true);
    expect(perms.canApproveOrReview).toBe(true);
    expect(perms.canExport).toBe(true);
    expect(perms.canAccessAdmin).toBe(true);
  });

  it('allows Editor to edit and export but blocks project deletion and Admin access', () => {
    const perms = getRolePermissions('editor');
    expect(perms.canEditDesign).toBe(true);
    expect(perms.canExport).toBe(true);
    expect(perms.canDeleteProject).toBe(false);
    expect(perms.canAccessAdmin).toBe(false);
  });

  it('allows Reviewer to comment and approve but blocks layer edits and deletion', () => {
    const perms = getRolePermissions('reviewer');
    expect(perms.canComment).toBe(true);
    expect(perms.canApproveOrReview).toBe(true);
    expect(perms.canEditDesign).toBe(false);
    expect(perms.canDeleteProject).toBe(false);
  });

  it('restricts Viewer to read-only preview', () => {
    const perms = getRolePermissions('viewer');
    expect(perms.canEditDesign).toBe(false);
    expect(perms.canComment).toBe(false);
    expect(perms.canExport).toBe(false);
    expect(perms.canApproveOrReview).toBe(false);
  });
});
