import type { UserRole } from '../types/studio';

export interface RolePermissions {
  role: UserRole;
  label: string;
  description: string;
  badgeColor: string;
  canCreateProject: boolean;
  canEditDesign: boolean;
  canDeleteProject: boolean;
  canApproveOrReview: boolean;
  canComment: boolean;
  canExport: boolean;
  canAccessAdmin: boolean;
}

export const ROLE_MATRIX: Record<UserRole, RolePermissions> = {
  owner: {
    role: 'owner',
    label: 'Owner',
    description: 'Full studio access: create, edit, delete, export, and manage Admin PG assets.',
    badgeColor: '#9AF2C1',
    canCreateProject: true,
    canEditDesign: true,
    canDeleteProject: true,
    canApproveOrReview: true,
    canComment: true,
    canExport: true,
    canAccessAdmin: true,
  },
  editor: {
    role: 'editor',
    label: 'Editor',
    description: 'Create and edit designs, video, audio, captions, and export. Cannot delete projects.',
    badgeColor: '#BCA6FF',
    canCreateProject: true,
    canEditDesign: true,
    canDeleteProject: false,
    canApproveOrReview: false,
    canComment: true,
    canExport: true,
    canAccessAdmin: false,
  },
  reviewer: {
    role: 'reviewer',
    label: 'Reviewer',
    description: 'Preview designs, pin comments, request changes, or approve. Cannot modify canvas layers.',
    badgeColor: '#F4C56B',
    canCreateProject: false,
    canEditDesign: false,
    canDeleteProject: false,
    canApproveOrReview: true,
    canComment: true,
    canExport: false,
    canAccessAdmin: false,
  },
  viewer: {
    role: 'viewer',
    label: 'Viewer',
    description: 'Read-only preview access with optional export download disabled by default.',
    badgeColor: '#94A3B8',
    canCreateProject: false,
    canEditDesign: false,
    canDeleteProject: false,
    canApproveOrReview: false,
    canComment: false,
    canExport: false,
    canAccessAdmin: false,
  },
};

export function getRolePermissions(role: UserRole): RolePermissions {
  return ROLE_MATRIX[role] || ROLE_MATRIX.owner;
}
