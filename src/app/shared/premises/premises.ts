import { AttackCardResponseDto, PremisesNearbyResponseDto } from 'src/app/core/api/operations/models';
import { AttackCard } from 'src/ui';

/**
 * Tarjeta de ataque (contrato 30): lo que trae el backend (`attackCard` de la tablet, la central y el oficial, o la
 * vista previa de un punto) pasado a la ficha de `src/ui`. La nota muestra quién la dejó: el carro o la persona.
 */
export function toAttackCard(card: AttackCardResponseDto | PremisesNearbyResponseDto | null | undefined): AttackCard | null {
  if (!card) return null;
  const notes = 'fieldNotes' in card ? card.fieldNotes : [];
  return {
    premises: card.premises.map((premises) => ({
      id: premises.id,
      name: premises.name,
      address: premises.address,
      use: premises.use,
      floors: premises.floors,
      basements: premises.basements,
      construction: premises.construction,
      items: premises.items,
      files: premises.files,
    })),
    areaItems: card.areaItems,
    fieldNotes: notes.map((note) => ({
      id: note.id,
      kind: note.kind,
      title: note.title,
      detail: note.detail,
      severity: note.severity,
      reviewStatus: note.reviewStatus,
      author: note.vehicleCode ?? note.authorName,
      occurredAt: note.occurredAt,
    })),
    frozenAt: 'frozenAt' in card ? card.frozenAt : null,
  };
}
