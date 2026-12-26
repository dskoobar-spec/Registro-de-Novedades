import type { UserRole } from '../types/iss.ts';

export interface RolePermissions {
  role: UserRole;
  label: string;
  shortLabel: string;
  description: string;
  isReadOnly: boolean;
  canEditSiteContent: boolean;
  canManageUsers: boolean;
  canEditBitacora: boolean;
  canCreateVessel: boolean;
  canManageRequirements: boolean;
  canAnalyzeEmail: boolean;
  canLogTripsAndFuel: boolean;
  canManageVehicles: boolean;
  canEditExistingRecords: boolean;
  canDeleteRecords: boolean;
  canEditFinance: boolean;
  canResetDemo: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  if (role === 'admin') {
    return {
      role: 'admin',
      label: 'Administrador',
      shortLabel: 'Admin',
      description: 'Edición total de textos, fotos, usuarios, bitácoras, correos, flota, finanzas y Google Sheets.',
      isReadOnly: false,
      canEditSiteContent: true,
      canManageUsers: true,
      canEditBitacora: true,
      canCreateVessel: true,
      canManageRequirements: true,
      canAnalyzeEmail: true,
      canLogTripsAndFuel: true,
      canManageVehicles: true,
      canEditExistingRecords: true,
      canDeleteRecords: true,
      canEditFinance: true,
      canResetDemo: true,
    };
  }

  if (role === 'user') {
    return {
      role: 'user',
      label: 'Usuario Operativo',
      shortLabel: 'Usuario',
      description: 'Agrega correos, observaciones, buques de control marítimo, bitácoras y recorridos sin eliminar registros ni acceder a Google Sheets.',
      isReadOnly: false,
      canEditSiteContent: false,
      canManageUsers: false,
      canEditBitacora: true,
      canCreateVessel: true,
      canManageRequirements: true,
      canAnalyzeEmail: true,
      canLogTripsAndFuel: true,
      canManageVehicles: false,
      canEditExistingRecords: false,
      canDeleteRecords: false,
      canEditFinance: false,
      canResetDemo: false,
    };
  }

  return {
    role: 'public',
    label: 'Vista Pública',
    shortLabel: 'Pública',
    description: 'Consulta general de solo lectura de escalas, requerimientos, métricas, flota y finanzas.',
    isReadOnly: true,
    canEditSiteContent: false,
    canManageUsers: false,
    canEditBitacora: false,
    canCreateVessel: false,
    canManageRequirements: false,
    canAnalyzeEmail: false,
    canLogTripsAndFuel: false,
    canManageVehicles: false,
    canEditExistingRecords: false,
    canDeleteRecords: false,
    canEditFinance: false,
    canResetDemo: false,
  };
}
