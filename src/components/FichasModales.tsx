/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Empresa, Contacto, Interaccion, Documento, Relacion, EmpresaTipo } from '../types';
import { EmpresaDetailModal } from './modals/EmpresaDetailModal';
import { ContactoDetailModal } from './modals/ContactoDetailModal';
import { InteraccionDetailModal } from './modals/InteraccionDetailModal';
import { ConfirmDialog, ConfirmDialogState } from './modals/ConfirmDialog';

export interface ActiveFichaGuard {
  hasUnsavedChanges: () => boolean;
  saveChanges: () => Promise<boolean>;
  entityLabel: string;
}

export interface FichasModalesProps {
  // Active ficha unsaved-changes guard ref
  activeFichaGuardRef?: React.MutableRefObject<ActiveFichaGuard | null>;

  // Detail Overlay States
  selectedEmpresa: Empresa | null;
  selectedContacto: Contacto | null;
  selectedInteraccion: Interaccion | null;

  // Close Callbacks
  onCloseEmpresa: () => void;
  onCloseContacto: () => void;
  onCloseInteraccion: () => void;

  // Selection Callbacks
  onOpenContacto?: (id: string) => void;
  onOpenInteraccion?: (id: string) => void;
  onOpenEmpresa?: (id: string) => void;

  // Collections
  empresas: Empresa[];
  contactos: Contacto[];
  interacciones: Interaccion[];
  documentos: Documento[];
  relaciones: Relacion[];

  // CRUD actions
  onUpdateEmpresa: (emp: Empresa) => Promise<void>;
  onDeleteEmpresa: (id: string) => Promise<void>;
  onUpdateContacto: (cont: Contacto) => Promise<void>;
  onDeleteContacto: (id: string) => Promise<void>;
  onUpdateInteraccion: (inter: Interaccion) => Promise<void>;
  onDeleteInteraccion: (id: string) => Promise<void>;
  onAddRelacion: (fabId: string, distId: string, pref: 'si' | 'no') => Promise<void>;
  onAddEmpresaRapida: (nombre: string, tipo: EmpresaTipo) => Promise<string | undefined>;
  onUpdateRelacion: (rel: Relacion) => Promise<void>;
  onDeleteRelacion: (id: string) => Promise<void>;
  onAddDocumento: (empId: string, nombre: string, url: string, caducidad: string | null) => Promise<void>;
  onDeleteDocumento: (id: string) => Promise<void>;

  // Custom functions
  onGeocodeManual: (empId: string) => void;
  onGeneratePDF: (emp: Empresa) => void | Promise<void>;
  onGenerateContactoPDF?: (cont: Contacto) => void | Promise<void>;
  scores: { [id: string]: { nivel: string; label: string; dias: number | null } };

  // Company creation
  isCreatingEmpresa?: boolean;
  onCreateEmpresa?: (empresa: Omit<Empresa, 'id'>) => Promise<string | undefined>;
  onOpenCreateEmpresa?: () => void;

  // Contact creation
  isCreatingContacto?: boolean;
  onCreateContacto?: (contacto: Omit<Contacto, 'id'>) => Promise<string | undefined>;
  onOpenCreateContacto?: (empresaId?: string) => void;

  // Interaction creation
  isCreatingInteraccion?: boolean;
  onCreateInteraccion?: (inter: Omit<Interaccion, 'id'>) => Promise<string | undefined>;
  allInteractionTags?: string[];
  hasHistory?: boolean;
}

export const FichasModales: React.FC<FichasModalesProps> = ({
  activeFichaGuardRef,
  selectedEmpresa,
  selectedContacto,
  selectedInteraccion,
  onCloseEmpresa,
  onCloseContacto,
  onCloseInteraccion,
  onOpenContacto,
  onOpenInteraccion,
  onOpenEmpresa,
  isCreatingEmpresa,
  onCreateEmpresa,
  onOpenCreateEmpresa,
  isCreatingContacto,
  onCreateContacto,
  onOpenCreateContacto,
  isCreatingInteraccion,
  onCreateInteraccion,
  allInteractionTags = [],
  hasHistory = false,
  empresas,
  contactos,
  interacciones,
  documentos,
  relaciones,
  onUpdateEmpresa,
  onDeleteEmpresa,
  onUpdateContacto,
  onDeleteContacto,
  onUpdateInteraccion,
  onDeleteInteraccion,
  onAddRelacion,
  onAddEmpresaRapida,
  onUpdateRelacion,
  onDeleteRelacion,
  onAddDocumento,
  onDeleteDocumento,
  onGeocodeManual,
  onGeneratePDF,
  onGenerateContactoPDF,
  scores,
}) => {
  const [confirmState, setConfirmState] = useState<ConfirmDialogState>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  const askConfirmation = (
    title: string,
    message: string,
    onConfirm: () => void | Promise<void>,
    isDestructive = false,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar'
  ) => {
    setConfirmState({
      isOpen: true,
      title,
      message,
      confirmLabel,
      cancelLabel,
      isDestructive,
      onConfirm,
    });
  };

  const closeConfirmation = () => {
    setConfirmState((prev) => ({ ...prev, isOpen: false }));
  };

  useEffect(() => {
    const isAnyModalOpen = Boolean(
      selectedEmpresa ||
      selectedContacto ||
      selectedInteraccion ||
      isCreatingEmpresa ||
      isCreatingContacto ||
      isCreatingInteraccion
    );

    if (isAnyModalOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [
    selectedEmpresa,
    selectedContacto,
    selectedInteraccion,
    isCreatingEmpresa,
    isCreatingContacto,
    isCreatingInteraccion,
  ]);

  return (
    <>
      <EmpresaDetailModal
        guardRef={activeFichaGuardRef}
        selectedEmpresa={selectedEmpresa}
        isCreating={isCreatingEmpresa}
        onCreateEmpresa={onCreateEmpresa}
        onClose={onCloseEmpresa}
        empresas={empresas}
        contactos={contactos}
        interacciones={interacciones}
        documentos={documentos}
        relaciones={relaciones}
        scores={scores}
        onUpdateEmpresa={onUpdateEmpresa}
        onDeleteEmpresa={onDeleteEmpresa}
        onOpenContacto={onOpenContacto}
        onOpenInteraccion={onOpenInteraccion}
        onOpenEmpresa={onOpenEmpresa}
        onAddRelacion={onAddRelacion}
        onAddEmpresaRapida={onAddEmpresaRapida}
        onUpdateRelacion={onUpdateRelacion}
        onDeleteRelacion={onDeleteRelacion}
        onAddDocumento={onAddDocumento}
        onDeleteDocumento={onDeleteDocumento}
        onGeocodeManual={onGeocodeManual}
        onGeneratePDF={onGeneratePDF}
        onUpdateContacto={onUpdateContacto}
        onUpdateInteraccion={onUpdateInteraccion}
        askConfirmation={askConfirmation}
        onOpenCreateContacto={onOpenCreateContacto}
        hasHistory={hasHistory}
      />

      <ContactoDetailModal
        guardRef={activeFichaGuardRef}
        selectedContacto={selectedContacto}
        onClose={onCloseContacto}
        empresas={empresas}
        contactos={contactos}
        interacciones={interacciones}
        onUpdateContacto={onUpdateContacto}
        onDeleteContacto={onDeleteContacto}
        onUpdateInteraccion={onUpdateInteraccion}
        onOpenEmpresa={onOpenEmpresa}
        onOpenInteraccion={onOpenInteraccion}
        onOpenContacto={onOpenContacto}
        onGenerateContactoPDF={onGenerateContactoPDF}
        askConfirmation={askConfirmation}
        isCreating={isCreatingContacto}
        onCreateContacto={onCreateContacto}
        hasHistory={hasHistory}
      />

      <InteraccionDetailModal
        guardRef={activeFichaGuardRef}
        selectedInteraccion={selectedInteraccion}
        onClose={onCloseInteraccion}
        empresas={empresas}
        contactos={contactos}
        onUpdateInteraccion={onUpdateInteraccion}
        onDeleteInteraccion={onDeleteInteraccion}
        onOpenContacto={onOpenContacto}
        onOpenEmpresa={onOpenEmpresa}
        askConfirmation={askConfirmation}
        isCreating={isCreatingInteraccion}
        onCreateInteraccion={onCreateInteraccion}
        allInteractionTags={allInteractionTags}
        hasHistory={hasHistory}
      />

      <ConfirmDialog state={confirmState} onClose={closeConfirmation} />
    </>
  );
};
